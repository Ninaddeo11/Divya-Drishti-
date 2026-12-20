import os, json, sqlite3
from contextlib import closing
from pathlib import Path

url = os.getenv("DATABASE_URL")


def connect():
    if url:
        import psycopg

        return psycopg.connect(url)
    return sqlite3.connect(os.getenv("SQLITE_PATH", "roads.db"))


def seed():
    from backend.service import build, predict, geo
    from backend.core.engine import assess

    rows = build()
    results = predict([assess(x, True, True, "Car") for x in rows])
    with closing(connect()) as db:
        if url:
            db.execute("CREATE EXTENSION IF NOT EXISTS postgis")
        for table in [
            "road_segments",
            "environmental_conditions",
            "ml_predictions",
            "risk_components",
            "interventions",
        ]:
            extra = (
                ", geom geometry(LineString,4326)"
                if url and table == "road_segments"
                else ""
            )
            db.execute(
                f"CREATE TABLE IF NOT EXISTS {table} (id TEXT PRIMARY KEY, payload TEXT, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP{extra})"
            )
            db.execute(f"DELETE FROM {table}")
            for x, r in zip(rows, results):
                payload = dict(
                    road_segments=x,
                    environmental_conditions={
                        "scenario": "Wet night",
                        "simulated": True,
                    },
                    ml_predictions=r["prediction"],
                    risk_components=r["components"],
                    interventions=r["actions"],
                )[table]
                values = [x["id"], json.dumps(payload)]
                sql = f"INSERT INTO {table}(id,payload) VALUES (?,?)"
                if extra:
                    sql = f"INSERT INTO {table}(id,payload,geom) VALUES (?,?,ST_GeomFromGeoJSON(?))"
                    values.append(json.dumps(x["geometry"]))
                db.execute(sql.replace("?", "%s") if url else sql, values)
        db.commit()
    Path("data/sample_segments.geojson").write_text(json.dumps(geo(rows)))


def load():
    if os.getenv("DIVYA_BUNDLED") == "1":
        path = Path(__file__).resolve().parents[1] / "data/sample_segments.geojson"
        features = json.loads(path.read_text(encoding="utf-8"))["features"]
        return [dict(f["properties"], geometry=f["geometry"]) for f in features]
    with closing(connect()) as db:
        return [
            json.loads(x[0])
            for x in db.execute("SELECT payload FROM road_segments ORDER BY id")
        ]


if __name__ == "__main__":
    seed()
