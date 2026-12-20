from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import sys

root = Path(__file__).resolve().parents[1]
paths = [
    "api",
    "vercel.json",
    ".python-version",
    ".vercelignore",
    "requirements-dev.txt",
    "backend",
    "data",
    "docs",
    "frontend",
    "ml",
    "scripts",
    "tests",
    "deliverables",
    ".dockerignore",
    ".env.example",
    ".gitignore",
    "Dockerfile",
    "docker-compose.yml",
    "requirements.txt",
    "LICENSE",
    "BUILD_STATUS.md",
    "README.md",
]


def files():
    for name in paths:
        path = root / name
        for f in path.rglob("*") if path.is_dir() else [path]:
            if not f.is_file() or set(f.parts) & {
                "node_modules",
                "dist",
                "__pycache__",
                ".venv",
                ".pytest_cache",
            }:
                continue
            if (
                f.suffix in (".log", ".tmp", ".zip", ".db", ".pyc")
                or f.name == ".env"
            ):
                continue
            yield f


dest = root / "deliverables/DIVYA_DRISHTI_POC.zip"
with ZipFile(dest, "w", ZIP_DEFLATED) as z:
    for f in files():
        z.write(f, f.relative_to(root))
with ZipFile(dest) as z:
    assert z.testzip() is None
    assert (
        len([l for l in z.read("README.md").splitlines() if l.startswith(b"## ")]) == 8
    )
    assert all(
        n in z.namelist()
        for n in [
            "ml/models/model.json",
            "frontend/package-lock.json",
            "data/sample_roads.geojson",
            "backend/main.py",
            "frontend/public/assets/vision/drive.mp4",
            "frontend/public/assets/vision/road.tflite",
            "frontend/public/assets/vision/detail.tflite",
            "deliverables/Demo.mp4",
        ]
    )
    print(len(z.namelist()), dest.stat().st_size)
    if "--verify" in sys.argv:
        z.extractall(root / ".work/review")
