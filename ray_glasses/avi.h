// avi.h: packs JPEG frames and microphone sound into a normal .avi video file on the microSD card.
// You should not need to touch this file.
#pragma once
#include <stdint.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>

class AviWriter {
 public:
  static const uint32_t MAX_FRAMES = 36000;        // about 30 minutes at 20 fps
  static const uint32_t MAX_BYTES = 1900000000UL;  // stay under the 2 GB AVI limit

  static const uint32_t MAX_CHUNKS = MAX_FRAMES * 2;  // one picture and one bit of sound each time
  static const uint32_t SOUND = 0x80000000UL;         // marks a list entry as sound
  static const uint32_t RATE = 16000;                 // sound samples per second

  // chunk: work buffer in fast internal memory. sizes: list with room for MAX_CHUNKS numbers.
  void setBuffers(uint8_t *chunk, size_t chunkSize, uint32_t *sizes) {
    buf = chunk; cap = chunkSize; idx = sizes;
  }
  bool isOpen() const { return fd >= 0; }
  uint32_t frameCount() const { return frames; }

  bool open(const char *path, uint16_t w, uint16_t h) {
    if (!buf || !idx) return false;
    fd = ::open(path, O_WRONLY | O_CREAT | O_TRUNC, 0666);
    if (fd < 0) return false;
    width = w; height = h; frames = 0; chunks = 0; samples = 0; fill = 0; moviBytes = 4; biggest = 0; ok = true;
    uint8_t head[HEAD];
    makeHeader(head, 66666, 0);
    put(head, HEAD);
    return ok;
  }

  // Returns false when the card is full, has failed, or the clip hit its maximum length.
  bool add(const uint8_t *jpg, uint32_t len) {
    if (fd < 0 || !ok || frames >= MAX_FRAMES) return false;
    if (!chunk("00dc", jpg, len, 0)) return false;
    frames++;
    if (len > biggest) biggest = len;
    if (frames % 100 == 0) fsync(fd);  // limits the loss if the battery dies mid clip
    return ok;
  }
  bool addSound(const int16_t *pcm, uint32_t count) {
    if (fd < 0 || !ok) return false;
    if (!count) return true;
    if (!chunk("01wb", (const uint8_t *)pcm, count * 2, SOUND)) return false;
    samples += count;
    return ok;
  }

  // millisTaken: how long the clip lasted, so it plays back at real speed.
  bool close(uint32_t millisTaken) {
    if (fd < 0) return false;
    uint8_t h[16];
    memcpy(h, "idx1", 4); le32(h + 4, chunks * 16);
    put(h, 8);
    uint32_t off = 4;
    for (uint32_t i = 0; i < chunks; i++) {
      uint32_t len = idx[i] & ~SOUND;
      memcpy(h, idx[i] & SOUND ? "01wb" : "00dc", 4); le32(h + 4, 0x10); le32(h + 8, off); le32(h + 12, len);
      put(h, 16);
      off += 8 + len + (len & 1);
    }
    flush();
    uint32_t us = frames ? (uint32_t)((uint64_t)millisTaken * 1000 / frames) : 66666;
    uint8_t head[HEAD];
    makeHeader(head, us ? us : 1, frames);
    if (lseek(fd, 0, SEEK_SET) != 0 || write(fd, head, HEAD) != (int)HEAD) ok = false;
    if (::close(fd) != 0) ok = false;
    fd = -1;
    return ok;
  }

 private:
  static const uint32_t HEAD = 324;
  int fd = -1;
  uint8_t *buf = nullptr; size_t cap = 0, fill = 0;
  uint32_t *idx = nullptr;
  uint32_t frames = 0, chunks = 0, samples = 0, moviBytes = 4, biggest = 0;
  uint16_t width = 0, height = 0;
  bool ok = true;

  bool chunk(const char *id, const uint8_t *d, uint32_t len, uint32_t flag) {
    if (chunks >= MAX_CHUNKS || moviBytes + len > MAX_BYTES) return false;
    uint8_t h[8];
    memcpy(h, id, 4); le32(h + 4, len);
    put(h, 8);
    put(d, len);
    if (len & 1) { uint8_t z = 0; put(&z, 1); }
    idx[chunks++] = len | flag;
    moviBytes += 8 + len + (len & 1);
    return ok;
  }
  static void le32(uint8_t *p, uint32_t v) { p[0] = v; p[1] = v >> 8; p[2] = v >> 16; p[3] = v >> 24; }
  static void le16(uint8_t *p, uint16_t v) { p[0] = v; p[1] = v >> 8; }

  void flush() {
    if (fill && write(fd, buf, fill) != (int)fill) ok = false;
    fill = 0;
  }
  void put(const uint8_t *d, size_t n) {
    while (n && ok) {
      size_t k = cap - fill < n ? cap - fill : n;
      memcpy(buf + fill, d, k);
      fill += k; d += k; n -= k;
      if (fill == cap) flush();
    }
  }
  void makeHeader(uint8_t *p, uint32_t usPerFrame, uint32_t n) {
    memset(p, 0, HEAD);
    uint32_t total = HEAD - 8 + (moviBytes - 4) + 8 + (n ? chunks : 0) * 16;
    memcpy(p, "RIFF", 4); le32(p + 4, total); memcpy(p + 8, "AVI LIST", 8);
    le32(p + 16, 292); memcpy(p + 20, "hdrlavih", 8); le32(p + 28, 56);
    uint8_t *a = p + 32;                       // main header
    le32(a, usPerFrame); le32(a + 12, 0x10); le32(a + 16, n);
    le32(a + 24, 2); le32(a + 28, biggest); le32(a + 32, width); le32(a + 36, height);
    memcpy(p + 88, "LIST", 4); le32(p + 92, 116); memcpy(p + 96, "strlstrh", 8); le32(p + 104, 56);
    uint8_t *s = p + 108;                      // stream header
    memcpy(s, "vidsMJPG", 8); le32(s + 20, usPerFrame); le32(s + 24, 1000000);
    le32(s + 32, n); le32(s + 36, biggest); le32(s + 40, 0xFFFFFFFF);
    le16(s + 52, width); le16(s + 54, height);
    memcpy(p + 164, "strf", 4); le32(p + 168, 40);
    uint8_t *f = p + 172;                      // picture format
    le32(f, 40); le32(f + 4, width); le32(f + 8, height); le16(f + 12, 1); le16(f + 14, 24);
    memcpy(f + 16, "MJPG", 4); le32(f + 20, (uint32_t)width * height * 3);
    memcpy(p + 212, "LIST", 4); le32(p + 216, 92); memcpy(p + 220, "strlstrh", 8); le32(p + 228, 56);
    uint8_t *t = p + 232;                      // sound stream header
    memcpy(t, "auds", 4); le32(t + 20, 2); le32(t + 24, RATE * 2); le32(t + 32, samples);
    le32(t + 36, RATE * 2); le32(t + 40, 0xFFFFFFFF); le32(t + 44, 2);
    memcpy(p + 288, "strf", 4); le32(p + 292, 16);
    uint8_t *w = p + 296;                      // sound format: 16 bit, one channel
    le16(w, 1); le16(w + 2, 1); le32(w + 4, RATE); le32(w + 8, RATE * 2); le16(w + 12, 2); le16(w + 14, 16);
    memcpy(p + 312, "LIST", 4); le32(p + 316, moviBytes); memcpy(p + 320, "movi", 4);
  }
};
