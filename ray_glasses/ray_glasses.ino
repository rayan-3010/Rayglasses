/*
  Ray glasses, version 4 (app lives on Netlify)
  Board: Waveshare ESP32-S3-CAM-OVxxxx

  BOOT button   press once         take a photo
                press twice fast   start / stop recording
  PWR button    press once         chess mode on / off (placeholder for now)
                hold 2 seconds     power off (battery only)

  On your iPhone: turn on Personal Hotspot and Maximise Compatibility, switch the glasses on,
  then open https://rayglasses.netlify.app and tap Open glasses.
  If the hotspot is not found within 40 seconds, the glasses make their own Wi-Fi instead:
  join it and open http://192.168.4.1
*/

// ---------------- things you can change ----------------
const char *HOTSPOT_NAME = "Rayan";          // your phone's name, exactly, including capitals
const char *HOTSPOT_PASSWORD = "put-hotspot-password-here";

// Backup Wi-Fi the glasses make themselves when your hotspot is off
const char *WIFI_NAME = "RayGlasses";
const char *WIFI_PASSWORD = "changeme2026";  // change this, 8 characters or more
const bool FLIP_UPSIDE_DOWN = false;         // set true if the picture is upside down
const bool FLIP_MIRROR = false;              // set true if text looks mirrored
// -------------------------------------------------------

#ifndef BOARD_HAS_PSRAM
#error "Wrong setting: in Arduino go to Tools > PSRAM and pick OPI PSRAM"
#endif
#if !ARDUINO_USB_CDC_ON_BOOT
#error "Wrong setting: in Arduino go to Tools > USB CDC On Boot and pick Enabled"
#endif

#include <WiFi.h>
#include <ESPmDNS.h>
#include <Wire.h>
#include <SD_MMC.h>
#include <dirent.h>
#include <sys/stat.h>
#include "esp_camera.h"
#include "esp_http_server.h"
#include "avi.h"
#include "page.h"

// Pins, taken from Waveshare's schematic
const int PIN_BOOT = 0, PIN_PWR = 15, PIN_SDA = 8, PIN_SCL = 7;
const int PIN_SD_CLK = 16, PIN_SD_CMD = 43, PIN_SD_D0 = 44;

// Little helper chip on the board. It holds the battery switch on and drives the LED.
const uint8_t HELPER = 0x24;
const uint8_t BIT_SD = 1 << 2, BIT_BATTERY = 1 << 5, BIT_LED = 1 << 6;
uint8_t helperOut = BIT_SD | BIT_BATTERY | BIT_LED;

const framesize_t VIDEO_SIZE = FRAMESIZE_SVGA;  // 800 x 600, for live view and video
const int VIDEO_W = 800, VIDEO_H = 600;
const framesize_t PHOTO_SIZE = FRAMESIZE_UXGA;  // 1600 x 1200, for photos
const int PHOTO_W = 1600;

const size_t FRAME_MAX = 250 * 1024, PHOTO_MAX = 700 * 1024, CHUNK = 32 * 1024;
uint8_t *frameBuf, *sendBuf, *photoBuf, *chunkBuf;
size_t frameLen = 0, photoLen = 0;
SemaphoreHandle_t frameLock, photoLock;

volatile uint32_t frameSeq = 0, photoCount = 0;
volatile bool cameraOk = false, sdOk = false, chessMode = false;
volatile bool wantPhoto = false, wantRecord = false, recording = false;
volatile int batteryMv = 0;
int nextFile = 1;
AviWriter avi;

// ---------------- helper chip ----------------
bool helperWrite(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(HELPER);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission() == 0;
}
void setHelperBit(uint8_t bit, bool on) {
  helperOut = on ? (helperOut | bit) : (helperOut & ~bit);
  helperWrite(0x03, helperOut);
}
void readBattery() {
  Wire.beginTransmission(HELPER);
  Wire.write(0x06);
  if (Wire.endTransmission(false) != 0 || Wire.requestFrom(HELPER, (uint8_t)2) != 2) return;
  int raw = Wire.read();
  raw |= Wire.read() << 8;
  batteryMv = raw * 9900 / 1023;  // the board feeds one third of the battery voltage to a 3.3 V, 10 bit reader
}

