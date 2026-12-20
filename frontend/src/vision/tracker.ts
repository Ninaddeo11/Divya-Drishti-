/**
 * Lightweight multi-object tracker (IoU association + exponential smoothing).
 * - Confirms an object only after it is seen in several scans (fewer false alarms).
 * - Keeps a box alive through short misses (less flicker).
 * - Votes the class over time (steadier labels).
 * - Estimates time-to-contact from how fast the box grows (scale expansion).
 */
export type Det = { name: string; score: number; left: number; top: number; width: number; height: number };
export type Track = Det & {
  id: number; hits: number; misses: number; age: number; confirmed: boolean;
  ttc: number | null; // seconds, approximate, only for growing boxes
  growth: number; // relative height growth per second
  votes: Record<string, number>;
  last: number; prevH: number;
};

const iou = (a: Det, b: Det) => {
  const x1 = Math.max(a.left, b.left), y1 = Math.max(a.top, b.top);
  const x2 = Math.min(a.left + a.width, b.left + b.width), y2 = Math.min(a.top + a.height, b.top + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter / (a.width * a.height + b.width * b.height - inter || 1);
};

/** Class groups that may swap labels for the same object (e.g. car/truck). */
const family = (n: string) => (["car", "truck", "bus"].includes(n) ? "vehicle" : ["motorcycle", "bicycle"].includes(n) ? "two" : n);

export class Tracker {
  tracks: Track[] = [];
  private next = 1;
  constructor(private confirmAfter = 3, private keep = 4, private alpha = 0.55) {}

  update(dets: Det[], now: number): Track[] {
    // Non-maximum suppression across classes in the same family.
    dets = [...dets].sort((a, b) => b.score - a.score).filter((d, i, all) => !all.slice(0, i).some((e) => family(e.name) === family(d.name) && iou(e, d) > 0.6));
    const used = new Set<number>();
    const pairs: [number, number, number][] = [];
    this.tracks.forEach((t, ti) => dets.forEach((d, di) => {
      const o = iou(t, d) + (family(t.name) === family(d.name) ? 0.05 : -0.2);
      if (o > 0.25) pairs.push([o, ti, di]);
    }));
    pairs.sort((a, b) => b[0] - a[0]);
    const matched = new Set<number>();
    for (const [, ti, di] of pairs) {
      if (matched.has(ti) || used.has(di)) continue;
      matched.add(ti); used.add(di);
      const t = this.tracks[ti], d = dets[di], k = this.alpha;
      const dt = Math.max(0.03, (now - t.last) / 1000);
      const h = t.height * (1 - k) + d.height * k;
      // Relative growth rate, smoothed. TTC ≈ 1 / growth for an object approaching at constant speed.
      const g = (h - t.height) / t.height / dt;
      t.growth = t.growth * 0.7 + g * 0.3;
      t.left = t.left * (1 - k) + d.left * k; t.top = t.top * (1 - k) + d.top * k;
      t.width = t.width * (1 - k) + d.width * k; t.height = h;
      t.score = Math.round(t.score * 0.6 + d.score * 0.4);
      t.votes[d.name] = (t.votes[d.name] || 0) + d.score;
      t.name = Object.entries(t.votes).sort((a, b) => b[1] - a[1])[0][0];
      t.hits++; t.misses = 0; t.age++; t.last = now;
      t.confirmed = t.confirmed || t.hits >= this.confirmAfter;
      t.ttc = t.hits >= 4 && t.growth > 0.08 ? Math.min(30, 1 / t.growth) : null;
    }
    this.tracks.forEach((t, ti) => { if (!matched.has(ti)) { t.misses++; t.age++; t.growth *= 0.8; t.ttc = null; } });
    dets.forEach((d, di) => {
      if (used.has(di)) return;
      this.tracks.push({ ...d, id: this.next++, hits: 1, misses: 0, age: 1, confirmed: false, ttc: null, growth: 0, votes: { [d.name]: d.score }, last: now, prevH: d.height });
    });
    this.tracks = this.tracks.filter((t) => t.misses <= (t.confirmed ? this.keep : 1));
    return this.tracks.filter((t) => t.confirmed);
  }
  reset() { this.tracks = []; }
}
