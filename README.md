# Ray glasses

Camera glasses built on a Waveshare ESP32-S3-CAM-OVxxxx.

- `site/` is the phone app. Netlify publishes this folder at https://rayglassess.netlify.app
- `ray_glasses/` is the Arduino code for the glasses. Open `ray_glasses.ino` and set your hotspot name and password.

Never commit your real hotspot password. Keep the placeholder in this repo and change it only in the copy on your laptop.

`site/ai1/` holds YOLOX nano (Megvii, Apache 2.0) and ONNX Runtime Web (Microsoft, MIT).
`site/familjen.woff2` is Familjen Grotesk (SIL Open Font License).
