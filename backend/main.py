import io, csv, json, httpx, logging, os
from pathlib import Path
from typing import Literal
from fastapi import FastAPI, APIRouter, Depends, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from reportlab.pdfgen.canvas import Canvas
from backend.service import analyse, geo, meta, read
from backend.core.engine import warning, speed, SCENARIOS
from backend.routing import router as routing
from shapely.geometry import LineString, Point
from shapely import transform
from pyproj import Transformer

app = FastAPI(title="Divya Drishti")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
api = APIRouter(prefix="/api/v1")
Vehicle = Literal["Car", "Bus", "Heavy", "Two-wheeler"]
Scenario = Literal["Dry day", "Wet day", "Dry night", "Wet night"]


def rows(
    scenario: Scenario = "Wet night",
    vehicle: Vehicle = "Car",
    road: str = "",
    band: Literal["", "Red", "Amber", "Green"] = "",
    category: str = "",
):
    return [
        x
        for x in analyse(scenario, vehicle)
        if (not road or x["road"] == road)
        and (not band or x["band"] == band)
        and (not category or x["road_class"] == category)
    ]


def find(data, id):
    for x in data:
        if x["id"] == id:
            return x
    raise HTTPException(404, "Unknown segment")


@api.get("/health")
def health():
    return dict(status="ok", segments=len(analyse()))


@api.get("/roads")
def roads():
    return list(dict.fromkeys(x["road"] for x in analyse()))


@api.get("/segments")
def segments(data=Depends(rows)):
    return data


@api.get("/segments/{segment_id}")
def segment(segment_id: str, data=Depends(rows)):
    return find(data, segment_id)


@api.get("/segments/{segment_id}/risk")
def risk(x=Depends(segment)):
    return {k: x[k] for k in ["score", "components", "band"]}


@api.get("/segments/{segment_id}/prediction")
def prediction(x=Depends(segment)):
    return x["prediction"]


@api.get("/risk-ranking/top10")
def ranking(data=Depends(rows)):
    return sorted(data, key=lambda x: -x["score"])[:10]


@api.get("/risk-statistics")
def stats(data=Depends(rows)):
    return dict(
        total=len(data),
        average=sum(x["score"] for x in data) / max(len(data), 1),
        critical=sum(x["prediction"]["label"] == "Critical" for x in data),
        **{b: sum(x["band"] == b for x in data) for b in ["Green", "Amber", "Red"]},
    )


@api.get("/interventions")
def actions(data=Depends(rows)):
    return {x["id"]: x["actions"] for x in data}


@api.get("/ml/model-info")
def info():
    return meta


@api.get("/ml/metrics")
def metrics():
    return read("ml/outputs/training_metrics.json")


class Choice(BaseModel):
    scenario: Scenario = "Wet night"
    vehicle: Vehicle = "Car"


class Selection(Choice):
    id: str


@api.post("/ml/predict")
def predict(q: Selection):
    return find(analyse(q.scenario, q.vehicle), q.id)["prediction"]


class Speed(BaseModel):
    radius: float = Field(gt=0, le=100000)
    posted: int = Field(gt=0, le=150)
    grade: float = Field(default=0, ge=-30, le=30)
    vehicle: Vehicle = "Car"


@api.post("/speed-advisor")
def advisor(q: Speed):
    return {k: speed(**q.model_dump(), wet=k == "wet") for k in ["dry", "wet"]}


class Alert(BaseModel):
    current: float = Field(ge=0, le=250)
    target: float = Field(ge=0, le=150)
    distance: float = Field(ge=0)
    grade: float = Field(default=0, ge=-30, le=30)
    buffer: float = Field(default=20, ge=0, le=200)


@api.post("/driver/alert")
def alert(q: Alert):
    return warning(**q.model_dump())


class Location(Choice):
    lon: float = Field(ge=-180, le=180)
    lat: float = Field(ge=-85, le=85)
    heading: float = Field(ge=0, le=360)
    current: float = Field(ge=0, le=250)


