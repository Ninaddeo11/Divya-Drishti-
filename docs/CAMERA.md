# Road camera
The browser processes video locally. The default **Auto** mode runs Ultralytics YOLO11s with ONNX Runtime Web on the GPU (WebGPU) and steps down to YOLO11n, then MediaPipe EfficientDet Lite0, when the device cannot sustain 6 scans/s. It requests a rear-facing camera when available without a microphone. A USB dashcam must appear as a browser video input. Stop releases the stream. No frames are uploaded. Voice has a ten-second cooldown.

Amber highlights require a horizontal centre between 29% and 71%, a bottom edge below mid-height and height at least 9.5% of the frame. The largest qualifying class must repeat twice to trigger a warning. Objects are tracked across scans (IoU matching, three confirmations before display, class voting). Time to contact is approximated from box growth. A lane overlay is drawn when both markings are found with a consistent width; the camera never gives turn instructions, which come from the planned route's map geometry and GPS. It does not measure distance, speed or crash probability. Test parked or with recorded video only.

The loop is a 23-second excerpt from [Udacity highway footage](https://github.com/udacity/CarND-Advanced-Lane-Lines/blob/master/project_video.mp4) starting at 26 seconds, separate from Pune. The [model](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite) and WASM runtime are local. See licences in frontend/public/assets/vision.

With Chrome, Playwright and the server running, run python scripts/check_camera.py to check the replay and virtual camera lifecycle.

## Model comparison
All 80 named classes in the two model label files are enabled by default. The optional road filter changes display only. Lower Display to 20% to investigate low-confidence guesses. Road alerts still require at least 36% and a road-user class. Up to 30 model results are requested per scan. [Lite2](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float16/1/efficientdet_lite2.tflite) is an optional alternative. Switching models restarts the source.

Chrome virtual camera check with scikit-image v0.22 coffee.png, chelsea.png and astronaut.png displayed sequentially for three seconds each at 640x480, 10 fps. Both models detected cup, cat and person. Spot readings of 8.7 scans/s (Lite0) and 3.7 (Lite2) are device-specific, not accuracy estimates. Run python scripts/check_objects.py path/to/objects.y4m with a matching local YUV420p fixture. Physical camera, lighting and view angle can change results.

## Detector accuracy
Published COCO val2017 mAP (human labels, all 80 classes): EfficientDet Lite0 25.7, Lite2 34.0 (TensorFlow Lite Model Maker), YOLO11n 39.5, YOLO11s 47.0 (Ultralytics docs).

On our own footage there are no human labels, so `scripts/benchmark_detectors.py` scores each model against YOLO11x (54.7 mAP) as a reference labeller: 45 frames of the bundled daytime highway clip, 94 road objects, IoU 0.5, threshold 0.30, car/truck/bus merged. Results in `ml/outputs/detector_benchmark.json`:

| Model | Precision | Recall | F1 | Recall, near objects (≥40 px) |
|---|---|---|---|---|
| EfficientDet Lite0 | 0.963 | 0.830 | 0.891 | 0.893 |
| EfficientDet Lite2 | 1.000 | 0.894 | 0.944 | 0.947 |
| YOLO11n | 0.946 | 0.926 | 0.935 | 0.973 |
| YOLO11s | 0.947 | 0.957 | 0.952 | 1.000 |

Limits: the reference is from the YOLO family and favours YOLO; one sunny US highway clip; mostly cars. No night, rain, fog, Indian traffic (auto-rickshaws, cattle, dense two-wheelers) or rural-road evaluation has been done. COCO has no auto-rickshaw class. Fine-tuning on the India Driving Dataset (IDD) is the planned next step.

Speed (scans/s on the bundled clip, Chrome 14x, loop capped near 15/s): RTX 4060 laptop GPU, all four models about 14; Intel Iris Xe integrated GPU, YOLO11s 3.8, Lite2 8.2, Lite0 12.6. Chrome on Windows uses the integrated GPU unless Windows graphics settings set Chrome to High performance.

YOLO11 weights are AGPL-3.0 (see frontend/public/assets/vision/YOLO11-LICENSE.txt).
