import pytest, math
from fastapi.testclient import TestClient
from backend.main import app
from backend.core.engine import *
from backend.core.segmentation import radius, segments
from backend.service import analyse, encode, features, model, meta
from ml.training.generate_synthetic_data import generate

client = TestClient(app)
base = "/api/v1/"


@pytest.mark.parametrize("r", [25, 100, 600, 80])
def test_circle(r):
    assert radius((0, r), (r, 0), (0, -r)) == pytest.approx(r)


def test_geometry():
    assert radius((0, 0), (1, 1), (2, 2)) == 10000
    assert radius((0, 0), (0, 0), (2, 2)) == 10000
    assert radius((0, 0), (10, 0.001), (20, 0)) > 500
    for invalid in [[], [(0, 0)] * 2, [(0, 0), (math.nan, 1)]]:
        with pytest.raises(ValueError):
            list(segments(invalid))
    for size in [50, 100, 200]:
        rows = list(segments([(73, 18), (73, 18), (73, 18.01)], size))
        assert rows[0]["length"] == size
        assert (
            rows[0]["geometry"]["coordinates"][-1]
            == rows[1]["geometry"]["coordinates"][0]
        )


def test_speed():
    assert speed(100, 100) > speed(100, 100, wet=True)
    assert speed(100, 100) > speed(100, 100, -8) > speed(100, 100, -8, "Heavy")
    assert speed(1000, 30) == 30 and speed(1, 60) == 20 and speed(1, 10) == 10


@pytest.mark.parametrize(
    "n,b", [(29, "Green"), (30, "Amber"), (54.9, "Amber"), (55, "Red")]
)
def test_band(n, b):
    assert band(n) == b


def test_risk():
    assert score({}) == 0 and score({"curve": 100}) == 35
    assert score(dict.fromkeys(WEIGHTS, 200)) == 100
    assert score({"curve": 100}, {"curve": 0.5}) == 50
    assert analyse()[0]["score"] > analyse("Dry day")[0]["score"]


def test_alert():
    assert warning(72, 36, 100) == dict(level="Caution", lookahead=130)
    assert warning(30, 36, 1)["level"] == "Clear"
    assert warning(72, 36, 40)["level"] == "Critical"
    assert warning(72, 36, 190)["level"] == "Clear"


def test_matching():
    x = analyse()[0]
    lon, lat = x["geometry"]["coordinates"][0]
    q = dict(lat=lat, lon=lon, heading=x["heading"], current=95)
    a = client.post(base + "driver/location", json=q).json()
    assert a["here"] == x["id"] and a["id"] > a["here"]
    q["heading"] = (x["heading"] + 180) % 360
    assert client.post(base + "driver/location", json=q).json().get("here") != x["id"]


def test_model():
    assert list(generate(groups=1)) == list(generate(groups=1))
    f = features(analyse()[0])
    f["grade"] = float("nan")
    z = encode([f], meta)
    assert z[0, meta["features"].index("grade")] == meta["medians"][meta["features"].index("grade")]
    assert z.shape[1] == len(meta["features"])
    assert model.inplace_predict(z).sum() == pytest.approx(1)
    assert all(
        abs(sum(x["prediction"]["probabilities"].values()) - 1) < 1e-5
        for x in analyse()
    )


@pytest.mark.parametrize(
    "url",
    [
        "health",
        "roads",
        "segments",
        "segments/P1-001",
        "segments/P1-001/risk",
        "segments/P1-001/prediction",
        "risk-map",
        "risk-statistics",
        "interventions",
        "ml/metrics",
        "ml/model-info",
        "reports/export/csv",
        "reports/export/geojson",
        "reports/export/pdf",
    ],
)
def test_get(url):
    result = client.get(base + url)
    assert result.status_code == 200 and result.content
    if url.endswith("pdf"):
        assert result.content.startswith(b"%PDF")
    if url.endswith("geojson"):
        assert len(result.json()["features"]) == len(analyse())
    if url.endswith("csv"):
        assert b"P1-001" in result.content


def test_rank():
    result = client.get(base + "risk-ranking/top10").json()
    assert len(result) == 10 and result == sorted(result, key=lambda x: -x["score"])


def test_post():
    assert (
        client.post(base + "speed-advisor", json=dict(radius=-1, posted=20)).status_code
        == 422
    )
    assert (
        client.post(base + "ml/predict", json=dict(id="P1-001")).json()
        == analyse()[0]["prediction"]
    )
    assert (
        client.post(
            base + "driver/alert", json=dict(current=60, target=35, distance=10)
        ).json()["level"]
        == "Critical"
    )
    assert client.post(base + "weather/scenario", json={}).status_code == 200
