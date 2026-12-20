# DIVYA DRISHTI
Local PoC verified on Windows, 20 December 2026.

Release checks passed for npm ci, the production build, 30 pytest cases, API exports, the driver workflow and both virtual camera tests. Windows Application Control blocked native Rollup and scikit-learn components. The frontend now uses the WebAssembly Rollup package. The server uses the XGBoost Booster with a JSON feature schema and training medians. The 960-row holdout reproduced the saved confusion matrix. Training was completed on 19 December and could not be rerun on this machine on 20 December.

- [x] Project setup, backend and frontend
- [x] Geospatial ingestion via OSRM and OSM context
- [x] Segmentation, curve detection, prototype speed and risk engines
- [x] ML dataset preparation, training, evaluation and inference API
- [x] Driver simulator, authority dashboard and intervention rules
- [x] CSV, GeoJSON and PDF exports
- [x] Automated tests and clean SQLite installation
- [x] Eight-section README, proposal PDF, pitch deck and script
- [x] Captioned screen recording and repository ZIP

## ML status
Training executed, model saved and evaluation executed. Synthetic labels and synthetic training features. Real mapped geometry in the application. Real-world validation absent. XGBoost accuracy 0.734 and macro F1 0.752 on the synthetic holdout.

## Test status
30 total, 30 passed, 0 failed, 0 skipped. One Starlette TestClient deprecation warning on final run. A separate Chrome check exercised the landing map, corridor switching, selection, warning escalation, mobile width and all three downloads. Live Open-Meteo responded. The production bundle emits a size warning. The clean setup and test run preceded the final notice and minor API maintenance. The final build, browser checks and pytest also passed.

## Known limitations
See docs/LIMITATIONS.md. Docker engine unavailable. PostgreSQL, Linux and Docker deployment are unverified. Overpass did not return data here. Road metadata and grades are simulated, with a separate DEM reader. No official crash records, field GPS, audio or vibration verification. The two corridors cover one district. Matching supports one travel direction. Curve events are local estimates. The database uses JSON payloads and creation on seed instead of versioned migrations. The map, detail, ranking and analytics share views. The captioned demo and slide captures precede the final on-screen safety notice.

## Submission status
Idea, PoC, README, ZIP, video and pitch prepared for repository distribution. The 91.6-second recording has captions and no narration. The original proposal and actual team roster were unavailable. Verify those, the current portal rules and the public links before submission. No Drive upload or hackathon submission.
Camera extension verified in Chrome with recorded highway footage and a virtual camera. Car warning and stream shutdown passed. Physical camera untested.
Expanded camera display to 80 model classes. Lite0 and Lite2 passed the virtual camera category check. Dashcam warning and camera shutdown rechecked.
Vercel preparation on 20 December 2026. Production frontend build passed. All 30 tests passed separately in SQLite and bundled modes. Local API and static asset smoke checks passed. Linux wheels resolved for Python 3.14. A hosted Vercel deployment has not been verified.