// ---------------- memory card ----------------
void mountCard() {
  if (sdOk) return;
  SD_MMC.setPins(PIN_SD_CLK, PIN_SD_CMD, PIN_SD_D0);
  if (!SD_MMC.begin("/sdcard", true) || SD_MMC.cardType() == CARD_NONE) {
    SD_MMC.end();
    return;
  }
  DIR *d = opendir("/sdcard");
  if (d) {
    while (struct dirent *e = readdir(d)) {
      int n = 0;
      if (sscanf(e->d_name, "%*3[A-Za-z]%d", &n) == 1 && n >= nextFile) nextFile = n + 1;
    }
    closedir(d);
  }
  sdOk = true;
  Serial.printf("Memory card ready, %llu MB\n", SD_MMC.cardSize() / (1024 * 1024));
}

void savePhotoToCard() {
  mountCard();
  if (!sdOk) return;
  char path[40];
  snprintf(path, sizeof path, "/sdcard/IMG%04d.jpg", nextFile++);
  int fd = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0666);
  if (fd < 0) { sdOk = false; return; }
  static uint8_t part[4096];  // own buffer, because the video writer may be using chunkBuf right now
  size_t at = 0;
  while (at < photoLen) {
    size_t n = min(sizeof part, photoLen - at);
    memcpy(part, photoBuf + at, n);
    if (write(fd, part, n) != (int)n) break;
    at += n;
  }
  close(fd);
  Serial.printf("%s %s\n", at == photoLen ? "Saved" : "FAILED to save", path);
}

// ---------------- camera ----------------
// Reads the true width out of the JPEG itself, so a half switched frame is never used.
int jpegWidth(const uint8_t *p, size_t len) {
  size_t i = 2;
  while (i + 9 < len && p[i] == 0xFF) {
    uint8_t m = p[i + 1];
    if (m >= 0xC0 && m <= 0xC2) return (p[i + 7] << 8) | p[i + 8];
    i += 2 + ((p[i + 2] << 8) | p[i + 3]);
  }
  return 0;
}

bool startCamera() {
  camera_config_t c = {};
  c.ledc_channel = LEDC_CHANNEL_0;
  c.ledc_timer = LEDC_TIMER_0;
  c.pin_d0 = 45; c.pin_d1 = 47; c.pin_d2 = 48; c.pin_d3 = 46;
  c.pin_d4 = 42; c.pin_d5 = 40; c.pin_d6 = 39; c.pin_d7 = 21;
  c.pin_xclk = 38; c.pin_pclk = 41; c.pin_vsync = 17; c.pin_href = 18;
  c.pin_sccb_sda = -1;  // share the wires that Wire.begin() already set up
  c.pin_sccb_scl = -1;
  c.sccb_i2c_port = 0;
  c.pin_pwdn = -1; c.pin_reset = -1;
  c.xclk_freq_hz = 20000000;
  c.pixel_format = PIXFORMAT_JPEG;
  c.frame_size = PHOTO_SIZE;  // start at the biggest size so there is enough memory for photos
  c.jpeg_quality = 12;
  c.fb_count = 2;
  c.fb_location = CAMERA_FB_IN_PSRAM;
  c.grab_mode = CAMERA_GRAB_LATEST;
  esp_err_t err = esp_camera_init(&c);
  if (err != ESP_OK) {
    Serial.printf("CAMERA FAILED, error 0x%x. Unplug power and reseat the camera ribbon.\n", err);
    return false;
  }
  sensor_t *s = esp_camera_sensor_get();
  Serial.printf("Camera found, chip ID 0x%04X (0x5640 is the OV5640)\n", s->id.PID);
  s->set_framesize(s, VIDEO_SIZE);
  if (FLIP_UPSIDE_DOWN) s->set_vflip(s, 1);
  if (FLIP_MIRROR) s->set_hmirror(s, 1);
  return true;
}

