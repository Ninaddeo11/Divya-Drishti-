from backend.config import *
from math import sqrt


def speed(radius, posted, grade=0, vehicle="Car", wet=False):
    base = sqrt(127 * radius * (BANK + (WET if wet else DRY)))
    return min(
        posted,
        max(
            FLOOR,
            int(
                base * MARGIN * PROFILES[vehicle] * max(0.6, 1 + min(0, grade) * 0.015)
            ),
        ),
    )


def band(score):
    return "Green" if score < AMBER else "Amber" if score < RED else "Red"


def score(parts, weights=WEIGHTS):
    return round(
        max(
            0,
            min(
                100,
                sum(w * max(0, min(100, parts.get(k, 0))) for k, w in weights.items()),
            ),
        ),
        1,
    )


def assess(x, wet, night, vehicle):
    r, g = x["radius"], x["grade"]
    parts = dict(
        curve=min(100, round(8500 / r)),
        gradient=min(100, abs(g) * 10),
        road=min(
            100,
            max(
                0,
                round((9 - x["width"]) * 15)
                + (15 if x["road_class"] == "Rural" else 0),
            ),
        ),
        exposure=x["exposure"],
        blackspot=max(0, 100 - x["distance"] // 5),
        environment=50 * wet + night * (25 if x["lit"] else 50),
    )
    actions = []
    if r < 200:
        actions.append("Check chevrons and advisory signs")
    if r < 100:
        actions.append("Review geometry and rumble strips")
    if not x["lit"]:
        actions.append("Survey lighting and reflective studs")
    if x["exposure"] >= 65:
        actions.append("Assess raised crossings and pedestrian signs")
    if wet and abs(g) >= 4:
        actions.append("Inspect drainage and skid resistance")
    if x.get("limited_sight"):
        actions.append("Review vegetation clearance and mirrors")
    result = score(parts)
    dry, rain = [speed(r, x["posted"], g, vehicle, w) for w in (False, True)]
    return dict(
        **x,
        components=parts,
        score=result,
        band=band(result),
        actions=actions or ["Verify sight distance"],
        dry=dry,
        wet=rain,
        advice=rain if wet else dry,
        night=night,
        rain=wet,
        vehicle=vehicle,
    )


def warning(current, target, distance, grade=0, buffer=BUFFER):
    v, u = current / 3.6, target / 3.6
    limit = (
        round(
            v * REACTION
            + (v * v - u * u) / (2 * max(0.5, BRAKING + min(0, grade) * 0.0981))
            + buffer
        )
        if v > u
        else 0
    )
    level = (
        "Clear"
        if not limit or distance > limit
        else "Critical"
        if distance < limit * 0.5
        else "Caution"
        if current - target >= 20
        else "Advisory"
    )
    return dict(level=level, lookahead=limit)
