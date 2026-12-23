from math import dist, atan2, degrees, isfinite
from statistics import median
import numpy as np
from shapely.geometry import LineString, mapping
from shapely import transform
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

    # Every whole metre along the line, computed once: bends are sampled hundreds of
    # thousands of times on long routes, and one batch is far faster than many lookups.
    xy = np.asarray(line.coords)[:, :2]
    cum = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(xy, axis=0).T))])

    def at(d):
        return np.column_stack([np.interp(d, cum, xy[:, 0]), np.interp(d, cum, xy[:, 1])])

    marks = at(np.append(np.arange(0, line.length), line.length))
    last = len(marks) - 1

    def piece(a, b):
        """The line between two distances (same result as shapely's substring)."""
        inner = xy[(cum > a) & (cum < b)]
        return LineString(np.vstack([at([a]), inner, at([b])]))

    def point(s):
        return tuple(marks[min(last, max(0, round(s)))])

    def sample(s):
        return radius(point(s - 20), point(s), point(s + 20))

    def heading(a, b):
        return degrees(atan2(b[0] - a[0], b[1] - a[1])) % 360

    def turn(s):
        """Total heading change across a bend: 30 m chords before and after it, at
        several offsets so a wide hairpin is covered. Long chords ignore map-point noise."""
        return max(
            abs((heading(point(s - w - 30), point(s - w)) - heading(point(s + w), point(s + w + 30)) + 180) % 360 - 180)
            for w in (30, 60, 90)
        )

    last_hairpin = -1e9

    for start in range(0, int(line.length) + 1, size):
        end = min(start + size, line.length)
        if end <= start:
            break
        r, s = min(
            (median(sample(t + i) for i in (-5, 0, 5)), t)
            for t in range(start, int(end) + 1, 5)
        )
        a, b, c = point(s - 20), point(s), point(s + 20)
        angle = heading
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
        # A tight radius alone is not a hairpin: map-point kinks, S-bends and junction
        # turns read tight too. A hairpin turns back on itself (>= 120 degrees), and one
        # hairpin spanning two segments is counted once.
        if severity == "Hairpin":
            if turn(s) >= 120 and s - last_hairpin > 150:
                last_hairpin = s
            else:
                severity = "Severe"
        yield dict(
            start=start,
            length=round(end - start, 2),
            radius=round(r, 1),
            severity=severity,
            heading=angle(point(start), point(end)),
            deflection=round(abs((angle(a, b) - angle(b, c) + 180) % 360 - 180), 1),
            apex_at=round(s, 1),
            event=[inverse(*p) for p in (a, b, c)] if r < 10000 else None,
            geometry=mapping(transform(piece(start, end), inverse, interleaved=False)),
        )
