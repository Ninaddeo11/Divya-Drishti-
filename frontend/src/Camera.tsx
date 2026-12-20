import React, { useEffect, useMemo, useRef, useState } from "react";
import { Camera as Lens, Film, Square, Volume2, Maximize2, Minimize2, Satellite, CornerUpLeft, CornerUpRight, ArrowUp } from "lucide-react";
import type { ObjectDetector } from "@mediapipe/tasks-vision";
import "./camera.css";
import { labels } from "./labels";
import { Tracker, Track, Det } from "./vision/tracker";
import { lanes, resetLanes, Lanes } from "./vision/lanes";
import { advise, speak, Hazard, Advice, bendName } from "./assist";
import { line } from "./geo";
import { loadRoute, curvesOf, useGps, useYaw, askMotion, turning } from "./sensors";
import { Sos } from "./Sos";

const base = "/assets/vision";
const roadUsers = ["person", "bicycle", "car", "motorcycle", "bus", "truck", "dog", "cow", "horse", "sheep", "cat", "elephant", "bear", "zebra", "giraffe", "train"];
const vulnerable = new Set(["person", "bicycle", "dog", "cow", "horse", "sheep", "cat", "elephant", "bear", "zebra", "giraffe"]);
const vehicles = new Set(["car", "bus", "truck", "motorcycle"]);
const roadDisplay = new Set([...roadUsers, "traffic light", "stop sign", "fire hydrant", "parking meter", "bird"]);
type Box = Track & { inside: boolean };
type Source = "camera" | "sample" | File | null;
type Engine = "yolo11s" | "yolo11n" | "road" | "detail";
type ModelChoice = "auto" | Engine;
const ENGINE_NAME: Record<Engine, string> = { yolo11s: "YOLO11s", yolo11n: "YOLO11n", detail: "EfficientDet Lite2", road: "EfficientDet Lite0" };
// Auto mode steps down to a lighter model when the device cannot keep up.
const FALLBACK: Partial<Record<Engine, Engine>> = { yolo11s: "yolo11n", yolo11n: "road", detail: "road" };

const centreZone = (b: Det) => {
  const cx = b.left + b.width / 2;
  return roadUsers.includes(b.name) && cx >= 0.29 && cx <= 0.71 && b.top + b.height >= 0.5 && b.height >= 0.095;
};

const Arrow = ({ dir }: { dir?: string | null }) =>
  dir === "Left" ? <CornerUpLeft size={38} aria-hidden="true" /> : dir === "Right" ? <CornerUpRight size={38} aria-hidden="true" /> : <ArrowUp size={38} aria-hidden="true" />;

