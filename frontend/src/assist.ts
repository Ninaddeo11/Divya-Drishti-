/**
 * Speed-assist engine (advisory). Mirrors backend/core/engine.py `warning()` so guidance
 * keeps working offline in the mobile app. It never controls a real vehicle: the output is
 * a target speed and an action for the driver, and the simulator alone applies it to a
 * simulated car.
 */
export const REACTION = 2.5, BRAKING = 2.5, BUFFER = 20, COMFORT = 1.8, ACCEL = 1.2;

export type Level = "Clear" | "Advisory" | "Caution" | "Critical";
export type Action = "Maintain" | "Ease off" | "Slow down" | "Brake" | "Resume";

export function warning(current: number, target: number, distance: number, grade = 0, buffer = BUFFER) {
  const v = current / 3.6, u = target / 3.6;
  const limit = v > u ? Math.round(v * REACTION + (v * v - u * u) / (2 * Math.max(0.5, BRAKING + Math.min(0, grade) * 0.0981)) + buffer) : 0;
  const level: Level = !limit || distance > limit ? "Clear" : distance < limit * 0.5 ? "Critical" : current - target >= 20 ? "Caution" : "Advisory";
  return { level, lookahead: limit };
}

/** "Hairpin", or "Severe bend" / "Sharp bend" / ... from a segment's severity. */
export const bendName = (severity?: string) => (!severity ? "Bend" : severity === "Hairpin" ? "Hairpin" : severity + " bend");

export type Curve = { id: string; at: number; advice: number; radius: number; direction?: string | null; severity?: string };
export type Hazard = { kind: "object" | "traffic" | "incident"; ttc?: number; label: string } | null;

export type Advice = {
  target: number; // km/h the assist would hold
  action: Action;
  level: Level;
  reason: string;
  curve?: Curve & { distance: number };
};

/**
 * Decide what speed to hold given the cruise speed, the next curves along the route
 * (distance in metres from the vehicle), and an optional camera hazard.
 */
export function advise(current: number, cruise: number, position: number, curves: Curve[], hazard: Hazard = null): Advice {
  // Hazards from the camera override curve guidance.
  if (hazard?.kind === "object" && hazard.ttc != null && hazard.ttc < 2.2)
    return { target: Math.max(0, current - 25), action: "Brake", level: "Critical", reason: hazard.label + " closing · " + hazard.ttc.toFixed(1) + " s" };
  if (hazard?.kind === "object" && hazard.ttc != null && hazard.ttc < 4)
    return { target: Math.max(10, current - 10), action: "Slow down", level: "Caution", reason: hazard.label + " ahead · " + hazard.ttc.toFixed(1) + " s" };
  if (hazard?.kind === "traffic") return { target: Math.min(cruise, 30), action: "Slow down", level: "Caution", reason: hazard.label };
  if (hazard?.kind === "incident") return { target: Math.min(cruise, 20), action: "Slow down", level: "Critical", reason: hazard.label };

  // For every curve in view, the highest speed from which the driver can still brake to its
  // advisory speed in time. The assist target is the lowest of these (and the cruise speed).
  let pick: (Curve & { distance: number; allowed: number }) | undefined;
  for (const c of curves) {
    const d = c.at - position;
    if (d < -50 || d > 1500 || c.advice >= cruise) continue;
    const allowed = d <= 0 ? c.advice : allowedAt(Math.max(0, d), c.advice);
    if (!pick || allowed < pick.allowed) pick = { ...c, distance: Math.max(0, d), allowed };
  }
  if (!pick || pick.allowed >= cruise)
    return { target: cruise, action: current < cruise - 3 ? "Resume" : "Maintain", level: "Clear", reason: "Road clear" };
  const target = Math.round(Math.min(cruise, pick.allowed));
  const label = (pick.direction ? pick.direction + " " : "") + bendName(pick.severity).toLowerCase();
  if (pick.distance <= 0) return { target, action: "Maintain", level: "Advisory", reason: "In " + label + " · hold " + pick.advice + " km/h", curve: pick };
  const w = warning(current, pick.advice, pick.distance);
  const over = current - target;
  return {
    target,
    action: w.level === "Critical" ? "Brake" : over > 12 ? "Slow down" : over > 3 ? "Ease off" : current < target - 3 ? "Resume" : "Maintain",
    level: w.level,
    reason: label + " in " + Math.round(pick.distance) + " m · R " + Math.round(pick.radius) + " m",
    curve: pick,
  };
}

/** Highest speed (km/h) from which braking to `advice` is possible within `distance` metres. */
export function allowedAt(distance: number, advice: number, buffer = BUFFER) {
  const a = BRAKING, T = REACTION, u = advice / 3.6, room = distance - buffer;
  if (room <= 0) return advice;
  const v = -a * T + Math.sqrt(a * a * T * T + 2 * a * room + u * u);
  return Math.max(advice, v * 3.6);
}

/** Move a simulated speed toward the target with comfortable limits (m/s² → km/h per second). */
export function approach(current: number, target: number, dt: number, hard = false) {
  const decel = (hard ? 5 : COMFORT) * 3.6 * dt, accel = ACCEL * 3.6 * dt;
  return current > target ? Math.max(target, current - decel) : Math.min(target, current + accel);
}

export function speak(text: string, lang = "en-IN") {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  speechSynthesis.speak(u);
}