void storePhoto(const uint8_t *d, size_t n) {
  if (n > PHOTO_MAX) return;
  xSemaphoreTake(photoLock, portMAX_DELAY);
  memcpy(photoBuf, d, n);
  photoLen = n;
  xSemaphoreGive(photoLock);
}

void takePhoto(camera_fb_t *now) {
  bool done = false;
  if (!recording) {  // switch to high resolution for a moment
    sensor_t *s = esp_camera_sensor_get();
    s->set_framesize(s, PHOTO_SIZE);
    int good = 0;
    for (int i = 0; i < 15 && !done; i++) {
      camera_fb_t *fb = esp_camera_fb_get();
      if (!fb) continue;
      // skip the first two big frames while the brightness settles
      if (jpegWidth(fb->buf, fb->len) == PHOTO_W && ++good > 2) {
        storePhoto(fb->buf, fb->len);
        done = true;
      }
      esp_camera_fb_return(fb);
    }
    s->set_framesize(s, VIDEO_SIZE);
  }
  if (!done) storePhoto(now->buf, now->len);  // fall back to the live frame
  savePhotoToCard();
  photoCount = photoCount + 1;
  Serial.println("Photo taken");
}

void cameraTask(void *) {
  uint32_t began = 0;
  for (;;) {
    camera_fb_t *fb = esp_camera_fb_get();
    if (!fb) {
      cameraOk = false;
      vTaskDelay(pdMS_TO_TICKS(100));
    }

    if (wantRecord && !recording) {
      mountCard();
      if (sdOk) {
        char path[40];
        snprintf(path, sizeof path, "/sdcard/VID%04d.avi", nextFile++);
        if (avi.open(path, VIDEO_W, VIDEO_H)) Serial.printf("Recording to %s\n", path);
        else sdOk = false;
      }
      if (!sdOk) Serial.println("Recording on the phone only, no memory card");
      began = millis();
      recording = true;
    }

    if (fb) {
      cameraOk = true;
      if (jpegWidth(fb->buf, fb->len) == VIDEO_W && fb->len <= FRAME_MAX) {
        xSemaphoreTake(frameLock, portMAX_DELAY);
        memcpy(frameBuf, fb->buf, fb->len);
        frameLen = fb->len;
        frameSeq = frameSeq + 1;
        xSemaphoreGive(frameLock);
        if (recording && avi.isOpen() && !avi.add(fb->buf, fb->len)) {
          Serial.println("Card full, card error or clip too long, so recording stopped");
          wantRecord = false;
        }
      }
      if (wantPhoto) {
        takePhoto(fb);
        wantPhoto = false;
      }
      esp_camera_fb_return(fb);
    }

    if (!wantRecord && recording) {
      if (avi.isOpen()) {
        uint32_t n = avi.frameCount();
        bool ok = avi.close(millis() - began);
        Serial.printf("Clip %s, %u frames\n", ok ? "saved" : "FAILED to save", (unsigned)n);
        if (!ok) { SD_MMC.end(); sdOk = false; }
      }
      recording = false;
    }
  }
}

// ---------------- web server ----------------
void addState(httpd_req_t *r, char *buf, size_t n, uint32_t seq) {
  snprintf(buf, n, "%u,%d,%u,%d,%d,%d,0", (unsigned)seq, recording ? 1 : 0, (unsigned)photoCount,
           chessMode ? 1 : 0, sdOk ? 1 : 0, (int)batteryMv);
  httpd_resp_set_hdr(r, "X-State", buf);
  httpd_resp_set_hdr(r, "Cache-Control", "no-store");
}

bool getParam(httpd_req_t *r, const char *key, char *out, size_t n) {
  char q[96];
  return httpd_req_get_url_query_str(r, q, sizeof q) == ESP_OK && httpd_query_key_value(q, key, out, n) == ESP_OK;
}

esp_err_t onLoader(httpd_req_t *r) {
  httpd_resp_set_type(r, "text/html");
  httpd_resp_set_hdr(r, "Cache-Control", "no-store");
  return httpd_resp_send(r, LOADER, HTTPD_RESP_USE_STRLEN);
}

