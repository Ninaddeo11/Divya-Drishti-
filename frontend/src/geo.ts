/** Small geodesy helpers for following a route polyline on the client. */
const R = 6371008.8, rad = Math.PI / 180;

export function metres(a: number[], b: number[]) {
  const x = (b[0] - a[0]) * rad * Math.cos(((a[1] + b[1]) / 2) * rad), y = (b[1] - a[1]) * rad;
  return Math.hypot(x, y) * R;
}

export type Line = { pts: number[][]; cum: number[]; length: number };

export function line(coords: number[][]): Line {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + metres(coords[i - 1], coords[i]));
  return { pts: coords, cum, length: cum[cum.length - 1] || 0 };
}

/** Point and heading at a distance along the line. */
export function along(l: Line, d: number): { at: number[]; heading: number } {
  d = Math.max(0, Math.min(l.length, d));
  let lo = 0, hi = l.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (l.cum[m] <= d) lo = m; else hi = m; }
  const a = l.pts[lo], b = l.pts[hi] || a, seg = l.cum[hi] - l.cum[lo] || 1, t = (d - l.cum[lo]) / seg;
  return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], heading: bearing(a, b) };
}

export function bearing(a: number[], b: number[]) {
  const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad);
  const x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad) - Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

/** Project a GPS fix on the line: distance along it and how far off the route it is. */
export function project(l: Line, p: number[], hint = -1): { d: number; off: number } {
  let best = { d: 0, off: Infinity };
  const kx = Math.cos(p[1] * rad) * rad * R, ky = rad * R;
  // Search near the previous match first when we have one (cheap on long routes).
  let from = 0, to = l.pts.length - 1;
  if (hint >= 0) {
    let i = 0;
    while (i < l.cum.length - 1 && l.cum[i + 1] < hint) i++;
    from = Math.max(0, i - 60); to = Math.min(l.pts.length - 1, i + 400);
  }
  for (let i = from; i < to; i++) {
    const a = l.pts[i], b = l.pts[i + 1];
    const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * ky, bx = (b[0] - p[0]) * kx, by = (b[1] - p[1]) * ky;
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    const off = Math.hypot(ax + dx * t, ay + dy * t);
    if (off < best.off) best = { d: l.cum[i] + (l.cum[i + 1] - l.cum[i]) * t, off };
  }
  if (hint >= 0 && best.off > 80) return project(l, p, -1);
  return best;
}
