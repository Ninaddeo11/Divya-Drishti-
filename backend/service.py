import json, random, xgboost as xgb
from pathlib import Path
from functools import lru_cache
from backend.core.segmentation import segments
from backend.core.engine import assess
from ml.training.generate_synthetic_data import attributes
from ml.training.feature_engineering import features, CLASSES, encode


ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


meta = read("ml/outputs/model_metadata.json")
model = xgb.Booster(params={"nthread": 2})
model.load_model(ROOT / "ml/models/model.json")


def predict(rows):
    z = xgb.DMatrix(encode(list(map(features, rows)), meta), nthread=2)
    probs = model.predict(z)
    shap = model.predict(z, pred_contribs=True)
    for row, p, s in zip(rows, probs, shap):
        i = p.argmax()
        factors = sorted(
            zip(meta["features"], s[i, :-1].tolist()), key=lambda x: -abs(x[1])
        )
        row["prediction"] = dict(
            label=CLASSES[i],
            probabilities=dict(zip(CLASSES, p.tolist())),
            contributors=[list(f) for f in factors[:3]],
            version=meta["version"],
            source=meta["source"],
        )
    return rows


def build():
    roads = []
    rng = random.Random(27)
    for j, f in enumerate(read("data/sample_roads.geojson")["features"]):
        parts = list(segments(f["geometry"]["coordinates"]))
        ids = [f"P{j + 1}-{i + 1:03}" for i in range(len(parts))]
        for i, s in enumerate(parts):
            if i % 5 == 0:
                attrs = attributes(rng)
            roads.append(
                dict(
                    **s,
                    **attrs,
                    id=ids[i],
                    road=f["properties"]["name"],
                    previous=ids[i - 1] if i else None,
                    next=ids[i + 1] if i + 1 < len(ids) else None,
                    district="Pune",
                    source="OSRM geometry / synthetic attributes",
                )
            )
    return roads


def geo(rows):
    return dict(
        type="FeatureCollection",
        features=[
            dict(
                type="Feature",
                geometry=x["geometry"],
                properties={k: v for k, v in x.items() if k != "geometry"},
            )
            for x in rows
        ],
    )


@lru_cache(16)
def analyse(scenario="Wet night", vehicle="Car"):
    from backend.database import load

    return predict(
        [
            assess(x, scenario.startswith("Wet"), scenario.endswith("night"), vehicle)
            for x in load()
        ]
    )
