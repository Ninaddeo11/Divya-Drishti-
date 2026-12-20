from math import dist, atan2, degrees, isfinite
from statistics import median
from shapely.geometry import LineString, mapping
from shapely import transform
from shapely.ops import substring
from pyproj import Transformer


def radius(a, b, c):
    area2 = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
    return (
        min(10000, dist(a, b) * dist(b, c) * dist(c, a) / (2 * area2))
        if area2 > 1e-5
        else 10000
    )


def segments(coords, size=100):
    if (
        size not in (50, 100, 200)
        or len(coords) < 2
        or not all(isfinite(x) for p in coords for x in p)
    ):
        raise ValueError("Invalid road or spacing")
    lon, lat = coords[0]
    epsg = (32600 if lat >= 0 else 32700) + min(60, int((lon + 180) // 6) + 1)
    project = Transformer.from_crs(4326, epsg, always_xy=True).transform
    inverse = Transformer.from_crs(epsg, 4326, always_xy=True).transform
    line = transform(LineString(coords), project, interleaved=False)
    if line.length < 1:
        raise ValueError("Degenerate road")

    def point(s):
        return line.interpolate(max(0, s)).coords[0]

    def sample(s):
        return radius(point(s - 20), point(s), point(s + 20))

    for start in range(0, int(line.length) + 1, size):
        end = min(start + size, line.length)
        if end <= start:
            break
        r, s = min(
            (median(sample(t + i) for i in (-5, 0, 5)), t)
            for t in range(start, int(end) + 1, 5)
        )
        a, b, c = point(s - 20), point(s), point(s + 20)
        angle = lambda a, b: degrees(atan2(b[0] - a[0], b[1] - a[1])) % 360
        severity = next(
            label
            for threshold, label in [
                (50, "Hairpin"),
                (100, "Severe"),
                (200, "Sharp"),
                (501, "Moderate"),
                (9999, "Gentle"),
                (10001, "Straight"),
            ]
            if r < threshold
        )
        yield dict(
            start=start,
            length=round(end - start, 2),
            radius=round(r, 1),
            severity=severity,
            heading=angle(point(start), point(end)),
            deflection=round(abs((angle(a, b) - angle(b, c) + 180) % 360 - 180), 1),
            apex_at=round(s, 1),
            event=[inverse(*p) for p in (a, b, c)] if r < 10000 else None,
            geometry=mapping(transform(substring(line, start, end), inverse, interleaved=False)),
        )
