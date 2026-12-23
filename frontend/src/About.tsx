import React, { useLayoutEffect, useRef } from "react";
import { ArrowUpRight } from "lucide-react";
import { gsap, Magnetic, reduced } from "./motion";

const CHAPTERS: [string, string, string, React.ReactNode][] = [
  ["01", "The problem", "Danger lives in a bend, not in a road.",
    <>A posted limit covers a whole stretch, but risk concentrates at individual curves — and it rises sharply when the surface is wet, the bend is unlit or the road runs downhill. A driver at the legal limit can still arrive too fast.</>],
  ["02", "Why existing approaches fall short", "Signs are static. Conditions are not.",
    <>Fixed signs cannot change with rain or darkness, and surveys reach a long rural network slowly. Engineers need a defensible order in which to inspect bends; drivers need the warning a few seconds before the curve, not after.</>],
  ["03", "Divya Drishti’s approach", "One centreline. One calculation. Every view.",
    <>For any route you plan in India, we measure each 100 m of real road geometry and compute a physics-based safe speed for dry and wet conditions. On the bundled sample roads we also score six risk factors and add an explainable ML opinion. The authority dashboard and the driver’s warning share the same answer for the same bend.</>],
  ["04", "The technology", "Transparent first, intelligent second.",
    <ul className="pill-list">
      {["OSRM + OpenStreetMap geometry", "Shapely & pyproj curvature", "√(127·R·(e+f)) advisory speed", "Six-factor risk score", "XGBoost + TreeSHAP", "FastAPI", "React + MapLibre", "On-device MediaPipe vision", "Web Speech voice: EN · HI · MR"].map((t) => <li key={t}>{t}</li>)}
    </ul>],
  ["05", "Potential impact", "Earlier inspections. Earlier warnings.",
    <>If validated, a ranked list would send limited survey time to the sharpest, darkest, wettest bends first, and drivers would be warned while there is still room to slow down. These are expected benefits, not measured results: the prototype assumes road attributes such as banking and friction, uses synthetic ML labels, and a district pilot with official records is the next step.</>],
];

export function About({ go }: { go: (p: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      if (reduced()) return;
      gsap.from(".about-hero h1 .w", { yPercent: 110, opacity: 0, stagger: 0.08, duration: 1, ease: "power3.out" });
      gsap.utils.toArray<HTMLElement>(".chapter").forEach((c) =>
        gsap.from(c.children, { y: 40, opacity: 0, stagger: 0.12, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: c, start: "top 82%", once: true } }));
    }, root);
    return () => ctx.revert();
  }, []);
  return (
    <main ref={root as any} id="main">
      <section className="about-hero">
        <div className="wrap">
          <span className="kicker">About · mission and impact</span>
          <h1 aria-label="Divine sight for every road">
            {["Divine", "sight", "for", "every"].map((w) => <span key={w} className="w" aria-hidden="true" style={{ display: "inline-block", marginRight: ".2em" }}>{w}</span>)}
            <span className="w fire-text" aria-hidden="true" style={{ display: "inline-block" }}>road.</span>
          </h1>
          <p className="lead">“Divya Drishti” means divine sight. The project gives road authorities and drivers foresight about dangerous bends — using data that already exists and a calculation anyone can check.</p>
        </div>
      </section>
      <section className="sec" style={{ paddingTop: 40 }}>
        <div className="wrap">
          {CHAPTERS.map(([n, k, t, body]) => (
            <article className="chapter" key={n}>
              <span className="n">{n}</span>
              <div><span className="kicker">{k}</span><h2>{t}</h2></div>
              <div>{typeof body === "string" ? <p>{body}</p> : <div style={{ color: "var(--ink-2)", fontSize: "1.05rem" }}>{body}</div>}</div>
            </article>
          ))}
        </div>
      </section>
      <section className="sec maroon cta-sec">
        <div className="wrap">
          <h2>Honest about <span className="fire-text">what’s real.</span></h2>
          <p className="lead" style={{ margin: "0 auto 28px" }}>Only the road geometry is observed. Posted limits and road attributes are assumed, the sample roads’ attributes are simulated, and ML labels are synthetic. No crash outcomes or field trial yet. Do not use for driving.</p>
          <div className="ctas">
            <Magnetic className="btn-fire" onClick={() => go("/authority/dashboard")}>Open the command centre <ArrowUpRight size={18} /></Magnetic>
            <a className="btn btn-line" href="/docs">API reference</a>
          </div>
        </div>
      </section>
    </main>
  );
}