esp_err_t onPage(httpd_req_t *r) {
  httpd_resp_set_type(r, "text/html");
  return httpd_resp_send(r, PAGE, HTTPD_RESP_USE_STRLEN);
}

esp_err_t onFrame(httpd_req_t *r) {
  char v[16] = "0", st[64];
  getParam(r, "after", v, sizeof v);
  uint32_t after = strtoul(v, nullptr, 10);
  for (int i = 0; i < 100 && frameSeq == after; i++) vTaskDelay(pdMS_TO_TICKS(5));
  if (frameSeq == after || frameLen == 0) {
    addState(r, st, sizeof st, frameSeq);
    httpd_resp_set_status(r, "503 Service Unavailable");
    return httpd_resp_sendstr(r, cameraOk ? "Waiting for the camera" : "Camera not found. Switch off and reseat the ribbon.");
  }
  xSemaphoreTake(frameLock, portMAX_DELAY);
  size_t n = frameLen;
  uint32_t seq = frameSeq;
  memcpy(sendBuf, frameBuf, n);
  xSemaphoreGive(frameLock);
  addState(r, st, sizeof st, seq);
  httpd_resp_set_type(r, "image/jpeg");
  return httpd_resp_send(r, (const char *)sendBuf, n);
}

esp_err_t onPhoto(httpd_req_t *r) {
  if (!photoLen) return httpd_resp_send_404(r);
  httpd_resp_set_type(r, "image/jpeg");
  xSemaphoreTake(photoLock, portMAX_DELAY);
  esp_err_t e = httpd_resp_send(r, (const char *)photoBuf, photoLen);
  xSemaphoreGive(photoLock);
  return e;
}

esp_err_t onCommand(httpd_req_t *r) {
  char v[16] = "";
  getParam(r, "do", v, sizeof v);
  if (!strcmp(v, "photo")) wantPhoto = true;
  if (!strcmp(v, "record")) wantRecord = !wantRecord;
  return httpd_resp_sendstr(r, "ok");
}

// Second small server on port 81 for the memory card, so a long download never blocks the live view.
esp_err_t onFiles(httpd_req_t *r) {
  char name[32] = "", path[48];
  if (getParam(r, "f", name, sizeof name)) {
    for (char *p = name; *p; p++)
      if (!isalnum((unsigned char)*p) && *p != '.') return httpd_resp_send_404(r);
    snprintf(path, sizeof path, "/sdcard/%s", name);
    int fd = open(path, O_RDONLY);
    if (fd < 0) return httpd_resp_send_404(r);
    static char disp[64], chunk[4096];
    snprintf(disp, sizeof disp, "attachment; filename=\"%s\"", name);
    httpd_resp_set_type(r, strstr(name, ".avi") ? "video/x-msvideo" : "image/jpeg");
    httpd_resp_set_hdr(r, "Content-Disposition", disp);
    int n;
    esp_err_t e = ESP_OK;
    while (e == ESP_OK && (n = read(fd, chunk, sizeof chunk)) > 0) e = httpd_resp_send_chunk(r, chunk, n);
    close(fd);
    return e == ESP_OK ? httpd_resp_send_chunk(r, nullptr, 0) : e;
  }
  httpd_resp_set_type(r, "text/html");
  httpd_resp_sendstr_chunk(r, "<!DOCTYPE html><meta name=viewport content='width=device-width'><title>Memory card</title>"
    "<body style='font:18px/2.2 system-ui;padding:16px;background:#101214;color:#fff'><h1 style='font-size:20px'>Memory card</h1>");
  DIR *d = sdOk ? opendir("/sdcard") : nullptr;
  if (d) {
    while (struct dirent *e = readdir(d)) {
      if (strncmp(e->d_name, "IMG", 3) && strncmp(e->d_name, "VID", 3)) continue;
      char line[160];
      snprintf(line, sizeof line, "<a style='color:#7cb8ff' href='/?f=%.30s'>%.30s</a><br>", e->d_name, e->d_name);
      httpd_resp_sendstr_chunk(r, line);
    }
    closedir(d);
  } else {
    httpd_resp_sendstr_chunk(r, "No card found.");
  }
  return httpd_resp_sendstr_chunk(r, nullptr);
}

