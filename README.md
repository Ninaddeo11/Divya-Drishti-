# Divya Drishti
See the Danger Before It Happens.

## Theme and problem
Theme: Safer Speeds on Rural Roads and Highways. A rural highway sign gives limited guidance about the next bend in rain or darkness. Drivers need time to respond. Road authorities need evidence for inspections.

## Solution overview
Open http://127.0.0.1:8000/camera and choose Play dashcam demo, Open video or Start camera. Test parked with camera permission on localhost or HTTPS. See docs/CAMERA.md.
Plan a route anywhere in India in Authority, inspect a coloured segment and switch to Driver to simulate the drive. Use Intelligence to see how a bend is judged and Reports to download the route as CSV, GeoJSON or PDF. This is a research demonstration only. Follow posted limits, signs and actual conditions.

## How it works
OSRM geometry becomes directed 100 m segments. Local UTM coordinates support three-point curvature estimates. The prototype starts with sqrt(127 R (e + f)), e = 0.05, dry f = 0.30 and wet f = 0.15. It applies a 0.95 comfort factor, downhill and vehicle reductions, a 20 km/h floor and a final posted cap. All limits here are simulated. The six engineering weights are 35% curvature, 10% slope, 10% road, 15% exposure, 20% black-spot proximity and 10% environment. XGBoost predicts a separate synthetic class. A warning combines 2.5 s reaction time, braking at 2.5 m/s² adjusted for downhill grade and a 20 m buffer. SQLite or PostGIS feeds FastAPI and a React map.

## Setup and run
For Vercel Services, import the repository root. The app and frontend services share one domain. Run `vercel dev --local` after installing dependencies. No database or environment variables are required for the bundled demo. See [Vercel deployment and checks](docs/VERCEL.md).

Use Python 3.14 via uv, Node 24 and npm, and Chrome with WebGL2. Extract into a writable folder. Run in the repository root. No key or environment file is needed for SQLite. The setup scripts install dependencies, replace the dedicated demo database and build the frontend.

Windows PowerShell
```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup.ps1
.venv/Scripts/python -m uvicorn backend.main:app --port 8000
```

Linux
```sh
sh scripts/setup.sh
.venv/bin/python -m uvicorn backend.main:app --port 8000
```

Open http://127.0.0.1:8000 and /docs on the same host. For separate frontend development run npm --prefix frontend run dev:standalone with the API running. Use the following individual commands to reproduce training or tests. Stop the server before retraining, then restart it. On Linux replace .venv/Scripts/python with .venv/bin/python.
```powershell
uv venv --python 3.14 --allow-existing
uv pip install -r requirements-dev.txt
.venv/Scripts/python -m ml.training.train_model
.venv/Scripts/python -m backend.database
npm --prefix frontend ci
npm --prefix frontend run build
.venv/Scripts/python -m pytest -q
```
With the server running use .venv/Scripts/python scripts/verify_project.py for smoke tests. For the optional capture install Playwright with uv pip install playwright, run .venv/Scripts/python -m playwright install ffmpeg and .venv/Scripts/python scripts/demo.py record with Chrome installed. Optional Compose users copy .env.example to .env, set a random URL-safe POSTGRES_PASSWORD and run docker compose up --build on a dedicated database. Compose was not exercised here.

## Data or components
Read data/data_sources.md and LICENSE. OpenStreetMap contributors supply ODbL geometry through OSRM and the OSM API. Open-Meteo is optional. All road attributes, weather presets and black-spot distances are synthetic. See backend/config.py for assumptions and ml/datasets/synthetic for training data. Load only trusted models and preprocessing files. Dependencies are in requirements.txt and frontend/package-lock.json. See docs for the API, data dictionary, model, architecture and limitations.

To append an OSRM route, run .venv/Scripts/python -m backend.data.osm_ingestion 73.771,18.385 73.755,18.366 "Sinhagad approach" with new longitude,latitude pairs and a distinct name, then reseed and restart. The bundled district label and background data are Pune-specific. Update those before presenting a different district.

## Results
The API loads the saved XGBoost model and feature metadata directly. Retraining is optional and requires a working scikit-learn installation. Windows Application Control blocked its compiled murmurhash module on the release machine. The bundled model was trained previously and its saved test confusion matrix was reproduced on 20 December 2026.

Windows, SQLite, Python 3.14, Node 24. 38 automated tests passed. Authority, Driver, Intelligence and Reports work on a route you plan anywhere in India (up to 400 km). Example: Wai to Mahabaleshwar gives 35.9 km in 360 segments of 100 m, with 3 hairpins. A hairpin is a bend under 50 m radius that turns back by at least 120°. With Car, Wet night and an assumed 80 km/h limit, the tightest bend near Wai has an estimated radius of 17 m and a wet advisory of 20 km/h. These are calculated demo outputs from OpenStreetMap geometry; road width, gradient, banking and friction are assumed. The home page story uses two bundled sample roads near Pune (197 segments, simulated attributes). The grouped synthetic test of 960 rows yielded XGBoost accuracy 73.4%, macro F1 0.752 and Random Forest accuracy 72.7%. See ml/outputs. The model is not applied to planned routes because they lack its input attributes. No field validation. Sparse geometry, stale weather, poor GPS and unmeasured friction can invalidate advice. Never use this prototype while driving.

## Demo and pitch links
[Captioned demo](deliverables/Demo.mp4), [script](deliverables/demo_video_script.md), [proposal](deliverables/Idea_Submission.pdf) and [pitch](deliverables/Pitch_Deck.pdf). Google Drive link pending. Regenerate the submission ZIP with .venv/Scripts/python scripts/package.py. It includes the demo and dashcam footage.

## Team
The project brief supplies the concept and methodology. Contributor names and individual responsibilities await confirmation.
