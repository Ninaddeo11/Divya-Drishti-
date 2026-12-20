$ErrorActionPreference="Stop"
Set-Location "$PSScriptRoot/.."
uv venv --python 3.14 --allow-existing
if ($LASTEXITCODE) {throw "Environment setup failed"}
uv pip install -r requirements-dev.txt
if ($LASTEXITCODE) {throw "Dependency installation failed"}
.venv/Scripts/python -m backend.database
if ($LASTEXITCODE) {throw "Seeding failed"}
Push-Location frontend
try {
 npm.cmd ci
 if ($LASTEXITCODE) {throw "npm ci failed"}
 npm.cmd run build
 if ($LASTEXITCODE) {throw "Build failed"}
} finally {Pop-Location}
