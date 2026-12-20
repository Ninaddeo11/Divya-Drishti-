/**
 * Lane-marking overlay from a dashcam frame (no turn instructions: those come from the map).
 *
 * 1. Markings: narrow bright ridges (top-hat across each row) or yellow paint, in the road
 *    area between the horizon and the bonnet. Wide runs (barrier edges, shadows) and pixels
 *    inside detected vehicles are ignored.
 * 2. Each line is tracked upwards from its strongest column, predicting the next window from
 *    a fit through all points so far, which bridges the gaps between dashes.
 * 3. The vanishing point of the two near-field lines sets how far up to look.
 * 4. Confidence needs both lines and a lane that keeps a plausible, steady width.
 *
 * Tested on the bundled replay and synthetic frames. A single camera cannot measure how sharp
 * a bend is reliably, so the result is used for the overlay and lane position only.
 */
export type Lanes = {
  left: [number, number][]; right: [number, number][]; // normalised polylines for drawing
  offset: number; // −1 (car near left line) … +1 (near right line)
  confidence: number; // 0 … 1
};
type Box = { left: number; top: number; width: number; height: number };

const W = 400, H = 225, BONNET = 0.88;
let ctx: any = null;
let vp: [number, number] | null = null;
let smooth = { offset: 0, conf: 0 };

function surface() {
  if (ctx) return ctx;
  const c: any = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(W, H) : Object.assign(document.createElement("canvas"), { width: W, height: H });
  ctx = c.getContext("2d", { willReadFrequently: true });
  return ctx;
}

function polyfit(xs: number[], ys: number[], deg: number) {
  const n = deg + 1, A = Array.from({ length: n }, () => new Array(n).fill(0)), B = new Array(n).fill(0);
  for (let k = 0; k < xs.length; k++) {
    const p = Array.from({ length: n }, (_, i) => xs[k] ** i);
    for (let i = 0; i < n; i++) { B[i] += p[i] * ys[k]; for (let j = 0; j < n; j++) A[i][j] += p[i] * p[j]; }
  }
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]]; [B[i], B[m]] = [B[m], B[i]];
    if (Math.abs(A[i][i]) < 1e-12) return null;
    for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; B[r] -= f * B[i]; }
  }
  return B.map((b, i) => b / A[i][i]); // coefficients, lowest power first
}
const ev = (k: number[], x: number) => k.reduce((s, c, i) => s + c * x ** i, 0);

function marks(rgba: Uint8ClampedArray, top: number, boxes: Box[]) {
  const m = new Uint8Array(W * H), gray = new Float32Array(W);
  const y0 = Math.round(top * H), y1 = Math.round(BONNET * H);
  for (let y = y0; y < y1; y++) {
    const t = Math.max(0, (y / H - top) / (BONNET - top)), w = 1 + Math.round(t * 9), o = y * W;
    for (let x = 0; x < W; x++) { const i = (o + x) * 4; gray[x] = rgba[i] * 0.3 + rgba[i + 1] * 0.59 + rgba[i + 2] * 0.11; }
    const sorted = Array.from(gray).sort((a, b) => a - b), med = sorted[W >> 1];
    for (let x = w + 2; x < W - w - 2; x++) {
      const v = gray[x], th = Math.min(v - gray[x - w - 1], v - gray[x + w + 1]);
      const i = (o + x) * 4, r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      const yellow = (r + g) / 2 - b > 45 && r > 110;
      if ((th > 16 && v > med + 22) || (yellow && th > 6)) m[o + x] = 1;
    }
    if (t > 0.3) {
      // Remove runs wider than a marking can be (barrier tops, shadow edges).
      for (let x = 0; x < W; ) {
        if (!m[o + x]) { x++; continue; }
        let e = x;
        while (e < W && m[o + e]) e++;
        if (e - x > 2 * w + 3) m.fill(0, o + x, o + e);
        x = e;
      }
    }
  }
  // Nothing inside detected vehicles or people.
  for (const b of boxes) {
    const xa = Math.max(0, Math.floor(b.left * W)), xb = Math.min(W, Math.ceil((b.left + b.width) * W));
    for (let y = Math.max(y0, Math.floor(b.top * H)); y < Math.min(y1, Math.ceil((b.top + b.height) * H)); y++) m.fill(0, y * W + xa, y * W + xb);
  }
  return m;
}

function starts(m: Uint8Array, top: number): [number | null, number | null] {
  const y0 = Math.round(top * H), y1 = Math.round(BONNET * H), from = Math.round(y0 + (y1 - y0) * 0.4);
  const hist = new Float32Array(W);
  for (let y = from; y < y1; y++) for (let x = 0; x < W; x++) hist[x] += m[y * W + x];
  const sm = new Float32Array(W);
  for (let x = 3; x < W - 3; x++) { let s = 0; for (let k = -3; k <= 3; k++) s += hist[x + k]; sm[x] = s / 7; }
  const peak = (a: number, b: number) => { let best = a; for (let x = a; x < b; x++) if (sm[x] > sm[best]) best = x; return sm[best] > 1.5 ? best : null; };
  return [peak(Math.round(W * 0.04), W >> 1), peak(W >> 1, Math.round(W * 0.96))];
}

