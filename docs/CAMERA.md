# Road camera
The browser processes video locally with MediaPipe EfficientDet Lite0. It requests a rear-facing camera when available without a microphone. A USB dashcam must appear as a browser video input. Stop releases the stream. No frames are uploaded. Voice has a ten-second cooldown.

Amber highlights require a horizontal centre between 29% and 71%, a bottom edge below mid-height and height at least 9.5% of the frame. The largest qualifying class must repeat twice to trigger a warning. This does not track individual objects or estimate lanes, distance, speed or crash probability. Test parked or with recorded video only.

The loop is a 23-second excerpt from [Udacity highway footage](https://github.com/udacity/CarND-Advanced-Lane-Lines/blob/master/project_video.mp4) starting at 26 seconds, separate from Pune. The [model](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite) and WASM runtime are local. See licences in frontend/public/assets/vision.

With Chrome, Playwright and the server running, run python scripts/check_camera.py to check the replay and virtual camera lifecycle.

## Model comparison
All 80 named classes in the two model label files are enabled by default. The optional road filter changes display only. Lower Display to 20% to investigate low-confidence guesses. Road alerts still require at least 36% and a road-user class. Up to 30 model results are requested per scan. [Lite2](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float16/1/efficientdet_lite2.tflite) is an optional alternative. Switching models restarts the source.

Chrome virtual camera check with scikit-image v0.22 coffee.png, chelsea.png and astronaut.png displayed sequentially for three seconds each at 640x480, 10 fps. Both models detected cup, cat and person. Spot readings of 8.7 scans/s (Lite0) and 3.7 (Lite2) are device-specific, not accuracy estimates. Run python scripts/check_objects.py path/to/objects.y4m with a matching local YUV420p fixture. Physical camera, lighting and view angle can change results.
