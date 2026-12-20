"""Live routing on real Indian roads: OpenStreetMap search (Nominatim) and OSRM routes,
split into 100 m segments and judged on geometry alone. Nothing here is simulated:
only the posted limit is an assumption that the caller supplies."""

from functools import lru_cache
from math import isfinite
import httpx
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from typing import Literal
from backend.core.segmentation import segments
from backend.core.engine import speed, band, warning

router = APIRouter(prefix="/route", tags=["routing"])
HEADERS = {"User-Agent": "DivyaDrishti-prototype/1.0 (road-safety research demo)"}
# Mainland India plus islands, generous bounds.
INDIA = (67.0, 6.0, 98.5, 37.6)
MAX_KM = 400

Vehicle = Literal["Car", "Bus", "Heavy", "Two-wheeler"]
Scenario = Literal["Dry day", "Wet day", "Dry night", "Wet night"]


def in_india(lon, lat):
    return INDIA[0] <= lon <= INDIA[2] and INDIA[1] <= lat <= INDIA[3]


@lru_cache(256)
def _search(q: str):
    r = httpx.get(
        "https://nominatim.openstreetmap.org/search",
        params=dict(q=q, format="jsonv2", countrycodes="in", limit=6, addressdetails=0),
        headers=HEADERS,
        timeout=8,
    ).raise_for_status()
    return [
        dict(name=x["display_name"], lon=float(x["lon"]), lat=float(x["lat"]), kind=x.get("type", ""))
        for x in r.json()
    ]


@router.get("/search")
def search(q: str = Query(min_length=2, max_length=120)):
    try:
        return _search(q.strip())
    except Exception:
        raise HTTPException(503, "Place search unavailable")


@lru_cache(64)
def _osrm(a: tuple, b: tuple):
    url = f"https://router.project-osrm.org/route/v1/driving/{a[0]},{a[1]};{b[0]},{b[1]}"
    r = httpx.get(
        url,
        params=dict(overview="full", geometries="geojson", steps="false"),
        headers=HEADERS,
        timeout=20,
    ).raise_for_status().json()
    if r.get("code") != "Ok" or not r.get("routes"):
        raise ValueError(r.get("message") or "No route")
    return r["routes"][0]


def direction(event):
    """Left or right from the three event points (lon/lat; sign is preserved locally)."""
    if not event:
        return None
    (ax, ay), (bx, by), (cx, cy) = event
    cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx)
    return "Left" if cross > 0 else "Right"


class Plan(BaseModel):
    start: tuple[float, float]  # lon, lat
    end: tuple[float, float]
    scenario: Scenario = "Wet night"
    vehicle: Vehicle = "Car"
    posted: int = Field(default=80, ge=20, le=120)
    name: str = Field(default="Planned route", max_length=200)

    @field_validator("start", "end")
    @classmethod
    def check(cls, p):
        if not all(isfinite(v) for v in p) or not in_india(*p):
            raise ValueError("Point must be inside India")
        return p


def review(r):
    """Engineering review from curve radius alone (other road attributes are unknown)."""
    if r < 100:
        return ["Review geometry, chevrons and rumble strips", "Check sight distance and run-off space"]
    if r < 200:
        return ["Check chevrons and advisory speed signs", "Verify sight distance"]
    if r < 500:
        return ["Verify curve warning sign and sight distance"]
    return ["Routine inspection"]


def assess_route(geometry, scenario="Wet night", vehicle="Car", posted=80, name="Planned route"):
    wet = scenario.startswith("Wet")
    out = []
    for i, s in enumerate(segments(geometry["coordinates"])):
        r = s["radius"]
        dry, rain = speed(r, posted, 0, vehicle, False), speed(r, posted, 0, vehicle, True)
        curve = min(100, round(8500 / r))
        out.append(
            dict(
                id=f"R-{i + 1:04}",
                start=s["start"],
                length=s["length"],
                radius=r,
                severity=s["severity"],
                deflection=s["deflection"],
                heading=round(s["heading"], 1),
                # Below ~5° of heading change a "curve" is a kink in the map line, not a turn.
                direction=direction(s["event"]) if r < 10000 and s["deflection"] >= 5 else None,
                apex_at=s["apex_at"],
                apex=s["event"][1] if s["event"] else None,
                dry=dry,
                wet=rain,
                advice=rain if wet else dry,
                posted=posted,
                score=curve,
                band=band(curve),
                components=dict(curve=curve),
                actions=review(r),
                road=name,
                road_class="Unknown",
                grade=0,
                prediction=None,
                geometry=s["geometry"],
            )
        )
    return out


def _route(q: Plan):
    try:
        route = _osrm(tuple(round(v, 6) for v in q.start), tuple(round(v, 6) for v in q.end))
    except httpx.HTTPError:
        raise HTTPException(503, "Routing service unavailable")
    except ValueError as e:
        raise HTTPException(404, str(e))
    if route["distance"] > MAX_KM * 1000:
        raise HTTPException(422, f"Route is longer than {MAX_KM} km. Pick a shorter trip.")
    return route, assess_route(route["geometry"], q.scenario, q.vehicle, q.posted, q.name)


@router.post("")
def plan(q: Plan):
    route, rows = _route(q)
    curves = [x for x in rows if x["radius"] < 500]
    return dict(
        distance=round(route["distance"]),
        duration=round(route["duration"]),
        geometry=route["geometry"],
        segments=rows,
        summary=dict(
            segments=len(rows),
            curves=len(curves),
            hairpins=sum(x["severity"] == "Hairpin" for x in rows),
            red=sum(x["band"] == "Red" for x in rows),
            tightest=min((x["radius"] for x in rows), default=None),
        ),
        source="OpenStreetMap via OSRM · geometry only · posted limit assumed",
        scenario=q.scenario,
        vehicle=q.vehicle,
    )


@router.get("/export/{kind}")
def export(
    kind: Literal["csv", "geojson", "pdf"],
    start: str,
    end: str,
    scenario: Scenario = "Wet night",
    vehicle: Vehicle = "Car",
    posted: int = Query(80, ge=20, le=120),
    band: Literal["", "Red", "Amber", "Green"] = "",
    name: str = Query("Planned route", max_length=200),
):
    """Reports for a planned route: same rows as the planner, recomputed from cached OSRM geometry."""
    from backend.reports import as_csv, as_geojson, as_pdf

    try:
        q = Plan(start=tuple(map(float, start.split(","))), end=tuple(map(float, end.split(","))),
                 scenario=scenario, vehicle=vehicle, posted=posted, name=name)
    except Exception:
        raise HTTPException(422, "start and end must be lon,lat inside India")
    rows = [x for x in _route(q)[1] if not band or x["band"] == band]
    if kind == "geojson":
        return as_geojson(rows)
    if kind == "csv":
        return as_csv(rows)
    return as_pdf(rows, "Divya Drishti   /   " + name[:60] + "   /   geometry only")


class Ahead(BaseModel):
    current: float = Field(ge=0, le=250)
    target: float = Field(ge=0, le=150)
    distance: float = Field(ge=0)


@router.post("/assist")
def assist(q: Ahead):
    """Same braking model as the driver alert, exposed for route guidance."""
    return warning(q.current, q.target, q.distance)
