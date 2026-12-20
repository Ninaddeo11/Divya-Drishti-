"""Live-routing helpers, tested offline (no network)."""
import math
import pytest
from fastapi.testclient import TestClient
from backend.main import app
from backend import routing
from backend.routing import assess_route, direction, in_india

client = TestClient(app)


def arc(lon0, lat0, r_m, start_deg, end_deg, n=80):
    """Points on a circle of radius r_m metres around (lon0, lat0), counter-clockwise."""
    k = 111_320
    pts = []
    for i in range(n + 1):
        a = math.radians(start_deg + (end_deg - start_deg) * i / n)
        pts.append([lon0 + r_m * math.cos(a) / (k * math.cos(math.radians(lat0))), lat0 + r_m * math.sin(a) / k])
    return pts


def test_curve_radius_and_direction():
    left = assess_route(dict(coordinates=arc(73.8, 18.5, 80, -90, 60)))
    tight = min(left, key=lambda x: x["radius"])
    assert 60 < tight["radius"] < 100
    assert tight["direction"] == "Left"  # counter-clockwise travel turns left
    right = assess_route(dict(coordinates=arc(73.8, 18.5, 80, 60, -90)))
    assert min(right, key=lambda x: x["radius"])["direction"] == "Right"
    assert tight["wet"] <= tight["dry"] <= tight["posted"]


def test_straight_has_no_direction():
    rows = assess_route(dict(coordinates=[[73.8, 18.5], [73.8, 18.52]]))
    assert all(r["direction"] is None and r["severity"] == "Straight" for r in rows)


def test_india_bounds():
    assert in_india(73.85, 18.52) and not in_india(0, 0)
    r = client.post("/api/v1/route", json={"start": [2.35, 48.85], "end": [73.4, 18.7]})
    assert r.status_code == 422


def test_plan_uses_osrm(monkeypatch):
    geometry = dict(type="LineString", coordinates=arc(73.8, 18.5, 120, -90, 90))
    monkeypatch.setattr(routing, "_osrm", lambda a, b: dict(distance=380, duration=40, geometry=geometry))
    r = client.post("/api/v1/route", json={"start": [73.8, 18.49], "end": [73.8, 18.51], "scenario": "Dry day"})
    assert r.status_code == 200
    d = r.json()
    assert d["summary"]["segments"] == len(d["segments"]) > 0
    assert all(s["advice"] == s["dry"] for s in d["segments"])


def test_direction_none():
    assert direction(None) is None


def test_apex_inside_segment_and_small_kinks_have_no_direction():
    rows = assess_route(dict(coordinates=arc(73.8, 18.5, 80, -90, 60)))
    for r in rows:
        assert r["start"] <= r["apex_at"] <= r["start"] + r["length"] + 0.5
        if r["deflection"] < 5:
            assert r["direction"] is None


def test_route_rows_and_export(monkeypatch):
    from fastapi.testclient import TestClient
    from backend.main import app
    import backend.routing as rt

    line = [[73.80 + i * 0.0005, 18.40 + (i * 0.0005) ** 1.5] for i in range(60)]
    monkeypatch.setattr(rt, "_osrm", lambda a, b: dict(distance=3000, duration=200, geometry=dict(type="LineString", coordinates=line)))
    c = TestClient(app)
    r = c.post("/api/v1/route", json=dict(start=[73.8, 18.4], end=[73.83, 18.41], name="A to B")).json()
    x = r["segments"][0]
    assert x["road"] == "A to B" and x["actions"] and x["prediction"] is None and "curve" in x["components"]
    q = "start=73.8,18.4&end=73.83,18.41&name=A%20to%20B"
    assert c.get("/api/v1/route/export/csv?" + q).text.startswith("id,")
    assert len(c.get("/api/v1/route/export/geojson?" + q).json()["features"]) == len(r["segments"])
    assert c.get("/api/v1/route/export/pdf?" + q).content[:4] == b"%PDF"
    assert c.get("/api/v1/route/export/csv?start=0,0&end=1,1").status_code == 422


def _lonlat(xy):
    # Local metres to lon/lat near 73.8E, 18.5N (good enough for these synthetic shapes).
    return [(73.8 + x / 105_600, 18.5 + y / 110_650) for x, y in xy]


def test_hairpin_needs_a_real_turnback():
    from math import cos, sin, pi
    from backend.core.segmentation import segments

    up = [(0, y) for y in range(0, 301, 10)]
    bend = [(15 - 15 * cos(a * pi / 18), 300 + 15 * sin(a * pi / 18)) for a in range(1, 18)]
    down = [(30, y) for y in range(300, -1, -10)]
    hairpin = [s["severity"] for s in segments(_lonlat(up + bend + down))]
    assert hairpin.count("Hairpin") == 1

    corner = [(0, y) for y in range(0, 301, 10)] + [(x, 300) for x in range(10, 301, 10)]
    rows = list(segments(_lonlat(corner)))
    assert "Hairpin" not in [s["severity"] for s in rows]
    assert min(s["radius"] for s in rows) < 100  # still flagged as a tight turn

    wiggle = [((3 if i % 2 else -3), y) for i, y in enumerate(range(0, 601, 12))]
    assert "Hairpin" not in [s["severity"] for s in segments(_lonlat(wiggle))]
