/*
  Ray glasses, version 11 (save the last minute without your phone)
  Board: Waveshare ESP32-S3-CAM-OVxxxx

  BOOT button   press once         take a photo
                press twice fast   start / stop recording (light blinks while recording)
                                   5 quick flashes = nowhere to save it, so it did not start
                hold 2 seconds     save the last minute (2 quick flashes). Needs a memory card, or the app open
  PWR button    press once         chess mode on / off in the app
                hold 2 seconds     power off (battery only)

  On your iPhone: turn on Personal Hotspot and Maximise Compatibility, switch the glasses on,
  then open https://rayglasses.netlify.app and tap Open glasses.
  If the hotspot is not found within 40 seconds, the glasses make their own Wi-Fi instead:
  join it and open http://192.168.4.1
  They keep looking for your hotspot, so you can go out without it and turn it on later to copy your photos.
*/

// ---------------- things you can change ----------------
const char *HOTSPOT_NAME = "Rayan";          // your phone's name, exactly, including capitals
#if __has_include("secrets.h")
#include "secrets.h"  // your real password lives here. This file never goes on GitHub
#else
const char *HOTSPOT_PASSWORD = "put-hotspot-password-here";
#endif

// Backup Wi-Fi the glasses make themselves when your hotspot is off
const char *WIFI_NAME = "RayGlasses";
const char *WIFI_PASSWORD = "changeme2026";  // change this, 8 characters or more
// -------------------------------------------------------

#ifndef BOARD_HAS_PSRAM
#error "Wrong setting: in Arduino go to Tools > PSRAM and pick OPI PSRAM"
#endif
#if !ARDUINO_USB_CDC_ON_BOOT
#error "Wrong setting: in Arduino go to Tools > USB CDC On Boot and pick Enabled"
#endif

#ifndef ARDUINO_PARTITION_app3M_fat9M_16MB
#error "Wrong settings: in Tools set Flash Size to 16MB AND Partition Scheme to 16M Flash (3MB APP/9.9MB FATFS)"
#endif

#include <WiFi.h>
#include <ESPmDNS.h>
#include <Wire.h>
#include <SD_MMC.h>
#include <FFat.h>
#include <Preferences.h>
#include <dirent.h>
#include <lwip/sockets.h>
#include <NetworkClientSecure.h>
#include <HTTPClient.h>
#include <sys/stat.h>
#include <sys/time.h>
#include "esp_camera.h"
#include "esp_http_server.h"
#include "driver/i2s_std.h"
#include "avi.h"
#include "page.h"

// Pins, taken from Waveshare's schematic
const int PIN_BOOT = 0, PIN_PWR = 15, PIN_SDA = 8, PIN_SCL = 7;
const int PIN_SD_CLK = 16, PIN_SD_CMD = 43, PIN_SD_D0 = 44;

// Little helper chip on the board. It holds the battery switch on and drives the LED.
const uint8_t HELPER = 0x24;
const uint8_t BIT_SD = 1 << 2, BIT_BATTERY = 1 << 5, BIT_LED = 1 << 6;
uint8_t helperOut = BIT_SD | BIT_BATTERY | BIT_LED;

struct VideoMode { framesize_t size; int w, h; };
const VideoMode MODES[] = {{FRAMESIZE_SVGA, 800, 600}, {FRAMESIZE_XGA, 1024, 768}, {FRAMESIZE_HD, 1280, 720}};
int videoMode = 0;
framesize_t photoSize = FRAMESIZE_QXGA;  // 2048 x 1536 if the camera can do it
int photoW = 2048;

const size_t FRAME_MAX = 250 * 1024, PHOTO_MAX = 1000 * 1024, CHUNK = 16 * 1024;
uint8_t *frameBuf, *sendBuf, *photoBuf, *chunkBuf;
size_t frameLen = 0, photoLen = 0;
SemaphoreHandle_t frameLock, photoLock;

volatile uint32_t frameSeq = 0, photoCount = 0, momentCount = 0;
volatile bool cameraOk = false, sdOk = false, flashOk = false, micOk = false, chessMode = false;
volatile uint32_t lastViewer = 0, lastStream = 0, flashes = 0;
volatile bool wantPhoto = false, wantRecord = false, recording = false, wantKeep = false, rolling = false, stopping = false;
volatile int batteryMv = 0;
volatile int liveQuality = 12;  // compression right now. Goes up when the Wi-Fi is slow, to keep the video smooth
int nextFile = 1;
AviWriter avi;
char clipName[16] = "";

// Picture settings, changed from the app and remembered when switched off
struct Setting { const char *key; int lo, hi, value; };
enum { S_BR, S_CT, S_SA, S_SH, S_AE, S_Q, S_SIZE, S_FLIP, S_MIRROR, S_WB, S_R, S_G, S_B, S_ROLL, S_COUNT };
Setting settings[S_COUNT] = {
  {"br", -3, 3, 0}, {"ct", -3, 3, 0}, {"sa", -4, 4, 1}, {"sh", -3, 3, 1}, {"ae", -5, 5, 2}, {"q", 6, 30, 12},
  {"size", 0, 2, 0}, {"flip", 0, 1, 0}, {"mirror", 0, 1, 0},
  {"wb", 0, 5, 0},  // 0 auto, 1 sunny, 2 cloudy, 3 office, 4 home, 5 use r g b below
  {"r", 1024, 4095, 1024}, {"g", 1024, 4095, 1024}, {"b", 1024, 4095, 1024},
  {"roll", 0, 1, 1},  // 1 = always keep the last minute on the memory card while the app is closed
};
struct Change { int which, value; };
QueueHandle_t changes;
Preferences prefs;
int cameraId = 0;

