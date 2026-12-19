from backend.core.engine import assess, PROFILES
import random, math


def attributes(rng):
    return dict(
        grade=rng.randint(-9, 9),
        width=rng.choice([4, 5, 7, 9]),
        posted=rng.choice([50, 60, 80]),
        lanes=rng.choice([1, 2]),
        lit=rng.choice([0, 1]),
        distance=rng.randint(0, 1500),
        exposure=rng.randint(0, 100),
        road_class=rng.choice(["Rural", "State highway"]),
        surface=rng.choice(["Asphalt", "Concrete"]),
    )


def generate(seed=27, groups=400, cuts=(1.35, 2.25, 3.15)):
    rng = random.Random(seed)
    for group in range(groups):
        attrs = attributes(rng)
        for i in range(16):
            r = round(10 ** rng.uniform(1.15, 4), 1)
            x = assess(
                dict(**attrs, radius=r, deflection=round(math.degrees(20 / r), 1)),
                rng.randrange(2),
                rng.randrange(2),
                rng.choice(list(PROFILES)),
            )
            latent = (
                (x["posted"] / 65) ** 2 * min(2, 90 / r)
                + 0.08 * abs(x["grade"])
                + 0.01 * x["exposure"]
                + 0.4 * x["rain"]
                + 0.55 * x["night"] * (1 - x["lit"])
                + 0.35 * (x["width"] < 6)
                + rng.gauss(0, 0.28)
            )
            yield group, x, sum(latent >= c for c in cuts)
