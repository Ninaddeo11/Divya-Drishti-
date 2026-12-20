import React, { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, BrainCircuit, Camera, CloudRain, FileDown, Gauge, LayoutDashboard, MoveHorizontal, Sun } from "lucide-react";
import { Hero } from "./Hero";
import { gsap, ScrollTrigger, Magnetic, Counter, Curve, reduced, useTilt } from "./motion";

const RoadMap = lazy(() => import("./Map").then((m) => ({ default: m.RoadMap })));
const BAND: Record<string, string> = { Red: "#ff6847", Amber: "#ffb52e", Green: "#3fbf86" };
const SECTIONS = [["vision", "Vision"], ["what", "What it is"], ["why", "Why it matters"], ["how", "How it works"], ["capabilities", "Capabilities"], ["compare", "Dry vs wet"], ["impact", "Impact"], ["preview", "Preview"], ["start", "Start"]];

const STATEMENT = "Divya Drishti reads every bend of a real road, works out a safe speed for dry and wet conditions, and warns before the curve — not in it.";
const HIGHLIGHT = new Set(["every", "bend", "safe", "speed", "before", "the", "curve"]);

function Card({ icon: I, title, text, to, go }: any) {
  const ref = useTilt<HTMLButtonElement>();
  return (
    <button ref={ref} className="tilt rv" onClick={() => go(to)}>
      <span className="ico"><I size={26} aria-hidden="true" /></span>
      <h3>{title}</h3>
      <p>{text}</p>
      <span className="go">Open <ArrowUpRight size={15} /></span>
    </button>
  );
}