void startServers() {
  httpd_handle_t a = nullptr, b = nullptr;
  httpd_config_t c = HTTPD_DEFAULT_CONFIG();
  c.lru_purge_enable = true;
  c.stack_size = 8192;
  if (httpd_start(&a, &c) == ESP_OK) {
    httpd_uri_t u[] = {
      {.uri = "/", .method = HTTP_GET, .handler = onLoader, .user_ctx = nullptr},
      {.uri = "/basic", .method = HTTP_GET, .handler = onPage, .user_ctx = nullptr},
      {.uri = "/frame", .method = HTTP_GET, .handler = onFrame, .user_ctx = nullptr},
      {.uri = "/photo", .method = HTTP_GET, .handler = onPhoto, .user_ctx = nullptr},
      {.uri = "/cmd", .method = HTTP_POST, .handler = onCommand, .user_ctx = nullptr},
    };
    for (auto &x : u) httpd_register_uri_handler(a, &x);
  }
  c.server_port = 81;
  c.ctrl_port += 1;
  c.max_open_sockets = 2;
  if (httpd_start(&b, &c) == ESP_OK) {
    httpd_uri_t u = {.uri = "/", .method = HTTP_GET, .handler = onFiles, .user_ctx = nullptr};
    httpd_register_uri_handler(b, &u);
  }
}

// ---------------- connecting to the phone ----------------
enum NetState { JOINING, JOINED, OWN_WIFI };
NetState net = JOINING;
bool everJoined = false;
uint32_t netStart = 0, lastTry = 0;

void startNetwork() {
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(false);  // netTick() does the retrying
  WiFi.begin(HOTSPOT_NAME, HOTSPOT_PASSWORD);
  netStart = lastTry = millis();
  Serial.printf("Looking for hotspot \"%s\"\n", HOTSPOT_NAME);
}

// Runs all the time in the background, so the buttons work even with no phone around.
void netTick() {
  if (net == OWN_WIFI) return;
  if (WiFi.status() == WL_CONNECTED) {
    if (net == JOINED) return;
    net = JOINED;
    everJoined = true;
    IPAddress gate = WiFi.gatewayIP();
    // iPhone hotspots always use 172.20.10.x, so take a fixed address you can bookmark
    if (gate == IPAddress(172, 20, 10, 1))
      WiFi.config(IPAddress(172, 20, 10, 10), gate, IPAddress(255, 255, 255, 240), gate);
    MDNS.end();
    if (MDNS.begin("rayglasses")) MDNS.addService("http", "tcp", 80);
    Serial.printf("READY. On your phone open http://%s\n", WiFi.localIP().toString().c_str());
    return;
  }
  if (net == JOINED) {
    net = JOINING;
    Serial.println("Hotspot lost, trying again");
  }
  if (!everJoined && millis() - netStart > 40000) {
    net = OWN_WIFI;
    WiFi.disconnect();
    WiFi.mode(WIFI_AP);
    if (!WiFi.softAP(WIFI_NAME, WIFI_PASSWORD)) Serial.println("Wi-Fi failed. Is the password 8 characters or more?");
    WiFi.setSleep(false);
    Serial.printf("Hotspot not found. Join Wi-Fi \"%s\" then open http://%s\n", WIFI_NAME, WiFi.softAPIP().toString().c_str());
    return;
  }
  if (millis() - lastTry > 10000) {
    lastTry = millis();
    WiFi.disconnect();
    WiFi.begin(HOTSPOT_NAME, HOTSPOT_PASSWORD);
  }
}