@api.post("/driver/location")
def match(q: Location):
    project = Transformer.from_crs(
        4326, f"+proj=aeqd +lat_0={q.lat} +lon_0={q.lon} +datum=WGS84", always_xy=True
    ).transform
    origin = Point(0, 0)
    choices = []
    data = analyse(q.scenario, q.vehicle)
    for i, x in enumerate(data):
        if abs((x["heading"] - q.heading + 180) % 360 - 180) > 80:
            continue
        line = transform(LineString(x["geometry"]["coordinates"]), project, interleaved=False)
        choices.append((line.distance(origin), i, line.project(origin)))
    if not choices or min(choices)[0] > 45:
        raise HTTPException(404, "Outside mapped travel direction")
    _, i, offset = min(choices)
    here = data[i]
    for x in data[i + 1 :]:
        d = x["start"] - here["start"] - offset
        if d > 600 or x["road"] != here["road"]:
            break
        if x["radius"] < 500 and x["advice"] < q.current:
            return dict(
                here=here["id"],
                id=x["id"],
                distance=round(d),
                **warning(q.current, x["advice"], d, here["grade"]),
            )
    return dict(here=here["id"], id=None, level="Clear")


@api.post("/weather/scenario")
def scenario(q: Choice):
    return dict(scenario=q.scenario, source="Manual simulation")


@api.get("/weather/current")
def weather(road: str = ""):
    data = rows(road=road)
    if not data:
        raise HTTPException(404)
    lon, lat = data[0]["geometry"]["coordinates"][0]
    try:
        r = (
            httpx.get(
                "https://api.open-meteo.com/v1/forecast",
                params=dict(
                    latitude=lat,
                    longitude=lon,
                    current="temperature_2m,rain,precipitation_probability,visibility,weather_code,is_day",
                ),
                timeout=5,
            )
            .raise_for_status()
            .json()["current"]
        )
        return dict(
            source="Open-Meteo live",
            scenario=SCENARIOS[int(r["rain"] > 0) + 2 * int(not r["is_day"])],
            values=r,
        )
    except Exception:
        logging.warning("Weather unavailable")
        return read("data/sample_weather.json")


@api.get("/risk-map")
@api.get("/reports/export/geojson")
def risk_map(data=Depends(rows)):
    return geo(data)


@api.get("/reports/export/csv")
def export(data=Depends(rows)):
    s = io.StringIO()
    if data:
        w = csv.DictWriter(s, fieldnames=list(data[0]))
        w.writeheader()
        for x in data:
            w.writerow(
                {
                    k: json.dumps(v)
                    if isinstance(v, (dict, list))
                    else (
                        "'" + v
                        if isinstance(v, str) and v.startswith(("=", "+", "-", "@"))
                        else v
                    )
                    for k, v in x.items()
                }
            )
    return Response(s.getvalue(), media_type="text/csv")


@api.get("/reports/export/pdf")
def pdf(data=Depends(rows)):
    s = io.BytesIO()
    c = Canvas(s)
    for i, x in enumerate(data):
        if i % 22 == 0:
            if i:
                c.showPage()
            c.setFont("Helvetica-Bold", 15)
            c.drawString(32, 800, "Divya Drishti   /   Synthetic scenarios   /   DD-1")
            c.setFont("Helvetica", 10)
            c.drawString(
                32,
                775,
                "Segment    Corridor    Radius (m)    Dry / Wet (km/h)    Score    Band    ML proxy    |    Preliminary review",
            )
        y = 747 - i % 22 * 32
        c.drawString(
            32,
            y,
            f"{x['id']}    {x['road']}    {x['radius']}    {x['dry']} / {x['wet']}    {x['score']}    {x['band']}    {x['prediction']['label']}",
        )
        c.drawString(50, y - 12, x["actions"][0])
    c.save()
    return Response(s.getvalue(), media_type="application/pdf")


api.include_router(routing)
app.include_router(api)
if os.getenv("DIVYA_BUNDLED") != "1" and Path("frontend/dist/assets").exists():

    @app.get("/context.json")
    def context():
        return FileResponse("frontend/dist/context.json")

    app.mount("/assets", StaticFiles(directory="frontend/dist/assets"))

    @app.get("/{path:path}", include_in_schema=False)
    def index(path: str):
        if path.startswith("api/"):
            raise HTTPException(404)
        dist = Path("frontend/dist").resolve()
        file = (dist / path).resolve()
        # Public files (manifest, service worker, icons) are served as-is; routes get the app.
        if path and file.is_file() and dist in file.parents:
            return FileResponse(file, headers={"Cache-Control": "no-cache"} if path == "sw.js" else None)
        return FileResponse("frontend/dist/index.html")