// Sound: the last 4 seconds live in a loop of memory
const uint32_t RING = 65536;
int16_t *ring;
volatile uint32_t soundAt = 0;  // total samples heard so far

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
void findNextNumber(const char *folder);
void mountCard() {
  if (sdOk) return;
  SD_MMC.setPins(PIN_SD_CLK, PIN_SD_CMD, PIN_SD_D0);
  if (!SD_MMC.begin("/sdcard", true) || SD_MMC.cardType() == CARD_NONE) {
    SD_MMC.end();
    return;
  }
  findNextNumber("/sdcard");
  sdOk = true;
  Serial.printf("Memory card ready, %llu MB\n", SD_MMC.cardSize() / (1024 * 1024));
}

void findNextNumber(const char *folder) {
  DIR *d = opendir(folder);
  if (!d) return;
  while (struct dirent *e = readdir(d)) {
    int n = 0;
    if (sscanf(e->d_name, "%*3[A-Za-z]%d", &n) == 1 && n >= nextFile) nextFile = n + 1;
  }
  closedir(d);
}

// With no memory card, photos go in the spare space inside the board itself (about 9 MB)
void mountFlash() {
  flashOk = FFat.begin(true);
  if (!flashOk) { Serial.println("Could not open the built in storage"); return; }
  findNextNumber("/ffat");
  Serial.printf("Built in storage ready, %u KB free\n", (unsigned)(FFat.freeBytes() / 1024));
}

void savePhoto() {
  mountCard();
  if (!sdOk && (!flashOk || FFat.freeBytes() < photoLen + 65536)) {
    Serial.println("No space to keep this photo on the glasses");
    if (millis() - lastViewer > 3000) flashes = 5;
    return;
  }
  char path[40];
  snprintf(path, sizeof path, "%s/IMG%04d.jpg", sdOk ? "/sdcard" : "/ffat", nextFile++);
  int fd = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0666);
  if (fd < 0) { if (sdOk) sdOk = false; return; }
  static uint8_t part[4096];  // own buffer, because the video writer may be using chunkBuf right now
  size_t at = 0;
  while (at < photoLen) {
    size_t n = min(sizeof part, photoLen - at);
    memcpy(part, photoBuf + at, n);
    if (write(fd, part, n) != (int)n) break;
    at += n;
  }
  close(fd);
  if (at != photoLen) unlink(path);
  Serial.printf("%s %s\n", at == photoLen ? "Saved" : "FAILED to save", path);
}

// ---------------- microphone ----------------
// The two microphones are on the main board. A small chip (ES7210) turns them into numbers.
i2s_chan_handle_t micChan;
bool micWrite(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(0x40);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission() == 0;
}

void soundTask(void *) {
  static int16_t in[512];
  float dc = 0;
  for (;;) {
    size_t got = 0;
    if (i2s_channel_read(micChan, in, sizeof in, &got, 1000) != ESP_OK) continue;
    uint32_t at = soundAt;
    for (size_t i = 0; i + 1 < got / 2; i += 2) {
      float v = in[i] + in[i + 1];  // both microphones added together
      dc += (v - dc) * 0.005f;
      v -= dc;
      ring[at++ & (RING - 1)] = v > 32767 ? 32767 : v < -32768 ? -32768 : (int16_t)v;
    }
    soundAt = at;
  }
}

void startMic() {
  ring = (int16_t *)ps_calloc(RING, 2);
  if (!ring) return;
  i2s_chan_config_t cc = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
  if (i2s_new_channel(&cc, nullptr, &micChan) != ESP_OK) return;
  i2s_std_config_t c = {};
  c.clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(AviWriter::RATE);
  c.slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO);
  c.gpio_cfg.mclk = GPIO_NUM_10;
  c.gpio_cfg.bclk = GPIO_NUM_11;
  c.gpio_cfg.ws = GPIO_NUM_12;
  c.gpio_cfg.dout = I2S_GPIO_UNUSED;
  c.gpio_cfg.din = GPIO_NUM_13;
  if (i2s_channel_init_std_mode(micChan, &c) != ESP_OK || i2s_channel_enable(micChan) != ESP_OK) return;
  delay(10);
  // Start up recipe from Espressif's ES7210 driver: 16 kHz, 16 bit, 30 dB gain
  static const uint8_t recipe[][2] = {
    {0x00, 0xFF}, {0x00, 0x32}, {0x09, 0x30}, {0x0A, 0x30}, {0x23, 0x2A}, {0x22, 0x0A}, {0x21, 0x2A}, {0x20, 0x0A},
    {0x11, 0x60}, {0x12, 0x00}, {0x40, 0xC3}, {0x41, 0x70}, {0x42, 0x70}, {0x43, 0x1A}, {0x44, 0x1A}, {0x45, 0x10},
    {0x46, 0x10}, {0x47, 0x08}, {0x48, 0x08}, {0x49, 0x08}, {0x4A, 0x08}, {0x07, 0x20}, {0x02, 0xC1}, {0x04, 0x01},
    {0x05, 0x00}, {0x06, 0x04}, {0x4B, 0x0F}, {0x4C, 0x0F}, {0x00, 0x71}, {0x00, 0x41}, {0x1B, 0xBF}, {0x1C, 0xBF},
  };
  bool good = true;
  for (auto &x : recipe) good = micWrite(x[0], x[1]) && good;
  if (!good) { Serial.println("Microphone chip not answering, so no sound"); return; }
  micOk = xTaskCreatePinnedToCore(soundTask, "sound", 4096, nullptr, 5, nullptr, 0) == pdPASS;
  Serial.println("Microphones ready");
}

