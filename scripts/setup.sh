#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
uv venv --python 3.14 --allow-existing
uv pip install -r requirements-dev.txt
.venv/bin/python -m backend.database
cd frontend
npm ci
npm run build