function track(m: Uint8Array, x0: number | null, top: number) {
  const px: number[] = [], py: number[] = [];
  if (x0 == null) return { px, py };
  const y0 = top * H, y1 = BONNET * H, n = 14, h = (y1 - y0) / n;
  let xc = x0, miss = 0;
  for (let k = 0; k < n && miss < 7; k++) {
    const yb = y1 - k * h, yt = yb - h, ym = (yb + yt) / 2, t = 1 - k / n;
    if (px.length >= 12) {
      let lo = Infinity, hi = -Infinity;
      for (const y of py) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
      const f = polyfit(py, px, hi - lo > (y1 - y0) * 0.35 ? 2 : 1);
      if (f) xc = ev(f, ym);
    }
    const mg = Math.max(5, Math.round(W * (0.025 + 0.035 * t))) * (1 + 0.15 * miss);
    let cnt = 0, sum = 0;
    for (let y = Math.floor(yt); y < Math.floor(yb); y++)
      for (let x = Math.max(0, Math.floor(xc - mg)); x < Math.min(W, Math.ceil(xc + mg)); x++)
        if (m[y * W + x]) { px.push(x); py.push(y); cnt++; sum += x; }
    if (cnt >= 2) { if (px.length < 12) xc = sum / cnt; miss = 0; } else miss++;
  }
  return { px, py };
}

function nearLine(t: { px: number[]; py: number[] }, ymin: number) {
  const xs: number[] = [], ys: number[] = [];
  t.py.forEach((y, i) => { if (y >= ymin) { ys.push(y); xs.push(t.px[i]); } });
  if (xs.length < 6) return null;
  return polyfit(ys, xs, 1); // x = c + s·y
}

export function lanes(video: HTMLVideoElement, boxes: Box[] = []): Lanes | null {
  const c = surface();
  if (!c || !video.videoWidth) return null;
  c.drawImage(video, 0, 0, W, H);
  const rgba: Uint8ClampedArray = c.getImageData(0, 0, W, H).data;

  // Pass 1: near field, to update the vanishing point.
  let m = marks(rgba, 0.62, boxes);
  let [a, b] = starts(m, 0.62);
  const nl = nearLine(track(m, a, 0.62), H * 0.66), nr = nearLine(track(m, b, 0.62), H * 0.66);
  if (nl && nr && Math.abs(nl[1] - nr[1]) > 1e-3) {
    const y = (nr[0] - nl[0]) / (nl[1] - nr[1]), x = nl[0] + nl[1] * y;
    if (y > H * 0.25 && y < H * 0.75 && x > -W * 0.2 && x < W * 1.2) vp = vp ? [vp[0] * 0.8 + x * 0.2, vp[1] * 0.8 + y * 0.2] : [x, y];
  }
  const vy = vp ? vp[1] : H * 0.55;
  const top = Math.min(0.62, vy / H + 0.035);

  // Pass 2: up to just below the horizon.
  m = marks(rgba, top, boxes);
  [a, b] = starts(m, top);
  const L = track(m, a, top), R = track(m, b, top);
  const fit = (t: { px: number[]; py: number[] }) => {
    if (t.px.length < 10) return null;
    let lo = Infinity, hi = -Infinity;
    for (const y of t.py) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (hi - lo < H * 0.06) return null;
    return { k: polyfit(t.py, t.px, hi - lo > H * 0.12 ? 2 : 1), lo, hi };
  };
  const fl = fit(L), fr = fit(R);
  const yb = BONNET * H - 1;
  let conf = 0, offset = 0;
  if (fl?.k && fr?.k) {
    const wb = ev(fr.k, yb) - ev(fl.k, yb);
    // Under perspective the lane width shrinks linearly towards the vanishing point.
    const ym = (Math.max(fl.lo, fr.lo) + yb) / 2, wm = ev(fr.k, ym) - ev(fl.k, ym);
    const expected = wb * (ym - vy) / (yb - vy);
    const steady = wb > W * 0.25 && wb < W * 0.95 && Math.abs(wm - expected) < expected * 0.35;
    conf = steady ? Math.min(1, (L.px.length + R.px.length) / 260) * 0.95 : 0.2;
    offset = Math.max(-1, Math.min(1, ((W / 2 - (ev(fl.k, yb) + ev(fr.k, yb)) / 2) / wb) * -2));
  } else if (fl?.k || fr?.k) conf = 0.25;
  smooth = { offset: smooth.offset * 0.7 + offset * 0.3, conf: smooth.conf * 0.7 + conf * 0.3 };
  const draw = (f: typeof fl) => {
    if (!f?.k) return [] as [number, number][];
    const out: [number, number][] = [];
    for (let i = 0; i <= 12; i++) { const y = f.lo + ((yb - f.lo) * i) / 12; out.push([ev(f.k, y) / W, y / H]); }
    return out;
  };
  return { left: draw(fl), right: draw(fr), offset: smooth.offset, confidence: smooth.conf };
}

export function resetLanes() { vp = null; smooth = { offset: 0, conf: 0 }; }