export function Camera() {
  const video = useRef<HTMLVideoElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<Source>(null);
  const [status, setStatus] = useState("Choose a video source");
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [lane, setLane] = useState<Lanes | null>(null);
  const [warning, setWarning] = useState("");
  const [hazard, setHazard] = useState<Hazard>(null);
  const [rate, setRate] = useState(0);
  const [voice, setVoice] = useState(false);
  const speakOn = useRef(false);
  const [error, setError] = useState("");
  const [model, setModel] = useState<ModelChoice>("auto");
  const [autoPick, setAutoPick] = useState<Engine>("yolo11s");
  const active = model === "auto" ? autoPick : model;
  const [delegate, setDelegate] = useState("");
  const [threshold, setThreshold] = useState(30);
  const [roadOnly, setRoadOnly] = useState(false);
  const [drive, setDrive] = useState(() => new URLSearchParams(location.search).has("drive"));
  const [gpsOn, setGpsOn] = useState(false);
  const [manual, setManual] = useState(50);
  const [ar, setAr] = useState(16 / 9);

  const visible = boxes.filter((b) => (!roadOnly || roadDisplay.has(b.name)) && b.score >= threshold);

  // Route + GPS for map-based curve guidance (route planned on the Driver page).
  const planned = useMemo(loadRoute, [drive]);
  const route = useMemo(() => (planned ? line(planned.geometry.coordinates) : null), [planned]);
  const curves = useMemo(() => curvesOf(planned), [planned]);
  const gps = useGps(gpsOn, route);
  const { yaw } = useYaw(gpsOn);
  const speed = gps.fix ? gps.fix.speed : manual;
  const cruise = planned?.segments?.[0]?.posted || 80;
  const onRoute = gps.match && gps.match.off < 60;
  const raw: Advice = advise(speed, cruise, onRoute ? gps.match!.d : -1e9, onRoute ? curves : [], hazard);
  // On a real drive the assist only ever asks to slow down; it never prompts to speed up.
  const advice: Advice = raw.action === "Resume" ? { ...raw, action: "Maintain", target: Math.min(raw.target, Math.max(speed, 0) || raw.target) } : raw;
  const turn = gpsOn ? turning(yaw, speed) : null;

  useEffect(() => {
    const player = video.current!;
    setBoxes([]); setWarning(""); setHazard(null); setRate(0); setLane(null);
    if (!source) { setStatus("Camera off"); return; }
    const tracker = new Tracker();
    resetLanes();
    let closed = false, stream: MediaStream | undefined, url = "";
    let detector: { run: (now: number) => Promise<Det[]>; close: () => void } | undefined;
    let timer = 0, lastFrame = -1, lastAt = 0, count = 0, started = 0, lastSpeech = -Infinity, frames = 0, loadedAt = 0;
    const clear = () => { setBoxes([]); setWarning(""); setHazard(null); setRate(0); tracker.reset(); count = 0; started = performance.now(); };
    function stop() {
      if (closed) return;
      closed = true;
      window.clearTimeout(timer);
      player.onerror = null; player.onpause = null; player.onended = null; player.onloadedmetadata = null;
      stream?.getTracks().forEach((t) => t.stop());
      player.pause(); player.srcObject = null; player.removeAttribute("src"); player.load();
      if (url) URL.revokeObjectURL(url);
      detector?.close();
    }
    function fail(message: string) { if (closed) return; stop(); setError(message); setSource(null); }
    async function scan() {
      if (closed || !detector) return;
      const now = performance.now();
      if (document.hidden || player.paused || player.readyState < 2 || player.currentTime === lastFrame) {
        if (lastAt && now - lastAt > 800) { clear(); setStatus("Waiting for video"); lastAt = 0; }
        timer = window.setTimeout(scan, 100);
        return;
      }
      lastFrame = player.currentTime; lastAt = now;
      try {
        const found = (await detector.run(now)).filter((d) => labels.includes(d.name));
        if (closed) return;
        const tracks: Box[] = tracker.update(found, now).map((t) => ({ ...t, inside: t.score >= 36 && centreZone(t) }));
        // Lead object in the centre zone (confirmed over several scans by the tracker).
        const central = tracks.filter((b) => b.inside).sort((a, b) => b.height - a.height);
        const lead = central[0];
        const alert = lead?.name || "";
        let hz: Hazard = null;
        if (lead && lead.ttc != null && lead.ttc < 4) hz = { kind: "object", ttc: lead.ttc, label: lead.name };
        else if (lead && vulnerable.has(lead.name) && lead.height > 0.16) hz = { kind: "incident", label: lead.name + " on the road" };
        else if (tracks.filter((t) => vehicles.has(t.name) && t.top + t.height > 0.45).length >= 6) hz = { kind: "traffic", label: "Heavy traffic ahead" };
        setWarning(alert); setHazard(hz); setBoxes(tracks); setStatus("Analysing");
        if (++frames % 2 === 0) setLane(lanes(player, tracks.filter((t) => roadUsers.includes(t.name))));
        if (speakOn.current && now - lastSpeech > 8000 && (hz || alert)) {
          lastSpeech = now;
          speak(hz?.kind === "object" ? "Brake. " + hz.label + " closing" : hz ? hz.label : alert + " in centre view");
        }
        count++;
        if (now - started >= 1000) {
          const r = Math.round((count * 10000) / (now - started)) / 10;
          setRate(r);
          started = now; count = 0;
          // Auto mode: fall back to the fast model on slow devices.
          if (model === "auto" && FALLBACK[active] && now - loadedAt > 4000 && r < 6) setAutoPick(FALLBACK[active]!);
        }
        timer = window.setTimeout(scan, Math.max(10, 66 - (performance.now() - now)));
      } catch {
        fail("Frame analysis failed. Stop and retry with another video or browser.");
      }
    }
    async function begin() {
      try {
        if (source === "camera") {
          if (!navigator.mediaDevices?.getUserMedia) return fail("Camera access needs localhost or HTTPS and a compatible browser.");
          setStatus("Waiting for camera permission");
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, audio: false });
          if (closed) { stream.getTracks().forEach((t) => t.stop()); return; }
          stream.getVideoTracks()[0].onended = () => fail("Camera disconnected.");
          player.srcObject = stream;
        }
        setStatus("Loading local detector");
        if (active.startsWith("yolo")) {
          const { createYolo } = await import("./vision/yolo");
          const y = await createYolo(active as "yolo11n" | "yolo11s", base);
          if (closed) { y.close(); return; }
          detector = { run: () => y.detect(player), close: y.close };
          setDelegate(y.backend);
        } else {
          const { FilesetResolver, ObjectDetector } = await import("@mediapipe/tasks-vision");
          const files = await FilesetResolver.forVisionTasks(base);
          if (closed) return;
          const make = (d: "GPU" | "CPU") =>
            ObjectDetector.createFromOptions(files, { baseOptions: { modelAssetPath: base + "/" + active + ".tflite", delegate: d }, runningMode: "VIDEO", scoreThreshold: 0.25, maxResults: 30 });
          let od: ObjectDetector;
          try { od = await make("GPU"); setDelegate("GPU"); }
          catch { od = await make("CPU"); setDelegate("CPU"); }
          if (closed) { od.close(); return; }
          detector = {
            run: async (now) => {
              const w = player.videoWidth, h = player.videoHeight;
              return od.detectForVideo(player, now).detections.flatMap((obj) => {
                const b = obj.boundingBox, c = obj.categories[0];
                return b && c ? [{ name: c.categoryName, score: Math.round(c.score * 100), left: b.originX / w, top: b.originY / h, width: b.width / w, height: b.height / h }] : [];
              });
            },
            close: () => od.close(),
          };
        }
        loadedAt = performance.now();
        player.onerror = () => fail("Video could not be decoded. Try an H.264 MP4.");
        player.onpause = () => { clear(); setStatus("Paused"); };
        player.onloadedmetadata = () => player.videoWidth && setAr(player.videoWidth / player.videoHeight);
        if (source !== "camera") player.src = source === "sample" ? base + "/drive.mp4" : (url = URL.createObjectURL(source as File));
        player.loop = source === "sample";
        player.onended = () => { clear(); setStatus("Replay ended"); };
        await player.play();
        if (player.videoWidth) setAr(player.videoWidth / player.videoHeight);
        if (closed) return;
        started = performance.now();
        scan();
      } catch (e) {
        fail(e instanceof DOMException ? e.message : "Could not start the local detector. Check the model files and reload.");
      }
    }
    begin();
    return stop;
  }, [source, active]);

  // Drive mode: full screen + keep the screen awake.
  useEffect(() => {
    if (!drive) return;
    let lock: any;
    (navigator as any).wakeLock?.request("screen").then((l: any) => (lock = l)).catch(() => {});
    shell.current?.requestFullscreen?.().catch(() => {});
    const exit = () => { if (!document.fullscreenElement) setDrive(false); };
    document.addEventListener("fullscreenchange", exit);
    return () => { lock?.release?.(); document.removeEventListener("fullscreenchange", exit); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, [drive]);

  function choose(s: Source) { setError(""); setSource(s); }
  const name = source === "camera" ? "Live camera" : source === "sample" ? "Dashcam replay" : source?.name || "No input";
  const pts = (p: [number, number][]) => p.map(([x, y]) => x.toFixed(4) + "," + y.toFixed(4)).join(" ");
  const nextCurve = advice.curve;

  return (
    <section className="camera">
      <div className="heading">
        <h2>Road camera</h2>
        <small>On-device analysis · No uploads or recording</small>
      </div>
      <div className="toolbar">
        <button className="gold" onClick={() => choose("camera")} disabled={source === "camera"}><Lens size={18} />Start camera</button>
        <button onClick={() => choose("sample")} disabled={source === "sample"}><Film size={17} />Play dashcam demo</button>
        <label className="filepick">
          Open video
          <input aria-label="Open road video" type="file" accept="video/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) choose(f); e.target.value = ""; }} />
        </label>
        <button disabled={!source} onClick={() => choose(null)}><Square size={15} />Stop</button>
        <button aria-pressed={voice} onClick={() => { speakOn.current = !voice; setVoice(!voice); }}><Volume2 size={17} />Voice {voice ? "on" : "off"}</button>
        <button aria-pressed={gpsOn} onClick={async () => { if (!gpsOn) await askMotion(); setGpsOn(!gpsOn); }}><Satellite size={17} />GPS {gpsOn ? "on" : "off"}</button>
        <button onClick={() => setDrive(true)}><Maximize2 size={17} />Drive mode</button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="toolbar">
        <select aria-label="Detection model" value={model} onChange={(e) => { setModel(e.target.value as ModelChoice); setAutoPick("yolo11s"); }}>
          <option value="auto">Auto · most accurate this device can run</option>
          <option value="yolo11s">YOLO11s · Most accurate</option>
          <option value="yolo11n">YOLO11n · Accurate, fast</option>
          <option value="detail">EfficientDet Lite2</option>
          <option value="road">EfficientDet Lite0 · Lightest</option>
        </select>
        <select aria-label="Object categories" value={roadOnly ? "road" : "all"} onChange={(e) => setRoadOnly(e.target.value === "road")}>
          <option value="all">All {labels.length} categories</option>
          <option value="road">Road objects only</option>
        </select>
        <label className="confidence">
          Display ≥ {threshold}%
          <input type="range" min="20" max="85" step="5" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
        </label>
        <small>Objects show after 3 consistent scans (tracking). Road alerts use a separate 36% minimum.</small>
      </div>
      <div className={"camLayout" + (drive ? " drive" : "")} ref={shell}>
        <div className="stage-wrap">
          <div className="preview" style={{ ["--ar" as any]: ar }}>
            <video ref={video} muted playsInline controls={!drive && !!source && source !== "camera"} />
            {!source && (
              <div className="empty">
                <Lens size={48} />
                <h2>Connect a forward-facing camera</h2>
                <p>Or play a recorded drive to see live detections.</p>
              </div>
            )}
            {source && <div className="zone" />}
            {source && lane && lane.confidence > 0.5 && (
              <svg className="lanes" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
                {lane.left.length > 0 && lane.right.length > 0 && <polygon points={pts([...lane.left, ...[...lane.right].reverse()])} className="lane-fill" />}
                <polyline points={pts(lane.left)} className="lane-line" />
                <polyline points={pts(lane.right)} className="lane-line" />
              </svg>
            )}
            {visible.map((b) => (
              <div className={"detect " + (b.inside ? "central" : "") + (b.ttc != null && b.ttc < 4 && b.inside ? " closing" : "")} key={b.id}
                style={{ left: b.left * 100 + "%", top: b.top * 100 + "%", width: b.width * 100 + "%", height: b.height * 100 + "%" }}>
                <span style={b.top < 0.09 ? { bottom: "auto", top: 0 } : undefined}>
                  {b.name} {b.score}%{b.ttc != null && b.inside ? " · " + b.ttc.toFixed(1) + " s" : ""}
                </span>
              </div>
            ))}
            {drive && (
              <div className={"drive-hud lvl-" + advice.level}>
                <div className="dh-speed"><strong>{speed}</strong><span>km/h{gps.fix ? "" : " · manual"}</span></div>
                <div className="dh-main" role="status" aria-live="polite">
                  <b>{advice.action}</b>
                  <span>{advice.reason}</span>
                  <em>Advisory {Math.round(advice.target)} km/h</em>
                </div>
                {(nextCurve || turn) && (
                  <div className="dh-curve">
                    <Arrow dir={nextCurve?.direction || turn?.direction} />
                    <span>
                      {nextCurve ? (nextCurve.direction || "") + " " + bendName(nextCurve.severity).toLowerCase() + " in " + Math.round(nextCurve.distance) + " m · R " + Math.round(nextCurve.radius) + " m" : ""}
                      {turn ? (nextCurve ? " · " : "") + "Turning " + turn.direction.toLowerCase() + " now · R≈" + turn.radius + " m" : ""}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
          {drive && (
            <div className="drive-bar">
              <Sos crashDetect />
              {!gps.fix && (
                <label className="dh-manual">Speed {manual}<input type="range" min="0" max="120" step="5" value={manual} onChange={(e) => setManual(+e.target.value)} aria-label="Manual speed for demo" /></label>
              )}
              <button onClick={() => setDrive(false)}><Minimize2 size={18} />Exit</button>
            </div>
          )}
        </div>
        <aside className="panel">
          <label>{name}</label>
          <p>{status} {rate > 0 && " · " + rate + " scans/s"} {delegate && source ? " · " + ENGINE_NAME[active] + " on " + delegate : ""}</p>
          <div role="status" className={hazard || warning ? "warn" : "neutral"}>
            {hazard?.kind === "object" ? "Brake · " + hazard.label + " closing in " + hazard.ttc!.toFixed(1) + " s"
              : hazard ? "Slow down · " + hazard.label
              : warning ? "Attention · " + warning + " in centre view"
              : source ? "No active alert" : "Analysis off"}
          </div>
          {source && (
            <div className="assist-card">
              <div><span>Speed assist</span><b>{advice.action}</b></div>
              <div><span>Advisory</span><b>{Math.round(advice.target)} km/h</b></div>
              <div><span>Lane markings</span><b>{lane && lane.confidence > 0.5 ? "Tracked · " + Math.round(lane.confidence * 100) + "%" : "Not visible"}</b></div>
              <div><span>Next curve (map)</span><b>{nextCurve ? (nextCurve.direction || "") + " in " + Math.round(nextCurve.distance) + " m" : planned ? (gpsOn ? (onRoute ? "None close" : "Off route / no fix") : "Turn GPS on") : "Plan a route in Driver"}</b></div>
            </div>
          )}
          <hr />
          <label>Visible objects · {visible.length}</label>
          {!visible.length && status === "Analysing" && <p>{boxes.length ? "Detections hidden by display filters." : "No supported object recognised in this frame."}</p>}
          {visible.slice(0, 12).map((b) => (
            <div className="objectRow" key={b.id}>
              <span>{b.name} {b.inside ? " · centre" : ""}{b.ttc != null && b.inside ? " · TTC " + b.ttc.toFixed(1) + " s" : ""}</span>
              <b>{b.score}%</b>
            </div>
          ))}
          <p>
            Amber boxes are road users in the centre zone; a glowing red box is one closing fast. Time to contact (TTC) is estimated from how quickly the box grows, an approximation without distance sensors. Curve direction and sharpness come from the planned route's map geometry with GPS, never from the camera alone.
          </p>
          <details>
            <summary>Supported objects ({labels.length})</summary>
            <p>{labels.join(", ")}</p>
          </details>
        </aside>
      </div>
      <p className="notice">
        Experimental only. Test while parked or with recorded footage. Objects and lane markings can be missed. Speed assist is advisory: it never controls the vehicle. Never rely on it for driving.
      </p>
      <small>
        {ENGINE_NAME[active]} · {active.startsWith("yolo") ? "Ultralytics (AGPL-3.0) · ONNX Runtime Web" : "MediaPipe"} {delegate && "· " + delegate}
        {source === "sample" && " · Recorded highway footage © Udacity, Inc. (MIT) · Looped replay"}
      </small>
    </section>
  );
}
