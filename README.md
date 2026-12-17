# Ray glasses

Camera glasses built on a Waveshare ESP32-S3-CAM-OVxxxx.

- `site/` is the phone app. Netlify publishes this folder at https://rayglasses.netlify.app
- `ray_glasses/` is the Arduino code for the glasses. Open `ray_glasses.ino` and set your hotspot name and password.

Never commit your real hotspot password. Put it in `ray_glasses/secrets.h`, which git ignores:
`const char *HOTSPOT_PASSWORD = "...";`

`site/ai1/` holds YOLOX nano (Megvii, Apache 2.0) and ONNX Runtime Web (Microsoft, MIT).
`site/chess1/` holds ChessCam's board reader and model (Pbatch, MIT, see the notices in that folder), LiteRT.js (Google, Apache 2.0)
and Stockfish.js 19 (GPLv3, source at https://github.com/nmrugg/stockfish.js). Two small changes: import paths, and how `vision/model.js` starts its worker.
The LiteRT runtime itself loads from jsDelivr. `node test/chess.mjs` checks the game following.
`site/inter.woff2` is Inter (SIL Open Font License).
