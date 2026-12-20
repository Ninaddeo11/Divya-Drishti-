import { useEffect, useRef, useState } from "react";
import { Line, project, metres } from "./geo";
import type { Curve } from "./assist";

export type Planned = {
  distance: number; duration: number; geometry: { coordinates: number[][] };
  segments: any[]; summary: any; source: string; scenario: string; vehicle: string;
  from?: string; to?: string; name?: string; posted?: number;
  a?: { name: string; lon: number; lat: number }; b?: { name: string; lon: number; lat: number };
};

const KEY = "dd-route";
export const saveRoute = (r: Planned) => { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch {} };
/** Saved plans from older versions lack endpoints and review actions: drop them. */
export const loadRoute = (): Planned | null => {
  try { const r = JSON.parse(localStorage.getItem(KEY) || "null"); return r?.a && r?.b && r.segments?.[0]?.actions ? r : null; } catch { return null; }
};

/** Curves worth guiding on: radius under 500 m, placed at the bend's apex (tightest point). */
export const curvesOf = (r: Planned | null): Curve[] =>
  (r?.segments || []).filter((s) => s.radius < 500).map((s) => ({ id: s.id, at: s.apex_at ?? s.start + s.length / 2, advice: s.advice, radius: s.radius, direction: s.direction, severity: s.severity }));

export type Fix = { lon: number; lat: number; speed: number; heading: number | null; accuracy: number; t: number };

/** Live GPS with speed (from the fix, or derived from consecutive fixes) and route matching. */
export function useGps(enabled: boolean, route: Line | null) {
  const [fix, setFix] = useState<Fix | null>(null);
  const [status, setStatus] = useState("GPS off");
  const [match, setMatch] = useState<{ d: number; off: number } | null>(null);
  const last = useRef<Fix | null>(null), hint = useRef(-1);
  useEffect(() => {
    if (!enabled) { setStatus("GPS off"); setFix(null); setMatch(null); hint.current = -1; return; }
    if (!navigator.geolocation) { setStatus("Location unavailable on this device"); return; }
    setStatus("Locating…");
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const { longitude: lon, latitude: lat, speed, heading, accuracy } = p.coords;
        let v = speed != null && isFinite(speed) ? speed * 3.6 : NaN;
        const prev = last.current;
        if (!isFinite(v) && prev) {
          const dt = (p.timestamp - prev.t) / 1000;
          v = dt > 0 ? (metres([prev.lon, prev.lat], [lon, lat]) / dt) * 3.6 : 0;
        }
        const f = { lon, lat, speed: Math.max(0, Math.round(isFinite(v) ? v : 0)), heading: heading != null && isFinite(heading) ? heading : null, accuracy, t: p.timestamp };
        last.current = f;
        setFix(f);
        setStatus("GPS ± " + Math.round(accuracy) + " m");
        if (route) {
          const m = project(route, [lon, lat], hint.current);
          hint.current = m.d;
          setMatch(m);
        }
      },
      (e) => setStatus(e.code === 1 ? "Location permission denied" : "Location unavailable"),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled, route]);
  return { fix, status, match };
}

/**
 * Turn rate from the gyroscope, projected on the gravity axis so it works in any phone
 * orientation. Radius of the curve being driven = speed / yaw rate.
 */
export function useYaw(enabled: boolean) {
  const [yaw, setYaw] = useState(0); // deg/s, positive = turning left
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let smooth = 0, g = [0, 0, 9.8], frame = 0;
    const on = (e: DeviceMotionEvent) => {
      const r = e.rotationRate, a = e.accelerationIncludingGravity;
      if (!r || r.alpha == null) return;
      setOk(true);
      if (a && a.x != null) g = [g[0] * 0.9 + (a.x || 0) * 0.1, g[1] * 0.9 + (a.y || 0) * 0.1, g[2] * 0.9 + (a.z || 0) * 0.1];
      const n = Math.hypot(g[0], g[1], g[2]) || 1;
      // rotationRate: alpha about z, beta about x, gamma about y (deg/s).
      const w = ((r.beta || 0) * g[0] + (r.gamma || 0) * g[1] + (r.alpha || 0) * g[2]) / n;
      smooth = smooth * 0.85 + w * 0.15;
      if (++frame % 6 === 0) setYaw(smooth);
    };
    addEventListener("devicemotion", on);
    const t = setTimeout(() => setOk((v) => v ?? false), 2500);
    return () => { removeEventListener("devicemotion", on); clearTimeout(t); };
  }, [enabled]);
  return { yaw, ok };
}

/** iOS asks for motion permission from a user gesture. Call from a click handler. */
export async function askMotion() {
  const D: any = (window as any).DeviceMotionEvent;
  if (D?.requestPermission) {
    try { return (await D.requestPermission()) === "granted"; } catch { return false; }
  }
  return true;
}

export function turning(yaw: number, speed: number) {
  if (Math.abs(yaw) < 3 || speed < 8) return null;
  const r = speed / 3.6 / (Math.abs(yaw) * (Math.PI / 180));
  return { direction: yaw > 0 ? "Left" : "Right", radius: Math.round(r) };
}
