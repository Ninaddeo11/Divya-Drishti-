# Deploy Divya Drishti to Vercel

1. Import the repository as one [Vercel Services](https://vercel.com/docs/services) project at the repository root. Remove any project-wide framework, build, install or output overrides from a previous deployment.
2. Use Node 24.x and Python 3.14. The app service loads api.index:app. The frontend service builds Vite from frontend/ using its own package lock.
3. No secrets, database URL, migration or seed job are needed. Open a preview first. From the repository run `python scripts/verify_vercel.py https://your-preview-host` with the runtime requirements installed. Protected previews may require authenticated browser access.
4. In a browser, reload /authority/dashboard and /driver/advisor directly. Check the map, run an approach and download a report. On /camera use Play dashcam demo. Test camera permissions over HTTPS only when parked. Keep the research disclaimer visible.

## Routing and local checks

The app service owns /api and descendants, /docs and descendants, /redoc and /openapi.json. The original path reaches FastAPI, including /api/v1. The frontend receives other paths. Its local rewrite supports SPA navigation. A missing API endpoint must return a JSON 404.

Browser requests and downloads use relative URLs. There is no server-side service caller and therefore no runtime binding. Never expose a private service URL in a VITE_ variable. PostGIS belongs to the separate local Compose setup. Open-Meteo is external.

With Python dependencies available and npm ci completed under frontend, run `vercel dev --local` from the root. In another terminal run `python scripts/verify_vercel.py http://localhost:3000`, adjusting the origin to the CLI output. Only the separate `npm --prefix frontend run dev:standalone` command proxies API requests to the local Python server on port 8000.

## Runtime

Vercel serves JS, CSS, map context, camera weights, WASM and video as static files. The API reads the packaged segment GeoJSON and computes predictions and explanations with the saved XGBoost model. Database settings have no effect on this read-only deployment. Regenerate the segment file locally and commit it to update coverage. Keep the model JSON, metadata, evaluation metrics and weather fallback in the repository.

The root requirements.txt contains runtime dependencies. Linux uses the CPU-only XGBoost wheel. Local training, PostGIS and tests use requirements-dev.txt in a separate environment. Do not install both sets together. For a local API check, run `python scripts/verify_vercel.py` from the repository root.

## Operations

The public demo has no user authentication. Enable Vercel deployment protection for restricted trials. GPS matching sends coordinates to the deployed API when enabled. Camera inference stays in the browser. Review host logs, privacy requirements and usage limits before inviting users. The initial map bundle is large and cold starts can delay the first response. This prototype is unsuitable for real driving.

References include [Vercel Python functions](https://vercel.com/docs/functions/runtimes/python) and [project configuration](https://vercel.com/docs/project-configuration).