export function Home({ rows, go }: { rows: any[]; go: (p: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState("vision");
  const roads = useMemo(() => [...new Set(rows.map((r) => r.road))], [rows]);
  const corridor = useMemo(() => rows.filter((r) => r.road === roads[0]), [rows, roads]);
  const top = useMemo(() => [...rows].sort((a, b) => b.score - a.score)[0], [rows]);
  const [sel, setSel] = useState("");
  const [cut, setCut] = useState(52);
  const stats = useMemo(() => ({
    n: rows.length,
    hairpins: rows.filter((r) => r.severity === "Hairpin").length,
    red: rows.filter((r) => r.band === "Red").length,
    actions: rows.reduce((s, r) => s + r.actions.length, 0),
    under: corridor.filter((r) => r.wet < r.posted).length,
    minR: Math.min(...corridor.map((r) => r.radius)),
  }), [rows, corridor]);

  // Real corridor geometry projected into a 600×600 stage.
  const journey = useMemo(() => {
    if (!corridor.length) return null;
    const pts = corridor.flatMap((r) => r.geometry.coordinates);
    const k = Math.cos((pts[0][1] * Math.PI) / 180);
    const xs = pts.map((p: number[]) => p[0] * k), ys = pts.map((p: number[]) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const s = 520 / Math.max(x1 - x0, y1 - y0);
    const ox = (600 - (x1 - x0) * s) / 2, oy = (600 - (y1 - y0) * s) / 2;
    const P = (c: number[]) => `${(ox + (c[0] * k - x0) * s).toFixed(1)} ${(oy + (y1 - c[1]) * s).toFixed(1)}`;
    const d = (cs: number[][]) => cs.map((c, i) => (i ? "L" : "M") + P(c)).join("");
    return { full: d(pts), segs: corridor.map((r) => ({ id: r.id, d: d(r.geometry.coordinates), c: BAND[r.band] })) };
  }, [corridor]);

  useLayoutEffect(() => {
    if (!rows.length) return;
    const ctx = gsap.context(() => {
      if (reduced()) return;
      // Word-by-word statement reveal.
      gsap.to(".big-statement .w", { opacity: 1, stagger: 0.08, ease: "none", scrollTrigger: { trigger: ".big-statement", start: "top 80%", end: "bottom 45%", scrub: true } });
      // Generic cinematic entrances.
      ScrollTrigger.batch(".rv", { start: "top 88%", once: true, onEnter: (b) => gsap.from(b, { y: 50, opacity: 0, duration: 0.9, stagger: 0.1, ease: "power3.out" }) });
      // Steps progress rail.
      gsap.to(".steps .rail i", { scaleX: 1, ease: "none", scrollTrigger: { trigger: ".steps", start: "top 75%", end: "bottom 55%", scrub: true } });
      // Road journey: the route draws, then risk is revealed segment by segment.
      const mm = gsap.matchMedia();
      mm.add("(min-width: 861px)", () => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: ".journey", start: "top top", end: "+=140%", scrub: 0.6, pin: true } });
        tl.fromTo(".j-route", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1, ease: "none" })
          .fromTo(".j-seg", { opacity: 0 }, { opacity: 1, duration: 0.9, stagger: { amount: 0.9 }, ease: "none" })
          .fromTo(".j-copy-2", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.4 }, "<0.3");
      });
      mm.add("(max-width: 860px)", () => {
        gsap.fromTo(".j-route", { strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: "none", scrollTrigger: { trigger: ".journey-stage", start: "top 80%", end: "bottom 50%", scrub: true } });
        gsap.fromTo(".j-seg", { opacity: 0 }, { opacity: 1, stagger: 0.01, scrollTrigger: { trigger: ".journey-stage", start: "top 40%", once: true } });
      });
    }, root);
    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [rows.length]);

  // Section indicator.
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: "-45% 0px -50% 0px" });
    SECTIONS.forEach(([id]) => { const el = document.getElementById(id); el && io.observe(el); });
    return () => io.disconnect();
  }, [rows.length]);

  const preview = corridor.find((r) => r.id === sel) || top;

  return (
    <main ref={root as any} id="main">
      <nav className="dots" aria-label="Page sections">
        {SECTIONS.map(([id, name]) => (
          <button key={id} className={active === id ? "on" : ""} aria-label={name} aria-current={active === id ? "true" : undefined}
            onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })} />
        ))}
      </nav>

      <Hero rows={rows} go={go} />

      <section className="sec maroon" id="what">
        <div className="wrap">
          <span className="kicker">What is Divya Drishti</span>
          <p className="big-statement">
            {STATEMENT.split(" ").map((w, i) => <span key={i} className={"w" + (HIGHLIGHT.has(w.replace(/[^a-z]/gi, "").toLowerCase()) ? " hl" : "")}>{w}</span>)}
          </p>
          <div className="counters" style={{ marginTop: 70 }}>
            <div className="counter rv"><Counter value={stats.n} /><span>road segments of 100 m, each measured and scored</span></div>
            <div className="counter rv"><Counter value={roads.length} /><span>sample ghat roads near Pune in this story — plan any route in India in the app</span></div>
            <div className="counter rv"><Counter value={4} /><span>weather and light scenarios: dry or wet, day or night</span></div>
            <div className="counter rv"><Counter value={3} /><span>views on one calculation: authority, driver, camera</span></div>
          </div>
        </div>
        <Curve fill="#1a1110" bottom />
      </section>

      <section className="dark journey" id="why">
        <div className="split" style={{ padding: "90px 0" }}>
          <div>
            <span className="kicker">Why road-safety intelligence matters</span>
            <h2>One speed sign. <span className="fire-text">A road that changes every 100 m.</span></h2>
            <p className="lead">On a sample ghat road near Pune, the tightest bend measures just {stats.minR} m. A single posted limit can’t describe that — so Divya Drishti draws the road, then reveals where the risk sits.</p>
            <div className="j-copy-2">
              <span className="journey-count fire-text">{stats.under} / {corridor.length}</span>
              <p className="lead" style={{ marginTop: 8 }}>segments where the wet-night advisory speed is below the simulated posted limit.</p>
              <div className="legend"><span className="band Green">Safe</span><span className="band Amber">Caution</span><span className="band Red">High risk</span></div>
            </div>
          </div>
          <div className="journey-stage" role="img" aria-label="Outline of a sample ghat road coloured by risk band">
            {journey && (
              <svg viewBox="0 0 600 600" aria-hidden="true">
                <path d={journey.full} fill="none" stroke="#ffffff14" strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" />
                <path className="j-route" d={journey.full} fill="none" stroke="#fff4df" strokeWidth="3" pathLength={1} strokeDasharray="1" strokeLinecap="round" strokeLinejoin="round" />
                {journey.segs.map((s) => <path key={s.id} className="j-seg" d={s.d} fill="none" stroke={s.c} strokeWidth="7" strokeLinecap="round" />)}
              </svg>
            )}
          </div>
        </div>
      </section>

      <section className="sec sandy" id="how">
        <Curve fill="#1a1110" />
        <div className="wrap">
          <span className="kicker">How the platform works</span>
          <h2 style={{ maxWidth: "14ch" }}>From a line on a map to a <span className="fire-text">warning in time.</span></h2>
          <div className="steps">
            <div className="rail" aria-hidden="true"><i /></div>
            {[
              ["Map", "Real OSRM road geometry is cut into directed 100 m segments."],
              ["Measure", "Each segment’s curve radius, turn angle and gradient are computed."],
              ["Score", "Physics gives dry and wet safe speeds; six factors and an XGBoost model rate the risk."],
              ["Warn", "Authorities see ranked hotspots; drivers hear a warning before the bend."],
            ].map(([t, d], i) => (
              <div className="step rv" key={t}><span className="num">{i + 1}</span><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec" id="capabilities">
        <div className="wrap">
          <span className="kicker">Key capabilities</span>
          <h2 style={{ maxWidth: "16ch" }}>Six ways to <span className="fire-text">see the road ahead.</span></h2>
          <div className="cards" style={{ marginTop: 40 }}>
            <Card go={go} to="/authority/dashboard" icon={LayoutDashboard} title="Command centre" text="Risk map, dangerous segments, simulated black-spot proximity and ranked review actions." />
            <Card go={go} to="/driver/advisor" icon={Gauge} title="Driver advisor" text="Simulate an approach and watch the warning escalate from Advisory to Critical, with voice." />
            <Card go={go} to="/camera" icon={Camera} title="Road camera" text="On-device object detection on a dashcam sample or your camera. No frames leave the browser." />
            <Card go={go} to="/intelligence/model" icon={BrainCircuit} title="Intelligence engine" text="XGBoost proxy risk with the reasons behind each prediction. Trained on synthetic labels." />
            <Card go={go} to="/authority/reports" icon={FileDown} title="Reports" text="Export any planned route as CSV, GeoJSON or PDF for GIS tools and site visits." />
            <Card go={go} to="/authority/dashboard" icon={CloudRain} title="Weather-aware" text="Switch dry, wet, day and night — or fetch current weather — and every speed and score updates." />
          </div>
        </div>
      </section>

      <section className="sec forest" id="compare">
        <Curve fill="#fff4df" />
        <div className="wrap">
          <span className="kicker">Before vs after · drag to compare</span>
          <h2 style={{ maxWidth: "15ch" }}>Same bend. <span className="fire-text">Different road.</span></h2>
          {top && (
            <>
              <p className="lead">{top.id} on a sample ghat road — a {top.radius} m {top.severity.toLowerCase()} curve under a simulated {top.posted} km/h limit.</p>
              <div className="compare" style={{ ["--cut" as any]: cut + "%", marginTop: 30 }}>
                <div className="side dry"><div className="inner"><span className="tag"><Sun size={14} style={{ verticalAlign: -2 }} /> Dry road · car</span><div className="speed">{top.dry}<small>km/h</small></div><p>advisory speed</p></div></div>
                <div className="side wet"><div className="inner"><span className="tag"><CloudRain size={14} style={{ verticalAlign: -2 }} /> Wet road · car</span><div className="speed">{top.wet}<small>km/h</small></div><p>advisory speed</p></div></div>
                <div className="handle">
                  <input type="range" min={8} max={92} value={cut} onChange={(e) => setCut(+e.target.value)} aria-label="Compare dry and wet advisory" />
                  <span className="knob" aria-hidden="true"><MoveHorizontal size={22} /></span>
                </div>
              </div>
              <p style={{ marginTop: 14, opacity: 0.8, fontSize: ".85rem" }}>Values from the live API (√(127·R·(e+f)) with f = 0.30 dry, 0.15 wet). Posted limit and gradient are simulated.</p>
            </>
          )}
        </div>
      </section>

      <section className="sec dark" id="impact">
        <div className="wrap">
          <span className="kicker">Impact, in real numbers</span>
          <h2 style={{ maxWidth: "15ch" }}>What the engine <span className="fire-text">found.</span></h2>
          <div className="counters" style={{ marginTop: 40 }}>
            <div className="counter rv"><Counter value={stats.n} /><span>segments analysed in the sample data</span></div>
            <div className="counter rv"><Counter value={stats.hairpins} /><span>hairpin bends identified from geometry</span></div>
            <div className="counter rv"><Counter value={stats.red} /><span>high-risk segments on a wet night</span></div>
            <div className="counter rv"><Counter value={stats.actions} /><span>preliminary review actions generated</span></div>
          </div>
          <p style={{ marginTop: 24, color: "var(--on-night-3)", fontSize: ".85rem" }}><span className="demo-tag">Demo data</span> Live analysis of real geometry with simulated road attributes. No accident statistics are claimed.</p>
        </div>
      </section>

      <section className="sec sandy" id="preview">
        <div className="wrap">
          <span className="kicker">Interactive preview</span>
          <h2 style={{ maxWidth: "16ch" }}>The real map. <span className="fire-text">Click a segment.</span></h2>
          <div className="preview-frame rv" style={{ marginTop: 30 }}>
            {preview && (
              <div className="grid2">
                <Suspense fallback={<div className="map" aria-busy="true" />}>
                  <RoadMap rows={corridor} selected={preview} pick={setSel} focus={!!sel} />
                </Suspense>
                <div className="panel details">
                  <label>Segment / {preview.id}</label>
                  <h2>{preview.severity} {preview.severity === "Straight" ? "section" : "curve"}</h2>
                  <p><span className={"band " + preview.band}>{preview.band} · {preview.score}</span></p>
                  <div className="pair">
                    <div>Radius<strong>{preview.radius === 10000 ? "∞" : preview.radius + " m"}</strong></div>
                    <div>Wet advisory<strong>{preview.wet} km/h</strong></div>
                  </div>
                  <p>{preview.actions[0]}</p>
                  <Magnetic className="btn-fire" onClick={() => go("/authority/segments/" + preview.id)}>Inspect in command centre <ArrowUpRight size={16} /></Magnetic>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="sec maroon cta-sec" id="start">
        <div className="wrap">
          <span className="kicker">Divya Drishti</span>
          <h2>See it before <span className="fire-text">you reach it.</span></h2>
          <div className="ctas">
            <Magnetic className="btn-fire" onClick={() => go("/intelligence/model")}>Explore Intelligence <ArrowUpRight size={18} /></Magnetic>
            <Magnetic className="btn-line" onClick={() => go("/authority/dashboard")}>Experience the Platform</Magnetic>
          </div>
        </div>
      </section>
    </main>
  );
}
