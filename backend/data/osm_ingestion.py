import json, httpx, sys
from pathlib import Path


def route(start, end):
    url = f"https://router.project-osrm.org/route/v1/driving/{start};{end}?overview=full&geometries=geojson"
    return httpx.get(url, timeout=30).raise_for_status().json()["routes"][0]["geometry"]


def overpass(lat, lon):
    query = f"[out:json];(way[highway](around:1000,{lat},{lon});nwr[amenity=school](around:1000,{lat},{lon});node[highway=crossing](around:1000,{lat},{lon});nwr[place](around:1000,{lat},{lon}););out geom;"
    return (
        httpx.get(
            "https://overpass-api.de/api/interpreter",
            params={"data": query},
            timeout=40,
        )
        .raise_for_status()
        .json()["elements"]
    )


if __name__ == "__main__":
    start, end, name = sys.argv[1:]
    path = Path("data/sample_roads.geojson")
    obj = (
        json.loads(path.read_text())
        if path.exists()
        else dict(type="FeatureCollection", features=[])
    )
    feature = dict(
        type="Feature",
        properties=dict(name=name, start=start, end=end, source="OSRM / OpenStreetMap"),
        geometry=route(start, end),
    )
    obj["features"] = [
        x for x in obj["features"] if x["properties"]["name"] != name
    ] + [feature]
    path.write_text(json.dumps(obj))
