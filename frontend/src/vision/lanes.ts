/**
 * Lane-marking and road-curve estimate from a single dashcam frame, on a small grayscale copy.
 * For each row of the lower road area it finds bright, narrow markings left and right of the
 * centre, fits a curve (x = a·y² + b·y + c) through the lane centre and reads the bend from it.
 * Works on painted, reasonably visible markings; reports low confidence otherwise.
 */
export type Lanes = {
  left: [number, number][]; right: [number, number][]; // normalised points for drawing
  centre: [number, number][];
  curve: number; // −1 (left) … +1 (right)
  offset: number; // vehicle offset from lane centre, −1 … +1
  direction: "Left" | "Right" | "Straight";
  confidence: number; // 0 … 1
};

const W = 192, H = 108;
let canvas: OffscreenCanvas | HTMLCanvasElement | null = null;
let ctx: any = null;

function surface() {
  if (ctx) return ctx;
  canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(W, H) : Object.assign(document.createElement("canvas"), { width: W, height: H });
  ctx = (canvas as any).getContext("2d", { willReadFrequently: true });
  return ctx;
}

function fit(pts: [number, number][], deg: 1 | 2) {
  // Least squares x = Σ k_i y^i, tiny normal-equation solve.
  const n = deg + 1, A = Array.from({ length: n }, () => new Array(n).fill(0)), B = new Array(n).fill(0);
  for (const [x, y] of pts) {
    const p = Array.from({ length: n }, (_, i) => y ** i);
    for (let i = 0; i < n; i++) { B[i] += p[i] * x; for (let j = 0; j < n; j++) A[i][j] += p[i] * p[j]; }
  }
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]]; [B[i], B[m]] = [B[m], B[i]];
    if (Math.abs(A[i][i]) < 1e-9) return null;
    for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; B[r] -= f * B[i]; }
  }
  return B.map((b, i) => b / A[i][i]);
}

/** Robust fit: drop the worst residuals once. */
function robust(pts: [number, number][], deg: 1 | 2) {
  let k = fit(pts, deg);
  if (!k || pts.length < 8) return k;
  const res = pts.map(([x, y]) => Math.abs(x - k!.reduce((s, c, i) => s + c * y ** i, 0)));
  const cut = [...res].sort((a, b) => a - b)[Math.floor(res.length * 0.75)];
  const kept = pts.filter((_, i) => res[i] <= cut * 1.5 + 0.5);
  return kept.length >= 6 ? fit(kept, deg) || k : k;
}

let smooth = { curve: 0, offset: 0, conf: 0 };

export function lanes(video: HTMLVideoElement): Lanes | null {
  const c = surface();
  if (!c || !video.videoWidth) return null;
  c.drawImage(video, 0, 0, W, H);
  const img = c.getImageData(0, 0, W, H).data;
  const g = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) g[i] = img[i * 4] * 0.3 + img[i * 4 + 1] * 0.59 + img[i * 4 + 2] * 0.11;

  const top = Math.round(H * 0.58), bottom = Math.round(H * 0.95);
  const left: [number, number][] = [], right: [number, number][] = [];
  // Road brightness reference: median of the centre strip near the bottom.
  const ref: number[] = [];
  for (let y = bottom - 6; y < bottom; y++) for (let x = W * 0.4; x < W * 0.6; x++) ref.push(g[y * W + Math.round(x)]);
  ref.sort((a, b) => a - b);
  const road = ref[ref.length >> 1] || 90;

  for (let y = top; y < bottom; y++) {
    const row = y * W, t = (y - top) / (bottom - top);
    const maxW = 2 + Math.round(t * 9); // marking width grows towards the camera
    const scan = (from: number, to: number, step: number) => {
      for (let x = from; x !== to; x += step) {
        const v = g[row + x];
        if (v < road + 38 || v < 120) continue;
        // Bright ridge: darker on both sides within the expected marking width.
        const a = g[row + Math.max(0, x - maxW - 1)], b = g[row + Math.min(W - 1, x + maxW + 1)];
        if (v - a > 25 && v - b > 25) return x;
      }
      return -1;
    };
    const mid = Math.round(W / 2);
    const l = scan(mid - 4, 2, -1), r = scan(mid + 4, W - 3, 1);
    if (l > 0) left.push([l / W, y / H]);
    if (r > 0) right.push([r / W, y / H]);
  }

  const lift = (k: number[] | null) => (k && k.length === 2 ? [k[0], k[1], 0] : k);
  const kl = left.length >= 8 ? lift(robust(left, left.length >= 18 ? 2 : 1)) : null, kr = right.length >= 8 ? lift(robust(right, right.length >= 18 ? 2 : 1)) : null;
  const ys = Array.from({ length: 12 }, (_, i) => (top + ((bottom - top) * i) / 11) / H);
  const at = (k: number[] | null, y: number) => (k ? k[0] + k[1] * y + k[2] * y * y : NaN);
  const laneW = 0.42; // typical lane width as a share of the frame at the bottom
  const centre: [number, number][] = ys.map((y) => {
    const a = at(kl, y), b = at(kr, y);
    const x = kl && kr ? (a + b) / 2 : kl ? a + laneW / 2 : kr ? b - laneW / 2 : NaN;
    return [x, y] as [number, number];
  }).filter(([x]) => isFinite(x));

  let curve = 0, offset = 0, conf = 0;
  if (centre.length >= 6) {
    const kc = fit(centre, 2);
    if (kc) {
      const yb = ys[ys.length - 1], yt = ys[0];
      // Lateral drift of the lane centre from the bottom to the top of the road area,
      // beyond the straight-line perspective, gives the bend direction.
      const drift = at(kc, yt) - at(kc, yb);
      curve = Math.max(-1, Math.min(1, drift / 0.18));
      offset = Math.max(-1, Math.min(1, (0.5 - at(kc, yb)) / 0.25));
      conf = Math.min(1, (left.length + right.length) / ((bottom - top) * 1.2)) * (kl && kr ? 1 : 0.6);
    }
  }
  smooth = { curve: smooth.curve * 0.75 + curve * 0.25, offset: smooth.offset * 0.7 + offset * 0.3, conf: smooth.conf * 0.7 + conf * 0.3 };
  // A bend is only reported with both markings found and a clear, sustained drift.
  const both = !!(kl && kr);
  const dir = !both || smooth.conf < 0.4 ? "Straight" : smooth.curve < -0.35 ? "Left" : smooth.curve > 0.35 ? "Right" : "Straight";
  const curveLine = (k: number[] | null) => (k ? ys.map((y) => [at(k, y), y] as [number, number]) : []);
  return { left: curveLine(kl), right: curveLine(kr), centre, curve: smooth.curve, offset: smooth.offset, direction: dir, confidence: smooth.conf };
}

export function resetLanes() { smooth = { curve: 0, offset: 0, conf: 0 }; }