// ---------------- buttons ----------------
struct Button {
  int pin;
  bool down = false, raw = false, longDone = false;
  uint32_t changed = 0, pressedAt = 0, releasedAt = 0;
  int clicks = 0;
  explicit Button(int p) : pin(p) {}
  // Returns 1 for a single press, 2 for a double press, 3 for a 2 second hold, 0 for nothing
  int check(bool allowDouble) {
    uint32_t t = millis();
    bool r = digitalRead(pin) == LOW;
    if (r != raw) { raw = r; changed = t; }
    if (raw != down && t - changed > 25) {
      down = raw;
      if (down) { pressedAt = t; longDone = false; }
      else if (!longDone) { clicks++; releasedAt = t; }
    }
    if (down && !longDone && t - pressedAt > 2000) { longDone = true; clicks = 0; return 3; }
    if (!down && clicks && (clicks >= 2 || !allowDouble || t - releasedAt > 350)) {
      int n = clicks >= 2 && allowDouble ? 2 : 1;
      clicks = 0;
      return n;
    }
    return 0;
  }
};
Button boot(PIN_BOOT), pwr(PIN_PWR);

void powerOff() {
  Serial.println("Powering off");
  wantRecord = false;
  for (int i = 0; i < 300 && recording; i++) delay(10);  // let the clip finish saving
  setHelperBit(BIT_LED, false);
  setHelperBit(BIT_BATTERY, false);
  while (digitalRead(PIN_PWR) == LOW) delay(10);  // power cuts when you let go
  delay(1000);
  // Still running means the USB cable is powering the board, so carry on as normal.
  setHelperBit(BIT_BATTERY, true);
  setHelperBit(BIT_LED, true);
  Serial.println("Still on because USB is plugged in");
}

// ---------------- start up ----------------
void setup() {
  Wire.begin(PIN_SDA, PIN_SCL, 100000);
  // First job: hold the battery switch on, otherwise the board dies when you let go of PWR.
  bool helper = helperWrite(0x03, helperOut);
  helperWrite(0x02, 0x7F);
  helperWrite(0x03, helperOut);

  Serial.begin(115200);
  Serial.setTxTimeoutMs(0);
  pinMode(PIN_BOOT, INPUT_PULLUP);
  pinMode(PIN_PWR, INPUT_PULLUP);
  delay(1500);
  Serial.println("\nRay glasses starting");
  if (!helper) Serial.println("Helper chip not answering, so battery power will not stay on");

  frameLock = xSemaphoreCreateMutex();
  photoLock = xSemaphoreCreateMutex();
  frameBuf = (uint8_t *)ps_malloc(FRAME_MAX);
  sendBuf = (uint8_t *)ps_malloc(FRAME_MAX);
  photoBuf = (uint8_t *)ps_malloc(PHOTO_MAX);
  uint32_t *sizes = (uint32_t *)ps_malloc(AviWriter::MAX_FRAMES * 4);
  chunkBuf = (uint8_t *)heap_caps_malloc(CHUNK, MALLOC_CAP_DMA | MALLOC_CAP_INTERNAL);
  if (!frameBuf || !sendBuf || !photoBuf || !sizes || !chunkBuf) {
    Serial.println("Out of memory. Check Tools > PSRAM is set to OPI PSRAM");
    return;
  }
  avi.setBuffers(chunkBuf, CHUNK, sizes);

  mountCard();
  if (!sdOk) Serial.println("No memory card, clips will save on the phone instead");

  startNetwork();

  cameraOk = startCamera();
  startServers();
  if (cameraOk) xTaskCreatePinnedToCore(cameraTask, "camera", 8192, nullptr, 2, nullptr, 1);

  // You are probably still holding PWR from switching on, so wait for you to let go.
  while (digitalRead(PIN_PWR) == LOW) delay(10);
}

void loop() {
  netTick();
  int b = boot.check(true);
  if (b == 1) wantPhoto = true;
  if (b == 2) wantRecord = !wantRecord;

  int p = pwr.check(false);
  if (p == 1) {
    chessMode = !chessMode;
    Serial.printf("Chess mode %s\n", chessMode ? "on" : "off");
  }
  if (p == 3) powerOff();

  static uint32_t tick = 0;
  static bool led = true;
  if (millis() - tick > 500) {
    tick = millis();
    bool want = recording ? !led : true;  // blink while recording
    if (want != led) { led = want; setHelperBit(BIT_LED, led); }
    static int slow = 0;
    if (++slow % 10 == 1) readBattery();
  }
  delay(5);
}
