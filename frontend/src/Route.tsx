import React, { useEffect, useMemo, useRef, useState, Suspense, lazy } from "react";
import { Navigation, LocateFixed, Pencil, CornerUpLeft, CornerUpRight, ArrowUp, Play, Pause, RotateCcw, Satellite, Volume2, Gauge } from "lucide-react";
import { get } from "./Driver";
import { advise, approach, speak, Advice, bendName } from "./assist";
import { line, along } from "./geo";
import { Sos } from "./Sos";
import { Planned, saveRoute, loadRoute, curvesOf, useGps, useYaw, askMotion, turning } from "./sensors";

const RoadMap = lazy(() => import("./Map").then((m) => ({ default: m.RoadMap })));
export type Place = { name: string; lon: number; lat: number };

function PlaceInput({ label, value, onPick, locate }: { label: string; value: Place | null; onPick: (p: Place) => void; locate?: boolean }) {
  const [q, setQ] = useState(value?.name || "");
  const [list, setList] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const id = "pl-" + label.replace(/\W/g, "");
  useEffect(() => setQ(value?.name || ""), [value?.name]);
  useEffect(() => {
    if (!open || q.trim().length < 3 || q === value?.name) return;
    let live = true;
    const t = setTimeout(() => {
      setBusy(true);
      get("route/search?q=" + encodeURIComponent(q.trim()))
        .then((r) => live && setList(r))
        .catch(() => live && setList([]))
        .finally(() => live && setBusy(false));
    }, 450);
    return () => { live = false; clearTimeout(t); };
  }, [q, open]);
  return (
    <div className="place">
      <label htmlFor={id}>{label}</label>
      <div className="place-row">
        <input
          id={id}
          value={q}
          placeholder="Search a place in India"
          autoComplete="off"
          role="combobox"
          aria-expanded={open && list.length > 0}
          aria-controls={id + "-list"}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
        />
        {locate && (
          <button
            type="button"
            title="Use my location"
            aria-label="Use my location"
            onClick={() =>
              navigator.geolocation?.getCurrentPosition(
                (p) => onPick({ name: "My location", lon: p.coords.longitude, lat: p.coords.latitude }),
                () => alert("Location unavailable. Allow location access or type a place."),
                { enableHighAccuracy: true, timeout: 10000 },
              )
            }
          >
            <LocateFixed size={17} />
          </button>
        )}
      </div>
      {open && (busy || list.length > 0) && (
        <ul className="suggest" id={id + "-list"} role="listbox">
          {busy && !list.length && <li className="muted">Searching…</li>}
          {list.map((p) => (
            <li key={p.lon + "," + p.lat} role="option" aria-selected="false">
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(p); setList([]); setOpen(false); }}>
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const Arrow = ({ dir, size = 34 }: { dir?: string | null; size?: number }) =>
  dir === "Left" ? <CornerUpLeft size={size} aria-hidden="true" /> : dir === "Right" ? <CornerUpRight size={size} aria-hidden="true" /> : <ArrowUp size={size} aria-hidden="true" />;

/** Start, destination and assumed limit for the active route, shared by every module page. */
export function Planner({ plan, busy, err, onPlan }: { plan: Planned | null; busy: boolean; err: string; onPlan: (a: Place, b: Place, posted: number) => void }) {
  const [edit, setEdit] = useState(!plan);
  const [from, setFrom] = useState<Place | null>(plan?.a || null);
  const [to, setTo] = useState<Place | null>(plan?.b || null);
  const [posted, setPosted] = useState(plan?.posted || 80);
  const [miss, setMiss] = useState("");
  const was = useRef(busy);
  // Collapse back to the summary once a new plan arrives.
  useEffect(() => { if (was.current && !busy && !err && plan) setEdit(false); was.current = busy; }, [busy, err, plan]);
  if (plan && !edit)
    return (
      <div className="route-bar">
        <Navigation size={17} aria-hidden="true" />
        <span><b>{plan.name}</b> · {(plan.distance / 1000).toFixed(1)} km · {plan.summary.curves} curves · limit {plan.posted} km/h (assumed)</span>
        <button onClick={() => setEdit(true)}><Pencil size={15} aria-hidden="true" /> Change route</button>
      </div>
    );
  return (
    <section className="panel route-guide" aria-labelledby="pl-title">
      <label>Route · Indian roads · OpenStreetMap</label>
      <h2 id="pl-title">{plan ? "Change the route" : "Plan a route to analyse"}</h2>
      <p>Choose any start and destination in India (up to 400 km). Real road geometry from OpenStreetMap via OSRM is split into 100 m segments; curve radius, risk and advisory speeds are computed for that route. The posted limit is an assumption you set.</p>
      <form className="planner" onSubmit={(e) => { e.preventDefault(); if (!from || !to) return setMiss("Choose a start and a destination."); setMiss(""); onPlan(from, to, posted); }}>
        <PlaceInput label="From" value={from} onPick={setFrom} locate />
        <PlaceInput label="To" value={to} onPick={setTo} />
        <div className="place">
          <label htmlFor="rg-posted">Assumed limit</label>
          <select id="rg-posted" value={posted} onChange={(e) => setPosted(+e.target.value)}>
            {[50, 60, 80, 100].map((v) => <option key={v} value={v}>{v} km/h</option>)}
          </select>
        </div>
        <button className="gold" disabled={busy}><Navigation size={17} aria-hidden="true" /> {busy ? "Planning…" : "Plan route"}</button>
      </form>
      {(miss || err) && <p role="alert" className="notice">{miss || err}</p>}
      {plan && <button onClick={() => setEdit(false)}>Keep {plan.name}</button>}
    </section>
  );
}

export function RouteGuide({ plan }: { plan: Planned }) {
  const posted = plan.posted || 80;
  const [mode, setMode] = useState<"idle" | "sim" | "gps">("idle");
  const [cruise, setCruise] = useState(70);
  const [auto, setAuto] = useState(true);
  const [mult, setMult] = useState(4);
  const [voice, setVoice] = useState(false);
  const [pos, setPos] = useState(0);
  const [spd, setSpd] = useState(0);
  const [adv, setAdv] = useState<Advice | null>(null);
  const [picked, setPicked] = useState("");

  const route = useMemo(() => line(plan.geometry.coordinates), [plan]);
  const curves = useMemo(() => curvesOf(plan), [plan]);
  const gps = useGps(mode === "gps", route);
  const { yaw, ok: gyro } = useYaw(mode === "gps");

  // A new plan (or new weather/vehicle) restarts guidance from the start of the route.
  useEffect(() => { setMode("idle"); setPos(0); setSpd(0); setAdv(null); setPicked(""); }, [plan]);

  // Simulation loop (state in refs, rendered ~5x per second).
  const sim = useRef({ pos: 0, spd: 0 });
  useEffect(() => {
    if (mode !== "sim" || !route) return;
    sim.current = { pos, spd: spd || cruise };
    const t = setInterval(() => {
      const s = sim.current, dt = 0.2 * mult;
      const a = advise(s.spd, cruise, s.pos, curves);
      s.spd = auto ? approach(s.spd, a.target, dt, a.action === "Brake") : cruise;
      s.pos += (s.spd / 3.6) * dt;
      if (s.pos >= route.length) { s.pos = route.length; s.spd = 0; setMode("idle"); }
      setPos(s.pos); setSpd(Math.round(s.spd)); setAdv(a);
    }, 200);
    return () => clearInterval(t);
  }, [mode, route, cruise, auto, mult, curves]);

  // GPS guidance: advice only, never control.
  useEffect(() => {
    if (mode !== "gps" || !gps.fix) return;
    const d = gps.match?.d ?? 0;
    setPos(d); setSpd(gps.fix.speed);
    setAdv(gps.match && gps.match.off > 60 ? { target: posted, action: "Maintain", level: "Clear", reason: "Off the planned route by " + Math.round(gps.match.off) + " m" } : advise(gps.fix.speed, posted, d, curves));
  }, [gps.fix, gps.match, mode]);

  // Voice prompts on new warnings.
  const said = useRef({ key: "", at: 0 });
  useEffect(() => {
    if (!voice || !adv || adv.level === "Clear") return;
    const key = adv.level + (adv.curve?.id || adv.reason);
    if (key === said.current.key && Date.now() - said.current.at < 15000) return;
    said.current = { key, at: Date.now() };
    speak(adv.action + ". " + (adv.curve ? (adv.curve.direction ? adv.curve.direction + " curve" : "Curve") + " in " + Math.round(adv.curve.distance / 10) * 10 + " metres. Advisory " + adv.curve.advice : adv.reason));
  }, [adv, voice]);

  const car = route && mode !== "idle" ? (mode === "gps" && gps.fix ? [gps.fix.lon, gps.fix.lat] : along(route, pos).at) : null;
  const worst = useMemo(() => plan && [...plan.segments].sort((a, b) => b.score - a.score || a.radius - b.radius)[0], [plan]);
  const selected = useMemo(() => plan?.segments.find((s) => s.id === picked) || worst, [plan, picked, worst]);
  const ahead = curves.filter((c) => c.at > pos - 20).slice(0, 6);
  const turn = mode === "gps" ? turning(yaw, spd) : null;
  const pct = route ? Math.min(100, (pos / route.length) * 100) : 0;
  const lvl = adv?.level || "Clear";

  return (
    <section className="panel route-guide" aria-labelledby="rg-title">
      <label>Route guidance · {plan.name}</label>
      <h2 id="rg-title">Know every curve before you reach it.</h2>
      {plan && route && (
        <>
          <div className="route-stats">
            <div>Distance<strong>{(plan.distance / 1000).toFixed(1)} km</strong></div>
            <div>Drive time<strong>{Math.round(plan.duration / 60)} min</strong></div>
            <div>Curves &lt; 500 m<strong>{plan.summary.curves}</strong></div>
            <div>Hairpins<strong>{plan.summary.hairpins}</strong></div>
            <div>Tightest<strong>{Math.round(plan.summary.tightest)} m</strong></div>
          </div>
          <small className="muted">{plan.name} · {plan.scenario} · {plan.vehicle} · {plan.source}. A hairpin is a tight bend that turns back on itself (120° or more).</small>
          <div className="route-grid">
            <div className="route-map">
              <Suspense fallback={<div className="map" aria-busy="true" />}>
                <RoadMap rows={plan.segments} selected={selected} pick={setPicked} focus={!!picked} tiles car={car} follow={mode !== "idle"} />
              </Suspense>
              <div className="progress" aria-hidden="true"><i style={{ width: pct + "%" }} /></div>
            </div>
            <div className={"hud lvl-" + lvl}>
              <div className="hud-top">
                <div className="hud-speed"><strong>{spd}</strong><span>km/h</span></div>
                <div className="hud-target"><span>{mode === "sim" && auto ? "Assist holding" : "Advisory"}</span><strong>{adv ? Math.round(adv.target) : "—"}</strong><span>km/h</span></div>
              </div>
              <div className="hud-action" role="status" aria-live="polite">
                <b>{mode === "idle" ? "Ready" : adv?.action || "…"}</b>
                <span>{mode === "idle" ? "Start a simulation or GPS guidance" : adv?.reason}</span>
              </div>
              {adv?.curve && mode !== "idle" && (
                <div className="next-curve">
                  <Arrow dir={adv.curve.direction} />
                  <div><b>{adv.curve.direction || ""} {bendName(adv.curve.severity).toLowerCase()} · {Math.round(adv.curve.distance)} m</b><span>Radius {Math.round(adv.curve.radius)} m · advisory {adv.curve.advice} km/h</span></div>
                </div>
              )}
              {mode === "gps" && (
                <p className="muted">
                  {gps.status}{gps.match ? " · " + Math.round(gps.match.d / 100) / 10 + " km along route" : ""} · {gyro === false ? "No gyroscope" : turn ? "Turning " + turn.direction.toLowerCase() + " now · R ≈ " + turn.radius + " m" : "Driving straight"}
                </p>
              )}
              <div className="hud-controls">
                {mode !== "sim" ? (
                  <button className="gold" onClick={() => { if (pos >= route.length - 1) setPos(0); setMode("sim"); }}><Play size={16} aria-hidden="true" /> Simulate drive</button>
                ) : (
                  <button className="gold" onClick={() => setMode("idle")}><Pause size={16} aria-hidden="true" /> Pause</button>
                )}
                <button onClick={() => { setMode("idle"); setPos(0); setSpd(0); setAdv(null); }}><RotateCcw size={16} aria-hidden="true" /> Reset</button>
                <button aria-pressed={mode === "gps"} onClick={async () => { if (mode === "gps") return setMode("idle"); await askMotion(); setMode("gps"); }}>
                  <Satellite size={16} aria-hidden="true" /> {mode === "gps" ? "Stop GPS" : "Guide with GPS"}
                </button>
                <button aria-pressed={voice} onClick={() => setVoice(!voice)}><Volume2 size={16} aria-hidden="true" /> Voice {voice ? "on" : "off"}</button>
                {/* Emergency: hold for 1.5 s; crash detection only while actually driving with GPS. */}
                <Sos crashDetect={mode === "gps"} />
              </div>
              <div className="hud-settings">
                <label className="switch"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> <Gauge size={15} aria-hidden="true" /> Auto speed assist (simulated car)</label>
                <label>Cruise {cruise} km/h<input type="range" min="30" max="110" step="5" value={cruise} onChange={(e) => setCruise(+e.target.value)} aria-label="Cruise speed" /></label>
                <label>Time ×<select value={mult} onChange={(e) => setMult(+e.target.value)} aria-label="Simulation speed">{[1, 4, 10].map((v) => <option key={v}>{v}</option>)}</select></label>
              </div>
            </div>
          </div>
          <div className="ahead">
            <label>Curves ahead</label>
            {ahead.length ? ahead.map((c) => (
              <button key={c.id} className="ahead-row" onClick={() => setPicked(c.id)}>
                <Arrow dir={c.direction} size={20} />
                <span>{Math.max(0, Math.round(c.at - pos))} m</span>
                <span>{c.direction || ""} {bendName(c.severity).toLowerCase()}</span>
                <span>R {Math.round(c.radius)} m</span>
                <b>{c.advice} km/h</b>
              </button>
            )) : <p className="muted">No curves under 500 m radius ahead.</p>}
          </div>
          <p className="notice">Speed assist here is advisory. The simulation slows a virtual car only; in GPS mode the app tells you the speed and never controls a real vehicle. Keep your eyes on the road and follow posted signs.</p>
        </>
      )}
    </section>
  );
}