// Copies sound from position `from`, at most `most` samples. Moves `from` on to where to carry on.
uint32_t copySound(int16_t *out, uint32_t &from, uint32_t most) {
  if (!micOk) return 0;
  uint32_t now = soundAt, behind = now - from;
  if (behind > RING - 4096) { from = now; return 0; }  // too old or nonsense, start fresh
  uint32_t n = behind < most ? behind : most;
  for (uint32_t i = 0; i < n; i++) out[i] = ring[(from + i) & (RING - 1)];
  from += n;
  return n;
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

void saveSettings() { for (auto &x : settings) prefs.putInt(x.key, x.value); }
void loadSettings() {
  prefs.begin("rayglasses");
  for (auto &x : settings) x.value = constrain(prefs.getInt(x.key, x.value), x.lo, x.hi);
  if (prefs.getInt("ver", 0) < 8) {  // first run of version 8: brighter exposure
    settings[S_AE].value = 2;
    settings[S_Q].value = 12;
    prefs.putInt("ver", 8);
    saveSettings();
  }
  videoMode = settings[S_SIZE].value;
  liveQuality = settings[S_Q].value;
}

void applySetting(int which) {
  sensor_t *s = esp_camera_sensor_get();
  if (!s) return;
  int v = settings[which].value;
  switch (which) {
    case S_BR: s->set_brightness(s, v); break;
    case S_CT: s->set_contrast(s, v); break;
    case S_SA: s->set_saturation(s, v); break;
    case S_SH: s->set_sharpness(s, v); break;
    case S_AE: s->set_ae_level(s, v); break;
    case S_Q: liveQuality = v; s->set_quality(s, v); break;
    case S_FLIP: s->set_vflip(s, v); break;
    case S_MIRROR: s->set_hmirror(s, v); break;
    case S_ROLL: break;
    case S_SIZE: videoMode = v; s->set_framesize(s, MODES[v].size); break;
    default:  // white balance
      if (settings[S_WB].value < 5) { if (which == S_WB) s->set_wb_mode(s, v); break; }
      if (cameraId != 0x5640 && cameraId != 0x3660) break;
      s->set_reg(s, 0x3406, 0xFF, 1);  // manual colour balance
      for (int i = 0; i < 3; i++) {
        int gain = settings[S_R + i].value;
        s->set_reg(s, 0x3400 + i * 2, 0xFF, gain >> 8);
        s->set_reg(s, 0x3401 + i * 2, 0xFF, gain & 0xFF);
      }
  }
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
  c.frame_size = photoSize;  // start at the biggest size so there is enough memory for photos
  c.jpeg_quality = 12;
  c.fb_count = 3;
  c.fb_location = CAMERA_FB_IN_PSRAM;
  c.grab_mode = CAMERA_GRAB_LATEST;
  esp_err_t err = esp_camera_init(&c);
  if (err == ESP_ERR_NO_MEM) {  // not enough memory for the biggest photos, so go one size down
    esp_camera_deinit();
    c.frame_size = photoSize = FRAMESIZE_UXGA;
    photoW = 1600;
    err = esp_camera_init(&c);
  }
  if (err != ESP_OK) {
    Serial.printf("CAMERA FAILED, error 0x%x. Unplug power and reseat the camera ribbon.\n", err);
    return false;
  }
  sensor_t *s = esp_camera_sensor_get();
  Serial.printf("Camera found, chip ID 0x%04X (0x5640 is the OV5640)\n", s->id.PID);
  cameraId = s->id.PID;
  camera_sensor_info_t *info = esp_camera_sensor_get_info(&s->id);
  if (info && info->max_size < photoSize) {
    photoSize = info->max_size;
    photoW = photoSize >= FRAMESIZE_UXGA ? 1600 : 0;
  }
  s->set_whitebal(s, 1);
  s->set_awb_gain(s, 1);
  s->set_lenc(s, 1);  // evens out dark corners
  for (int i = 0; i <= S_WB; i++) applySetting(i);
  if (cameraId == 0x5640) {  // let it boost dark scenes twice as much as normal
    s->set_reg(s, 0x3A18, 0xFF, 0x01);
    s->set_reg(s, 0x3A19, 0xFF, 0xF8);
  }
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
  if (!recording && photoW) {  // switch to high resolution for a moment
    sensor_t *s = esp_camera_sensor_get();
    s->set_framesize(s, photoSize);
    s->set_quality(s, 10);
    int good = 0;
    for (int i = 0; i < 15 && !done; i++) {
      camera_fb_t *fb = esp_camera_fb_get();
      if (!fb) break;  // the camera stalled, so use the live frame instead
      // skip the first two big frames while the brightness settles
      if (jpegWidth(fb->buf, fb->len) == photoW && ++good > 2) {
        storePhoto(fb->buf, fb->len);
        done = true;
      }
      esp_camera_fb_return(fb);
    }
    s->set_framesize(s, MODES[videoMode].size);
    s->set_quality(s, liveQuality);
  }
  if (!done) storePhoto(now->buf, now->len);  // fall back to the live frame
  savePhoto();
  photoCount = photoCount + 1;
  Serial.println("Photo taken");
}

bool appOpen() { return lastStream && millis() - lastStream < 3000; }  // the full app, not the basic page

// ---------------- the last minute, on the memory card ----------------
// While the app is closed, the glasses film into two files in turn, a minute each, and write over the older one.
// So the card always holds the last one to two minutes. Only cameraTask uses these.
const uint32_t ROLL_MS = 60000;
const uint64_t ROLL_SPACE = 400ULL * 1024 * 1024;  // leave this much free, so it never fills the card
uint32_t rollEnded[2] = {0, 0}, rollBegan = 0, rollRetry = 0;  // rollEnded: when each file was finished, 0 = nothing in it
int rollFile = 0;

void rollPath(char *path, size_t n, int file) { snprintf(path, n, "/sdcard/ROLL%d.avi", file); }

void rollStart() {
  mountCard();
  char path[24];
  rollPath(path, sizeof path, rollFile ^ 1);
  rollEnded[rollFile ^ 1] = 0;
  if (!sdOk || SD_MMC.totalBytes() - SD_MMC.usedBytes() < ROLL_SPACE || !avi.open(path, MODES[videoMode].w, MODES[videoMode].h)) {
    rollRetry = millis() + 60000;  // no card, or it is nearly full. Look again in a minute
    return;
  }
  rollFile ^= 1;
  rollBegan = millis();
  liveQuality = settings[S_Q].value;  // the Wi-Fi may have lowered it
  rolling = true;
}

void rollStop() {
  if (!rolling) return;
  bool some = avi.frameCount() > 0, ok = avi.close(millis() - rollBegan);
  rollEnded[rollFile] = ok && some ? millis() : 0;
  if (!ok) {
    Serial.println("Could not keep the last minute on the card, trying again in a minute");
    SD_MMC.end();
    sdOk = false;
    rollRetry = millis() + 60000;
  }
  rolling = false;
}

// Gives the last minute proper names, so it shows up in the Gallery. Returns how many clips were kept.
int rollKeep() {
  rollStop();
  int kept = 0;
  for (int file : {rollFile ^ 1, rollFile}) {  // older one first
    if (!rollEnded[file] || millis() - rollEnded[file] > ROLL_MS) continue;
    char from[24], to[24];
    rollPath(from, sizeof from, file);
    snprintf(to, sizeof to, "/sdcard/VID%04d.avi", nextFile++);
    if (rename(from, to) == 0) { kept++; Serial.printf("Kept %s\n", to); }
    rollEnded[file] = 0;
  }
  return kept;
}

void cameraTask(void *) {
  uint32_t began = 0, soundFrom = 0, settled = 0;
  bool unsaved = false;
  int usedQuality = liveQuality;
  static int16_t pcm[4096];
  for (;;) {
    camera_fb_t *fb = esp_camera_fb_get();
    if (!fb) {
      cameraOk = false;
      vTaskDelay(pdMS_TO_TICKS(100));
    }

    Change ch;
    while (!recording && xQueueReceive(changes, &ch, 0)) {
      if (ch.which == S_SIZE) rollStop();  // one file holds one picture size
      settings[ch.which].value = ch.value;
      applySetting(ch.which);
      unsaved = true;
      settled = millis();
    }
    if (usedQuality != liveQuality) {
      usedQuality = liveQuality;
      esp_camera_sensor_get()->set_quality(esp_camera_sensor_get(), usedQuality);
    }
    if (unsaved && millis() - settled > 3000) { saveSettings(); unsaved = false; }

    if (wantRecord && !recording) { rollStop(); mountCard(); }
    if (wantRecord && !recording && !sdOk && millis() - lastViewer > 3000) {
      Serial.println("Not recording: no memory card, and the app is not open on your phone");
      wantRecord = false;
      flashes = 5;
    }
    if (wantRecord && !recording) {
      if (sdOk) {
        char path[40];
        snprintf(path, sizeof path, "/sdcard/VID%04d.avi", nextFile++);
        strlcpy(clipName, path + 8, sizeof clipName);
        if (avi.open(path, MODES[videoMode].w, MODES[videoMode].h)) Serial.printf("Recording to %s\n", path);
        else sdOk = false;
      }
      if (!sdOk) Serial.println("Recording on the phone only, no memory card");
      began = millis();
      soundFrom = soundAt;
      recording = true;
    }

    if (wantKeep) {
      wantKeep = false;
      bool open = appOpen();
      int kept = rollKeep();
      if (open) momentCount = momentCount + 1;  // the app keeps its own last minute
      flashes = kept || open || recording ? 2 : 5;
    }
    bool roll = settings[S_ROLL].value && !recording && !wantRecord && !stopping && !appOpen();
    if (rolling && (!roll || millis() - rollBegan > ROLL_MS)) rollStop();
    if (roll && !rolling && fb && (int32_t)(millis() - rollRetry) >= 0) {
      if (!rollEnded[rollFile] || millis() - rollEnded[rollFile] > 1000) soundFrom = soundAt;  // else carry straight on
      rollStart();
    }

    if (fb) {
      cameraOk = true;
      if (jpegWidth(fb->buf, fb->len) == MODES[videoMode].w && fb->len <= FRAME_MAX) {
        xSemaphoreTake(frameLock, portMAX_DELAY);
        memcpy(frameBuf, fb->buf, fb->len);
        frameLen = fb->len;
        frameSeq = frameSeq + 1;
        xSemaphoreGive(frameLock);
        if (avi.isOpen() && !avi.add(fb->buf, fb->len)) {
          if (rolling) rollStop();
          else {
            Serial.println("Card full, card error or clip too long, so recording stopped");
            wantRecord = false;
          }
        }
        while (avi.isOpen()) {
          uint32_t n = copySound(pcm, soundFrom, 4096);
          if (!n || !avi.addSound(pcm, n) || n < 4096) break;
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
      clipName[0] = 0;
      recording = false;
    }
  }
}

// ---------------- web server ----------------
enum NetState { JOINING, JOINED, OWN_WIFI };
NetState net = JOINING;
bool everJoined = false;

void addState(httpd_req_t *r, char *buf, size_t n, uint32_t seq) {
  snprintf(buf, n, "%u,%d,%u,%d,%d,%d,%d,%u", (unsigned)seq, recording ? 1 : 0, (unsigned)photoCount,
           chessMode ? 1 : 0, sdOk ? 1 : 0, (int)batteryMv, sdOk ? 1 : flashOk ? 2 : 0, (unsigned)momentCount);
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

// /frame gives a picture. /av gives a picture with the newest sound stuck on the end.
esp_err_t onFrame(httpd_req_t *r) {
  char v[16] = "0", st[64], av[48];
  lastViewer = millis();
  if (r->user_ctx) lastStream = lastViewer;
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
  if (r->user_ctx) {
    strcpy(v, "0");
    getParam(r, "a", v, sizeof v);
    uint32_t from = strtoul(v, nullptr, 10);
    if (soundAt - from > 16000) from = soundAt;  // more than a second behind, so skip to now
    n += n & 1;
    uint32_t count = copySound((int16_t *)(sendBuf + n), from, 16000);
    snprintf(av, sizeof av, "%u,%u", (unsigned)n, (unsigned)from);
    httpd_resp_set_hdr(r, "X-Av", av);
    httpd_resp_set_type(r, "application/octet-stream");
    return httpd_resp_send(r, (const char *)sendBuf, n + count * 2);
  }
  httpd_resp_set_type(r, "image/jpeg");
  return httpd_resp_send(r, (const char *)sendBuf, n);
}

// ---------------- continuous video ----------------
// One long reply that never ends: [picture size][sound size][state size][state][picture][sound], over and over.
TaskHandle_t streamWorker;
QueueHandle_t streamQueue;
uint8_t *streamBuf;

bool sendAll(int fd, const uint8_t *d, size_t n) {
  while (n) {
    int k = send(fd, d, n, 0);
    if (k <= 0) return false;
    d += k;
    n -= k;
  }
  return true;
}

void streamTask(void *) {
  const size_t HEAD = 80;
  httpd_req_t *r;
  for (;;) {
    xQueueReceive(streamQueue, &r, portMAX_DELAY);
    int fd = httpd_req_to_sockfd(r);
    const char *hello = "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n";
    bool ok = sendAll(fd, (const uint8_t *)hello, strlen(hello));
    uint32_t seen = frameSeq - 1, soundFrom = soundAt, busy = 0, count = 0, since = millis(), quiet = millis();
    while (ok && !uxQueueMessagesWaiting(streamQueue)) {  // a newer viewer takes over
      if (frameSeq == seen || !frameLen) {
        if (millis() - quiet > 4000) break;  // camera has stopped, so let the app ask why
        vTaskDelay(1);
        continue;
      }
      quiet = lastViewer = lastStream = millis();
      xSemaphoreTake(frameLock, portMAX_DELAY);
      uint32_t pic = frameLen;
      seen = frameSeq;
      memcpy(streamBuf + HEAD, frameBuf, pic);
      xSemaphoreGive(frameLock);
      uint32_t pad = pic & 1;
      if (soundAt - soundFrom > 16000) soundFrom = soundAt;
      uint32_t snd = copySound((int16_t *)(streamBuf + HEAD + pic + pad), soundFrom, 16000) * 2;
      char state[64];
      uint32_t st = snprintf(state, sizeof state, "%u,%d,%u,%d,%d,%d,%d,%u", (unsigned)seen, recording ? 1 : 0, (unsigned)photoCount,
                             chessMode ? 1 : 0, sdOk ? 1 : 0, (int)batteryMv, sdOk ? 1 : flashOk ? 2 : 0, (unsigned)momentCount);
      uint32_t sizes[3] = {pic + pad, snd, st};
      uint8_t *start = streamBuf + HEAD - st - 12;  // everything goes out in one go
      memcpy(start, sizes, 12);
      memcpy(start + 12, state, st);
      uint32_t t = millis();
      ok = sendAll(fd, start, 12 + st + pic + pad + snd);
      busy += millis() - t;
      count++;
      if (millis() - since > 1000) {  // once a second: aim for at least 18 pictures a second
        uint32_t each = busy / count;
        int best = settings[S_Q].value, q = liveQuality;
        if (each > 45) q = min(q + (each > 70 ? 4 : 2), 28);
        else if (each < 28 && q > best) q--;
        if (q < best) q = best;
        liveQuality = q;
        busy = count = 0;
        since = millis();
      }
    }
    httpd_handle_t server = r->handle;
    httpd_req_async_handler_complete(r);
    httpd_sess_trigger_close(server, fd);
  }
}

esp_err_t onStream(httpd_req_t *r) {
  httpd_req_t *copy = nullptr;
  if (!cameraOk) {
    httpd_resp_set_status(r, "503 Service Unavailable");
    return httpd_resp_sendstr(r, "Camera not found. Switch off and reseat the ribbon.");
  }
  if (httpd_req_async_handler_begin(r, &copy) != ESP_OK) return ESP_FAIL;
  if (xQueueSend(streamQueue, &copy, pdMS_TO_TICKS(200)) != pdTRUE) {
    httpd_req_async_handler_complete(copy);
    return ESP_FAIL;
  }
  return ESP_OK;
}

// ---------------- colour settings, kept on the glasses so they survive everything ----------------
esp_err_t onGetLook(httpd_req_t *r) {
  static char text[400];
  text[0] = 0;
  prefs.getString("look", text, sizeof text);
  httpd_resp_set_type(r, "application/json");
  httpd_resp_set_hdr(r, "Cache-Control", "no-store");
  return httpd_resp_sendstr(r, text[0] ? text : "{}");
}
esp_err_t onSaveLook(httpd_req_t *r) {
  static char text[400];
  if (r->content_len < 2 || r->content_len >= sizeof text) return httpd_resp_send_err(r, HTTPD_400_BAD_REQUEST, "size");
  size_t at = 0;
  while (at < r->content_len) {
    int k = httpd_req_recv(r, text + at, r->content_len - at);
    if (k <= 0) return ESP_FAIL;
    at += k;
  }
  text[at] = 0;
  if (text[0] != '{') return httpd_resp_send_err(r, HTTPD_400_BAD_REQUEST, "json");
  prefs.putString("look", text);
  return httpd_resp_sendstr(r, "ok");
}

esp_err_t onPhoto(httpd_req_t *r) {
  if (!photoLen) return httpd_resp_send_404(r);
  httpd_resp_set_type(r, "image/jpeg");
  xSemaphoreTake(photoLock, portMAX_DELAY);
  esp_err_t e = httpd_resp_send(r, (const char *)photoBuf, photoLen);
  xSemaphoreGive(photoLock);
  return e;
}

esp_err_t onTime(httpd_req_t *r) {  // the app also tells us the time, in case there is no internet
  char v[16] = "";
  getParam(r, "t", v, sizeof v);
  time_t t = strtoul(v, nullptr, 10);
  if (t > 1700000000 && time(nullptr) < 1700000000) {
    timeval tv = {t, 0};
    settimeofday(&tv, nullptr);
  }
  return httpd_resp_sendstr(r, "ok");
}

esp_err_t onCommand(httpd_req_t *r) {
  char v[16] = "";
  getParam(r, "do", v, sizeof v);
  if (!strcmp(v, "photo")) wantPhoto = true;
  if (!strcmp(v, "record")) wantRecord = !wantRecord;
  return httpd_resp_sendstr(r, "ok");
}

esp_err_t onInfo(httpd_req_t *r) {
  char b[420];
  int n = snprintf(b, sizeof b, "{\"v\":11,\"cam\":%d,\"mic\":%d,\"store\":\"%s\",\"freeKB\":%u,\"set\":{", cameraId, micOk ? 1 : 0,
                   sdOk ? "card" : flashOk ? "flash" : "none",
                   (unsigned)(sdOk ? (SD_MMC.totalBytes() - SD_MMC.usedBytes()) / 1024 : flashOk ? FFat.freeBytes() / 1024 : 0));
  for (int i = 0; i < S_COUNT; i++) n += snprintf(b + n, sizeof b - n, "%s\"%s\":%d", i ? "," : "", settings[i].key, settings[i].value);
  snprintf(b + n, sizeof b - n, "}}");
  httpd_resp_set_type(r, "application/json");
  httpd_resp_set_hdr(r, "Cache-Control", "no-store");
  return httpd_resp_sendstr(r, b);
}

esp_err_t onSet(httpd_req_t *r) {
  char k[12] = "", v[12] = "";
  if (getParam(r, "k", k, sizeof k) && getParam(r, "v", v, sizeof v))
    for (int i = 0; i < S_COUNT; i++)
      if (!strcmp(k, settings[i].key)) {
        Change c = {i, constrain(atoi(v), settings[i].lo, settings[i].hi)};
        xQueueSend(changes, &c, 0);
      }
  return httpd_resp_sendstr(r, "ok");
}

// Second small server on port 81 for saved files, so a long download never blocks the live view.
char fileOrigin[40];
void allowApp(httpd_req_t *r) {  // the app page (port 80) may read answers from this one
  IPAddress ip = net == OWN_WIFI ? WiFi.softAPIP() : WiFi.localIP();
  snprintf(fileOrigin, sizeof fileOrigin, "http://%s", ip.toString().c_str());
  httpd_resp_set_hdr(r, "Access-Control-Allow-Origin", fileOrigin);
}

bool ourFile(const char *n) { return !strncmp(n, "IMG", 3) || !strncmp(n, "VID", 3); }

// Turns ?f=IMG0001.jpg into a full path, looking on the card first. False if there is no such file.
bool findFile(httpd_req_t *r, char *name, size_t nameSize, char *path, size_t pathSize) {
  if (!getParam(r, "f", name, nameSize) || !ourFile(name)) return false;
  for (char *p = name; *p; p++)
    if (!isalnum((unsigned char)*p) && *p != '.') return false;
  struct stat st;
  for (const char *folder : {"/sdcard", "/ffat"}) {
    snprintf(path, pathSize, "%s/%s", folder, name);
    if (stat(path, &st) == 0) return true;
  }
  return false;
}

esp_err_t onList(httpd_req_t *r) {
  allowApp(r);
  httpd_resp_set_type(r, "application/json");
  httpd_resp_set_hdr(r, "Cache-Control", "no-store");
  httpd_resp_sendstr_chunk(r, "[");
  bool first = true;
  for (const char *folder : {"/sdcard", "/ffat"}) {
    if (!(folder[1] == 's' ? sdOk : flashOk)) continue;
    DIR *d = opendir(folder);
    if (!d) continue;
    while (struct dirent *e = readdir(d)) {
      if (!ourFile(e->d_name) || !strcmp(e->d_name, clipName)) continue;
      char path[64], line[120];
      struct stat st = {};
      snprintf(path, sizeof path, "%s/%.40s", folder, e->d_name);
      stat(path, &st);
      snprintf(line, sizeof line, "%s{\"n\":\"%.40s\",\"s\":%u,\"t\":%lld}", first ? "" : ",", e->d_name, (unsigned)st.st_size, (long long)st.st_mtime);
      first = false;
      httpd_resp_sendstr_chunk(r, line);
    }
    closedir(d);
  }
  httpd_resp_sendstr_chunk(r, "]");
  return httpd_resp_sendstr_chunk(r, nullptr);
}

esp_err_t onDelete(httpd_req_t *r) {
  char name[32] = "", path[48];
  allowApp(r);
  if (!findFile(r, name, sizeof name, path, sizeof path) || !strcmp(name, clipName)) return httpd_resp_send_404(r);
  unlink(path);
  return httpd_resp_sendstr(r, "ok");
}

esp_err_t onFiles(httpd_req_t *r) {
  char name[32] = "", path[48];
  allowApp(r);
  if (httpd_req_get_url_query_len(r)) {
    if (!findFile(r, name, sizeof name, path, sizeof path)) return httpd_resp_send_404(r);
    int fd = open(path, O_RDONLY);
    if (fd < 0) return httpd_resp_send_404(r);
    static char chunk[8192];
    httpd_resp_set_type(r, strstr(name, ".avi") ? "video/x-msvideo" : "image/jpeg");
    int n;
    esp_err_t e = ESP_OK;
    while (e == ESP_OK && (n = read(fd, chunk, sizeof chunk)) > 0) e = httpd_resp_send_chunk(r, chunk, n);
    close(fd);
    return e == ESP_OK ? httpd_resp_send_chunk(r, nullptr, 0) : e;
  }
  httpd_resp_set_type(r, "text/html");
  httpd_resp_sendstr_chunk(r, "<!DOCTYPE html><meta name=viewport content='width=device-width'><title>Saved files</title>"
    "<body style='font:18px/2.2 system-ui;padding:16px;background:#101214;color:#fff'><h1 style='font-size:20px'>Saved files</h1>");
  for (const char *folder : {"/sdcard", "/ffat"}) {
    DIR *d = (folder[1] == 's' ? sdOk : flashOk) ? opendir(folder) : nullptr;
    if (!d) continue;
    while (struct dirent *e = readdir(d)) {
      if (!ourFile(e->d_name)) continue;
      char line[160];
      snprintf(line, sizeof line, "<a style='color:#7cb8ff' href='/?f=%.30s'>%.30s</a><br>", e->d_name, e->d_name);
      httpd_resp_sendstr_chunk(r, line);
    }
    closedir(d);
  }
  return httpd_resp_sendstr_chunk(r, nullptr);
}

// ---------------- telling the website we are on ----------------
// Sends only the battery voltage, every 15 seconds. Never any pictures or sound.
void pingTask(void *) {
  NetworkClientSecure *tls = new NetworkClientSecure;
  tls->setInsecure();  // nothing private is sent, so there is no need to check certificates
  HTTPClient http;
  http.setReuse(true);
  http.setConnectTimeout(6000);
  http.setTimeout(6000);
  bool warned = false;
  for (;;) {
    if (net == JOINED && !warned && !http.connected() && heap_caps_get_largest_free_block(MALLOC_CAP_INTERNAL) <= 45000) {
      warned = true;
      Serial.printf("Low memory (%u), so the website may show offline\n", (unsigned)heap_caps_get_largest_free_block(MALLOC_CAP_INTERNAL));
    }
    if (net == JOINED && (http.connected() || heap_caps_get_largest_free_block(MALLOC_CAP_INTERNAL) > 45000)) {
      if (http.begin(*tls, "https://rayglasses.netlify.app/api/status")) {
        http.addHeader("Content-Type", "application/json");
        char body[32];
        snprintf(body, sizeof body, "{\"mv\":%d}", (int)batteryMv);
        int code = http.POST((uint8_t *)body, strlen(body));
        static int last = 0;
        if (code != last) Serial.printf("Website status update: %d\n", code);
        last = code;
        if (code > 0) http.getString();
        http.end();
      }
      vTaskDelay(pdMS_TO_TICKS(15000));
    } else {
      vTaskDelay(pdMS_TO_TICKS(1000));
    }
  }
}

esp_err_t onOpen(httpd_handle_t, int fd) {
  int yes = 1;  // send small pieces straight away instead of saving them up
  setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &yes, sizeof yes);
  return ESP_OK;
}

void startServers() {
  httpd_handle_t a = nullptr, b = nullptr;
  httpd_config_t c = HTTPD_DEFAULT_CONFIG();
  c.lru_purge_enable = true;
  c.max_uri_handlers = 14;
  c.max_open_sockets = 6;
  c.open_fn = onOpen;
  c.stack_size = 6144;
  if (httpd_start(&a, &c) == ESP_OK) {
    httpd_uri_t u[] = {
      {.uri = "/", .method = HTTP_GET, .handler = onLoader, .user_ctx = nullptr},
      {.uri = "/basic", .method = HTTP_GET, .handler = onPage, .user_ctx = nullptr},
      {.uri = "/frame", .method = HTTP_GET, .handler = onFrame, .user_ctx = nullptr},
      {.uri = "/av", .method = HTTP_GET, .handler = onFrame, .user_ctx = (void *)1},
      {.uri = "/stream", .method = HTTP_GET, .handler = onStream, .user_ctx = nullptr},
      {.uri = "/look", .method = HTTP_GET, .handler = onGetLook, .user_ctx = nullptr},
      {.uri = "/look", .method = HTTP_POST, .handler = onSaveLook, .user_ctx = nullptr},
      {.uri = "/time", .method = HTTP_POST, .handler = onTime, .user_ctx = nullptr},
      {.uri = "/info", .method = HTTP_GET, .handler = onInfo, .user_ctx = nullptr},
      {.uri = "/set", .method = HTTP_POST, .handler = onSet, .user_ctx = nullptr},
      {.uri = "/photo", .method = HTTP_GET, .handler = onPhoto, .user_ctx = nullptr},
      {.uri = "/cmd", .method = HTTP_POST, .handler = onCommand, .user_ctx = nullptr},
    };
    for (auto &x : u) httpd_register_uri_handler(a, &x);
  }
  c.server_port = 81;
  c.ctrl_port += 1;
  c.max_open_sockets = 2;
  if (httpd_start(&b, &c) == ESP_OK) {
    httpd_uri_t u[] = {
      {.uri = "/", .method = HTTP_GET, .handler = onFiles, .user_ctx = nullptr},
      {.uri = "/list", .method = HTTP_GET, .handler = onList, .user_ctx = nullptr},
      {.uri = "/delete", .method = HTTP_POST, .handler = onDelete, .user_ctx = nullptr},
    };
    for (auto &x : u) httpd_register_uri_handler(b, &x);
  }
}

// ---------------- connecting to the phone ----------------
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
  if (net == OWN_WIFI && WiFi.status() != WL_CONNECTED) {
    // Look for the hotspot every 30 seconds, but never while a phone is using our own Wi-Fi
    if (millis() - lastTry > 30000 && WiFi.softAPgetStationNum() == 0) {
      lastTry = millis();
      WiFi.mode(WIFI_AP_STA);
      WiFi.begin(HOTSPOT_NAME, HOTSPOT_PASSWORD);
    }
    return;
  }
  if (WiFi.status() == WL_CONNECTED) {
    if (net == JOINED) return;
    if (net == OWN_WIFI) {  // the hotspot appeared, so our own Wi-Fi is not needed any more
      WiFi.mode(WIFI_STA);
      WiFi.setSleep(false);
    }
    net = JOINED;
    everJoined = true;
    IPAddress gate = WiFi.gatewayIP();
    // iPhone hotspots always use 172.20.10.x, so take a fixed address you can bookmark
    if (gate == IPAddress(172, 20, 10, 1))
      WiFi.config(IPAddress(172, 20, 10, 10), gate, IPAddress(255, 255, 255, 240), gate);
    MDNS.end();
    if (MDNS.begin("rayglasses")) MDNS.addService("http", "tcp", 80);
    configTime(0, 0, "pool.ntp.org", "time.google.com");  // sets the clock, so saved files know when they were taken
    Serial.printf("READY. On your phone open http://%s\n", WiFi.localIP().toString().c_str());
    return;
  }
  if (net == JOINED) {
    net = JOINING;
    Serial.println("Hotspot lost, trying again");
  }
  if (!everJoined && millis() - netStart > 40000) {
    net = OWN_WIFI;
    lastTry = millis();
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
  stopping = true;
  for (int i = 0; i < 300 && (recording || rolling); i++) delay(10);  // let the clip finish saving
  setHelperBit(BIT_LED, false);
  setHelperBit(BIT_BATTERY, false);
  while (digitalRead(PIN_PWR) == LOW) delay(10);  // power cuts when you let go
  delay(1000);
  // Still running means the USB cable is powering the board, so carry on as normal.
  stopping = false;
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
  sendBuf = (uint8_t *)ps_malloc(FRAME_MAX + 2 + 32000);  // picture plus a second of sound
  photoBuf = (uint8_t *)ps_malloc(PHOTO_MAX);
  uint32_t *sizes = (uint32_t *)ps_malloc(AviWriter::MAX_CHUNKS * 4);
  chunkBuf = (uint8_t *)heap_caps_malloc(CHUNK, MALLOC_CAP_DMA | MALLOC_CAP_INTERNAL);
  if (!frameBuf || !sendBuf || !photoBuf || !sizes || !chunkBuf) {
    Serial.println("Out of memory. Check Tools > PSRAM is set to OPI PSRAM");
    return;
  }
  avi.setBuffers(chunkBuf, CHUNK, sizes);
  changes = xQueueCreate(24, sizeof(Change));
  streamQueue = xQueueCreate(2, sizeof(httpd_req_t *));
  streamBuf = (uint8_t *)ps_malloc(80 + FRAME_MAX + 2 + 32000);
  if (!streamBuf) return;
  loadSettings();

  mountCard();
  if (!sdOk) Serial.println("No memory card, so video only records while the app is open on your phone");

  startNetwork();

  cameraOk = startCamera();
  startServers();
  xTaskCreatePinnedToCore(streamTask, "stream", 6144, nullptr, 4, &streamWorker, 0);
  if (cameraOk) xTaskCreatePinnedToCore(cameraTask, "camera", 8192, nullptr, 2, nullptr, 1);

  startMic();
  mountFlash();
  xTaskCreatePinnedToCore(pingTask, "ping", 8192, nullptr, 1, nullptr, 0);

  // You are probably still holding PWR from switching on, so wait for you to let go.
  while (digitalRead(PIN_PWR) == LOW) delay(10);
}

void loop() {
  netTick();
  int b = boot.check(true);
  if (b == 1) wantPhoto = true;
  if (b == 2) wantRecord = !wantRecord;
  if (b == 3) wantKeep = true;  // save the last minute

  int p = pwr.check(false);
  if (p == 1) {
    chessMode = !chessMode;
    Serial.printf("Chess mode %s\n", chessMode ? "on" : "off");
  }
  if (p == 3) powerOff();

  if (flashes) {  // quick flashes: something could not be saved
    for (; flashes; flashes = flashes - 1) { setHelperBit(BIT_LED, false); delay(80); setHelperBit(BIT_LED, true); delay(80); }
  }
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
