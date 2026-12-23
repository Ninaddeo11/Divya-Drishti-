"""Check the bundled API locally, or pass a deployed origin to check routing too."""
import os
import sys
from pathlib import Path

import httpx


def check(client, hosted):
    health = client.get("/api/v1/health").raise_for_status().json()
    assert health["segments"] > 0
    first = client.get("/api/v1/segments").raise_for_status().json()[0]
    prediction = client.post("/api/v1/ml/predict", json={"id": first["id"]})
    assert prediction.raise_for_status().json() == first["prediction"]
    assert "/api/v1/health" in client.get("/openapi.json").json()["paths"]
    assert "Swagger UI" in client.get("/docs").text
    for fmt in ("csv", "geojson", "pdf"):
        result = client.get("/api/v1/reports/export/" + fmt).raise_for_status()
        assert 100 < len(result.content) < 4_500_000
        if fmt == "pdf":
            assert result.content.startswith(b"%PDF")
    if hosted:
        assert "ReDoc" in client.get("/redoc").raise_for_status().text
        missing = client.get("/api/v1/does-not-exist")
        assert missing.status_code == 404 and missing.json()["detail"] == "Not Found"
        for route in ("/", "/about", "/camera", "/authority/dashboard", "/driver/advisor", "/intelligence/model"):
            assert 'id="root"' in client.get(route).raise_for_status().text
        assert client.get("/context.json").json()["type"] == "FeatureCollection"
        assert "javascript" in client.get("/sw.js").raise_for_status().headers["content-type"]
        for asset in ("road.tflite", "detail.tflite", "drive.mp4", "vision_wasm_internal.wasm", "yolo11n.onnx", "yolo11s.onnx"):
            with client.stream("GET", "/assets/vision/" + asset) as response:
                response.raise_for_status()
                assert "text/html" not in response.headers["content-type"]
                assert next(response.iter_bytes())
    print("Checks passed for", health["segments"], "segments")


if __name__ == "__main__":
    if len(sys.argv) > 1:
        with httpx.Client(base_url=sys.argv[1], timeout=60, follow_redirects=True) as client:
            check(client, True)
    else:
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
        os.environ["SQLITE_PATH"] = "missing-directory/unused.db"
        from api.index import app
        from fastapi.testclient import TestClient

        with TestClient(app) as client:
            check(client, False)
