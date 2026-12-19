import httpx, json
from pathlib import Path

features = {}
for bbox in ["73.71,18.34,73.83,18.42", "73.56,18.47,73.68,18.55"]:
    els = (
        httpx.get(
            "https://api.openstreetmap.org/api/0.6/map.json?bbox=" + bbox, timeout=90
        )
        .raise_for_status()
        .json()["elements"]
    )
    nodes = {x["id"]: [x["lon"], x["lat"]] for x in els if x["type"] == "node"}
    for x in els:
        t = x.get("tags", {})
        if x["type"] != "way":
            continue
        pts = [nodes[n] for n in x["nodes"]]
        kind = (
            "road"
            if "highway" in t
            else "water"
            if t.get("natural") == "water" or "waterway" in t
            else "land"
            if "landuse" in t or "natural" in t
            else None
        )
        if not kind:
            continue
        poly = kind != "road" and len(pts) > 3 and pts[0] == pts[-1]
        features[x["id"]] = dict(
            type="Feature",
            properties={"kind": kind},
            geometry=dict(
                type="Polygon" if poly else "LineString",
                coordinates=[pts] if poly else pts,
            ),
        )
Path("frontend/public/context.json").write_text(
    json.dumps(dict(type="FeatureCollection", features=list(features.values())))
)
