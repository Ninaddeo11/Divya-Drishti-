/**
 * YOLO11 object detection in the browser with ONNX Runtime Web.
 * WebGPU (GPU) when available, otherwise WebAssembly (CPU). Frames never leave the device.
 * Model: Ultralytics YOLO11 pretrained on COCO (AGPL-3.0), exported to ONNX, 640×640 input,
 * output [1, 84, 8400] = 4 box values (cx, cy, w, h) + 80 class scores per anchor.
 */
import * as ort from "onnxruntime-web/webgpu";
import wasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import mjs from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import type { Det } from "./tracker";

ort.env.wasm.wasmPaths = { wasm, mjs } as any;
// Prefer the discrete GPU on laptops (Chrome otherwise picks the power-saving one).
(ort.env.webgpu as any).powerPreference = "high-performance";
ort.env.wasm.numThreads = (self as any).crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;

const SIZE = 640;
export type Yolo = { detect: (v: HTMLVideoElement) => Promise<Det[]>; close: () => void; backend: "WebGPU" | "CPU" };

function iou(a: Det, b: Det) {
  const x1 = Math.max(a.left, b.left), y1 = Math.max(a.top, b.top);
  const x2 = Math.min(a.left + a.width, b.left + b.width), y2 = Math.min(a.top + a.height, b.top + b.height);
  const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return i / (a.width * a.height + b.width * b.height - i || 1);
}

// ONNX Runtime allows one WebGPU session to be created at a time: queue them.
let queue: Promise<unknown> = Promise.resolve();
export function createYolo(name: "yolo11n" | "yolo11s", base: string, minScore = 0.25): Promise<Yolo> {
  const next = queue.then(() => build(name, base, minScore));
  queue = next.catch(() => {});
  return next;
}

async function build(name: "yolo11n" | "yolo11s", base: string, minScore = 0.25): Promise<Yolo> {
  const url = base + "/" + name + ".onnx";
  let session: ort.InferenceSession, backend: Yolo["backend"];
  const hasGpu = !!(navigator as any).gpu && !!(await (navigator as any).gpu.requestAdapter({ powerPreference: "high-performance" }).catch(() => null));
  try {
    if (!hasGpu) throw new Error("no WebGPU");
    session = await ort.InferenceSession.create(url, { executionProviders: ["webgpu"], graphOptimizationLevel: "all" });
    backend = "WebGPU";
  } catch (e) {
    console.warn("YOLO on WebGPU unavailable, using CPU:", e);
    session = await ort.InferenceSession.create(url, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
    backend = "CPU";
  }
  const canvas: any = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(SIZE, SIZE) : Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const input = new Float32Array(3 * SIZE * SIZE);
  const inName = session.inputNames[0], outName = session.outputNames[0];

  async function detect(video: HTMLVideoElement): Promise<Det[]> {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return [];
    // Letterbox: keep the aspect ratio, pad with grey like the training pipeline.
    const r = Math.min(SIZE / vw, SIZE / vh), nw = Math.round(vw * r), nh = Math.round(vh * r);
    const px = (SIZE - nw) / 2, py = (SIZE - nh) / 2;
    ctx.fillStyle = "rgb(114,114,114)";
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(video, px, py, nw, nh);
    const d = ctx.getImageData(0, 0, SIZE, SIZE).data, plane = SIZE * SIZE;
    for (let i = 0, j = 0; i < plane; i++, j += 4) {
      input[i] = d[j] / 255; input[i + plane] = d[j + 1] / 255; input[i + 2 * plane] = d[j + 2] / 255;
    }
    const out = await session.run({ [inName]: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
    const t = out[outName], o = t.data as Float32Array, n = t.dims[2], classes = t.dims[1] - 4;
    const raw: (Det & { c: number })[] = [];
    for (let i = 0; i < n; i++) {
      let best = 0, c = -1;
      for (let k = 0; k < classes; k++) { const s = o[(4 + k) * n + i]; if (s > best) { best = s; c = k; } }
      if (best < minScore) continue;
      const cx = o[i], cy = o[n + i], w = o[2 * n + i], h = o[3 * n + i];
      const left = (cx - w / 2 - px) / r / vw, top = (cy - h / 2 - py) / r / vh;
      raw.push({ name: COCO[c] || String(c), score: Math.round(best * 100), left, top, width: w / r / vw, height: h / r / vh, c });
    }
    // Class-aware non-maximum suppression.
    raw.sort((a, b) => b.score - a.score);
    const keep: (Det & { c: number })[] = [];
    const taken = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length && keep.length < 50; i++) {
      if (taken[i]) continue;
      keep.push(raw[i]);
      for (let j = i + 1; j < raw.length; j++) if (!taken[j] && raw[j].c === raw[i].c && iou(raw[i], raw[j]) > 0.45) taken[j] = 1;
    }
    return keep.map(({ c, ...b }) => ({ ...b, left: Math.max(0, b.left), top: Math.max(0, b.top) }));
  }
  return { detect, close: () => { session.release().catch(() => {}); }, backend };
}

const COCO = ["person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "traffic light", "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove", "skateboard", "surfboard", "tennis racket", "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple", "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch", "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse", "remote", "keyboard", "cell phone", "microwave", "oven", "toaster", "sink", "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "hair drier", "toothbrush"];
