import React, { useEffect, useRef, useState } from "react";
import { Camera as Lens, Film, Square, Volume2 } from "lucide-react";
import type { ObjectDetector } from "@mediapipe/tasks-vision";
import "./camera.css";
import { labels } from "./labels";

const base = "/assets/vision";
const roadUsers = [
  "person",
  "bicycle",
  "car",
  "motorcycle",
  "bus",
  "truck",
  "dog",
  "cow",
  "horse",
  "sheep",
  "cat",
  "elephant",
  "bear",
  "zebra",
  "giraffe",
  "train",
];
const roadDisplay = new Set([
  ...roadUsers,
  "traffic light",
  "stop sign",
  "fire hydrant",
  "parking meter",
  "bird",
]);
type Box = {
  name: string;
  score: number;
  left: number;
  top: number;
  width: number;
  height: number;
  inside: boolean;
};
type Source = "camera" | "sample" | File | null;

export function Camera() {
  const video = useRef<HTMLVideoElement>(null);
  const [source, setSource] = useState<Source>(null);
  const [status, setStatus] = useState("Choose a video source");
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [warning, setWarning] = useState("");
  const [rate, setRate] = useState(0);
  const [voice, setVoice] = useState(false);
  const speak = useRef(false);
  const [error, setError] = useState("");
  const [model, setModel] = useState("road");
  const [threshold, setThreshold] = useState(30);
  const [roadOnly, setRoadOnly] = useState(false);
  const visible = boxes.filter(
    (b) => (!roadOnly || roadDisplay.has(b.name)) && b.score >= threshold,
  );
  useEffect(() => {
    const player = video.current!;
    setBoxes([]);
    setWarning("");
    setRate(0);
    if (!source) {
      setStatus("Camera off");
      return;
    }
    let closed = false,
      stream: MediaStream | undefined,
      url = "",
      detector: ObjectDetector | undefined;
    let timer = 0,
      lastFrame = -1,
      lastAt = 0,
      count = 0,
      started = 0,
      lastSpeech = -Infinity;
    let previous = "",
      streak = 0;
    const clear = () => {
      setBoxes([]);
      setWarning("");
      setRate(0);
      previous = "";
      streak = 0;
      count = 0;
      started = performance.now();
    };
    function stop() {
      if (closed) return;
      closed = true;
      window.clearTimeout(timer);
      player.onerror = null;
      player.onpause = null;
      player.onended = null;
      stream?.getTracks().forEach((t) => t.stop());
      player.pause();
      player.srcObject = null;
      player.removeAttribute("src");
      player.load();
      if (url) URL.revokeObjectURL(url);
      detector?.close();
    }
    function fail(message: string) {
      if (closed) return;
      stop();
      setError(message);
      setSource(null);
    }
    function scan() {
      if (closed || !detector) return;
      const now = performance.now();
      if (
        document.hidden ||
        player.paused ||
        player.readyState < 2 ||
        player.currentTime === lastFrame
      ) {
        if (lastAt && now - lastAt > 800) {
          clear();
          setStatus("Waiting for video");
          lastAt = 0;
        }
        timer = window.setTimeout(scan, 120);
        return;
      }
      lastFrame = player.currentTime;
      lastAt = now;
      try {
        const { videoWidth: w, videoHeight: h } = player;
        const results = detector.detectForVideo(player, now);
        const found: Box[] = [];
        for (const obj of results.detections) {
          const b = obj.boundingBox,
            c = obj.categories[0];
          if (!b || !c || !labels.includes(c.categoryName)) continue;
          const left = b.originX / w,
            top = b.originY / h,
            width = b.width / w,
            height = b.height / h;
          const cx = left + width / 2;
          const inside =
            roadUsers.includes(c.categoryName) &&
            c.score >= 0.36 &&
            cx >= 0.29 &&
            cx <= 0.71 &&
            top + height >= 0.5 &&
            height >= 0.095;
          found.push({
            name: c.categoryName,
            score: Math.round(c.score * 100),
            left,
            top,
            width,
            height,
            inside,
          });
        }
        const main =
          found.filter((b) => b.inside).sort((a, b) => b.height - a.height)[0]
            ?.name || "";
        streak = main && previous === main ? streak + 1 : 1;
        previous = main;
        const alert = streak >= 2 ? main : "";
        setWarning(alert);
        setBoxes(found);
        setStatus("Analysing");
        if (
          alert &&
          speak.current &&
          now - lastSpeech > 10000 &&
          window.speechSynthesis
        ) {
          lastSpeech = now;
          const u = new SpeechSynthesisUtterance(alert + " in centre view");
          u.lang = "en-IN";
          speechSynthesis.speak(u);
        }
        count++;
        if (now - started >= 1000) {
          setRate(Math.round((count * 10000) / (now - started)) / 10);
          started = now;
          count = 0;
        }
        timer = window.setTimeout(
          scan,
          Math.max(15, 110 - (performance.now() - now)),
        );
      } catch {
        fail(
          "Frame analysis failed. Stop and retry with another video or browser.",
        );
      }
    }
    async function begin() {
      try {
        if (source === "camera") {
          if (!navigator.mediaDevices?.getUserMedia)
            return fail(
              "Camera access needs localhost or HTTPS and a compatible browser.",
            );
          setStatus("Waiting for camera permission");
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: "environment" },
              width: { ideal: 960 },
              height: { ideal: 540 },
            },
            audio: false,
          });
          if (closed) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          stream.getVideoTracks()[0].onended = () =>
            fail("Camera disconnected.");
          player.srcObject = stream;
        }
        setStatus("Loading local detector");
        const { FilesetResolver, ObjectDetector } =
          await import("@mediapipe/tasks-vision");
        const files = await FilesetResolver.forVisionTasks(base);
        if (closed) return;
        detector = await ObjectDetector.createFromOptions(files, {
          baseOptions: { modelAssetPath: base + "/" + model + ".tflite" },
          runningMode: "VIDEO",
          scoreThreshold: 0.2,
          maxResults: 30,
        });
        if (closed) {
          detector.close();
          return;
        }
        player.onerror = () =>
          fail("Video could not be decoded. Try an H.264 MP4.");
        player.onpause = () => {
          clear();
          setStatus("Paused");
        };
        if (source !== "camera")
          player.src =
            source === "sample"
              ? base + "/drive.mp4"
              : (url = URL.createObjectURL(source as File));
        player.loop = source === "sample";
        player.onended = () => {
          clear();
          setStatus("Replay ended");
        };
        await player.play();
        if (closed) return;
        started = performance.now();
        scan();
      } catch (e) {
        fail(
          e instanceof DOMException
            ? e.message
            : "Could not start the local detector. Check the model files and reload.",
        );
      }
    }
    begin();
    return stop;
  }, [source, model]);
  function choose(s: Source) {
    setError("");
    setSource(s);
  }
  const name =
    source === "camera"
      ? "Live camera"
      : source === "sample"
        ? "Dashcam replay"
        : source?.name || "No input";
  return (
    <section className="camera">
      <div className="heading">
        <h2>Road camera</h2>
        <small>On-device analysis · No uploads or recording</small>
      </div>
      <div className="toolbar">
        <button
          className="gold"
          onClick={() => choose("camera")}
          disabled={source === "camera"}
        >
          <Lens size={18} />
          Start camera
        </button>
        <button onClick={() => choose("sample")} disabled={source === "sample"}>
          <Film size={17} />
          Play dashcam demo
        </button>
        <label className="filepick">
          Open video
          <input
            aria-label="Open road video"
            type="file"
            accept="video/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) choose(f);
              e.target.value = "";
            }}
          />
        </label>
        <button disabled={!source} onClick={() => choose(null)}>
          <Square size={15} />
          Stop
        </button>
        <button
          aria-pressed={voice}
          onClick={() => {
            speak.current = !voice;
            setVoice(!voice);
          }}
        >
          <Volume2 size={17} />
          Voice {voice ? "on" : "off"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="toolbar">
        <select
          aria-label="Detection model"
          value={model}
          onChange={(e) => setModel(e.target.value)}
        >
          <option value="road">EfficientDet Lite0 · Fast</option>
          <option value="detail">EfficientDet Lite2 · Detail</option>
        </select>
        <select
          aria-label="Object categories"
          value={roadOnly ? "road" : "all"}
          onChange={(e) => setRoadOnly(e.target.value === "road")}
        >
          <option value="all">All {labels.length} categories</option>
          <option value="road">Road objects only</option>
        </select>
        <label className="confidence">
          Display ≥ {threshold}%
          <input
            type="range"
            min="20"
            max="85"
            step="5"
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
        </label>
        <small>
          Lower scores show more guesses. Road alerts use a separate 36%
          minimum.
        </small>
      </div>
      <div className="camLayout">
        <div className="preview">
          <video
            ref={video}
            muted
            playsInline
            controls={!!source && source !== "camera"}
          />
          {!source && (
            <div className="empty">
              <Lens size={48} />
              <h2>Connect a forward-facing camera</h2>
              <p>Or play a recorded drive to see live detections.</p>
            </div>
          )}
          {source && <div className="zone" />}
          {visible.map((b, i) => (
            <div
              className={"detect " + (b.inside ? "central" : "")}
              key={i}
              style={{
                left: b.left * 100 + "%",
                top: b.top * 100 + "%",
                width: b.width * 100 + "%",
                height: b.height * 100 + "%",
              }}
            >
              <span
                style={b.top < 0.09 ? { bottom: "auto", top: 0 } : undefined}
              >
                {b.name} {b.score}%
              </span>
            </div>
          ))}
        </div>
        <aside className="panel">
          <label>{name}</label>
          <p>
            {status} {rate > 0 && " · " + rate + " scans/s"}
          </p>
          <div role="status" className={warning ? "warn" : "neutral"}>
            {warning
              ? "Attention · " + warning + " in centre view"
              : source
                ? "No active alert"
                : "Analysis off"}
          </div>
          <hr />
          <label>Visible objects · {visible.length}</label>
          {!visible.length && status === "Analysing" && (
            <p>
              {boxes.length
                ? "Detections hidden by display filters."
                : "No supported object recognised in this frame."}
            </p>
          )}
          {visible.map((b, i) => (
            <div className="objectRow" key={i}>
              <span>
                {b.name} {b.inside ? " · centre" : ""}
              </span>
              <b>{b.score}%</b>
            </div>
          ))}
          <p>
            Amber marks road users in the centre zone. Two consecutive scans of
            the same leading class trigger an alert, even if display filters
            hide the box.
          </p>
          <details>
            <summary>Supported objects ({labels.length})</summary>
            <p>{labels.join(", ")}</p>
          </details>
        </aside>
      </div>
      <p className="notice">
        Experimental only. Test while parked or with recorded footage. Objects
        can be missed. This does not measure distance, identify your lane or
        predict collisions. Never rely on it for driving.
      </p>
      <small>
        EfficientDet {model === "road" ? "Lite0" : "Lite2"} · MediaPipe{" "}
        {source === "sample" &&
          " · Recorded highway footage © Udacity, Inc. (MIT) · Looped replay"}
      </small>
    </section>
  );
}
