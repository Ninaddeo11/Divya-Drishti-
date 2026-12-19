# Road camera
The browser processes video locally with MediaPipe EfficientDet Lite0. It requests a rear-facing camera when available without a microphone. A USB dashcam must appear as a browser video input. Stop releases the stream. No frames are uploaded. Voice has a ten-second cooldown.

Amber highlights require a horizontal centre between 29% and 71%, a bottom edge below mid-height and height at least 9.5% of the frame. The largest qualifying class must repeat twice to trigger a warning. This does not track individual objects or estimate lanes, distance, speed or crash probability. Test parked or with recorded video only.

The loop is a 23-second excerpt from [Udacity highway footage](https://github.com/udacity/CarND-Advanced-Lane-Lines/blob/master/project_video.mp4) starting at 26 seconds, separate from Pune. The [model](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite) and WASM runtime are local. See licences in frontend/public/assets/vision.

With Chrome, Playwright and the server running, run python scripts/check_camera.py to check the replay and virtual camera lifecycle.
