import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Radar } from "lucide-react";
import { gsap, Magnetic, reduced, finePointer } from "./motion";

const ROAD_A = "M240 900 C 360 840 640 830 780 790 C 900 755 760 720 620 712";
const ROAD_B = "M620 712 C 520 706 560 670 700 650 C 820 632 960 640 1010 600 C 1050 570 990 548 930 540";
const ROUTE = ROAD_A + " " + ROAD_B.replace(/^M620 712 /, "");
const LINES = ["See the danger.", "Before it happens."];

type Marker = { key: string; x: number; y: number; band: string; seg?: any };
const BAND_FILL: Record<string, string> = { Red: "#e74727", Amber: "#ffb52e", Green: "#2f9e6b" };

/** Illustrated ghat-road scene. The three bend markers show real values from the live analysis. */
export function Hero({ rows, go }: { rows: any[]; go: (p: string) => void }) {
  const root = useRef<HTMLElement>(null);
  const [tip, setTip] = useState<{ m: Marker; x: number; y: number } | null>(null);

  const markers: Marker[] = useMemo(() => {
    const top = [...rows].sort((a, b) => b.score - a.score)[0];
    const amber = rows.find((r) => r.band === "Amber" && r.severity !== "Straight");
    const green = rows.find((r) => r.band === "Green");
    return [
      { key: "a", x: 806, y: 776, band: "Red", seg: top },
      { key: "b", x: 548, y: 690, band: "Amber", seg: amber },
      { key: "c", x: 1006, y: 604, band: "Green", seg: green },
    ];
  }, [rows]);

  // Intro sequence, scroll parallax and pointer parallax.
  useLayoutEffect(() => {
    const el = root.current!;
    const ctx = gsap.context(() => {
      if (reduced()) return;
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.from(".sky-sun", { scale: 0.6, opacity: 0, duration: 1.4, transformOrigin: "50% 50%" })
        .from(".hill", { yPercent: 18, opacity: 0, duration: 1.2, stagger: 0.12 }, "<0.1")
        .from(".hero h1 .word", { yPercent: 115, duration: 1, stagger: 0.07 }, 0.35)
        .fromTo(".route-draw", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2.1, ease: "power2.inOut" }, 0.7)
        .from(".guardian", { y: 60, opacity: 0, duration: 1.3 }, 0.9)
        .from(".beam", { opacity: 0, duration: 1.2 }, 1.8)
        .from(".hero .lede, .hero .ctas, .hero .note", { y: 24, opacity: 0, duration: 0.8, stagger: 0.12 }, 1.1)
        .from(".marker", { scale: 0, opacity: 0, duration: 0.6, stagger: 0.18, transformOrigin: "50% 50%", ease: "back.out(2)" }, 2.1)
        .from(".scroll-cue", { opacity: 0, y: -10, duration: 0.6 }, 2.4);
      gsap.to(".beam", { rotate: -4, duration: 4, yoyo: true, repeat: -1, ease: "sine.inOut", svgOrigin: "1175 345" });

      const st = { trigger: el, start: "top top", end: "bottom top", scrub: true };
      [["#far", -40], ["#mid", -90], ["#near", -150], ["#mk", -150], ["#guard", -200], ["#sun", -20]].forEach(([id, y]) =>
        gsap.to(id as string, { y: y as number, ease: "none", scrollTrigger: st }));
      gsap.to(".hero-copy", { y: -120, opacity: 0, ease: "none", scrollTrigger: { ...st, end: "70% top" } });
    }, el);

    // Pointer parallax on the inner layer groups.
    let off = () => {};
    if (!reduced() && finePointer()) {
      const layers = [...el.querySelectorAll<SVGGElement>("[data-depth]")].map((g) => ({
        d: +g.dataset.depth!, x: gsap.quickTo(g, "x", { duration: 0.9, ease: "power3" }), y: gsap.quickTo(g, "y", { duration: 0.9, ease: "power3" }),
      }));
      const move = (e: PointerEvent) => {
        const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
        layers.forEach((l) => { l.x(-nx * 40 * l.d); l.y(-ny * 18 * l.d); });
      };
      el.addEventListener("pointermove", move);
      off = () => el.removeEventListener("pointermove", move);
    }
    return () => { off(); ctx.revert(); };
  }, []);

  const show = (m: Marker, e: React.SyntheticEvent) => {
    const r = (e.currentTarget as Element).getBoundingClientRect(), h = root.current!.getBoundingClientRect();
    setTip({ m, x: r.left + r.width / 2 - h.left, y: r.top - h.top });
  };

  return (
    <section className="hero" id="vision" ref={root} aria-labelledby="hero-title">
      <div className="scene" aria-hidden="true">
        <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
          <defs>
            <radialGradient id="sunG" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#fff4df" />
              <stop offset="0.35" stopColor="#ffd27a" />
              <stop offset="0.75" stopColor="#ffb52e" stopOpacity="0.85" />
              <stop offset="1" stopColor="#ffb52e" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="midG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ee8a4a" /><stop offset="1" stopColor="#c4532f" /></linearGradient>
            <linearGradient id="nearG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#962640" /><stop offset="1" stopColor="#5a1426" /></linearGradient>
            <linearGradient id="fireG" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#ffb52e" /><stop offset="0.5" stopColor="#ff7a2e" /><stop offset="1" stopColor="#e74727" /></linearGradient>
            <linearGradient id="capeG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#791b32" /><stop offset="1" stopColor="#2a0d14" /></linearGradient>
            <linearGradient id="armourG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffd27a" /><stop offset="1" stopColor="#e2741f" /></linearGradient>
            <linearGradient id="beamG" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff4df" stopOpacity="0.85" /><stop offset="1" stopColor="#ffd27a" stopOpacity="0" /></linearGradient>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          </defs>

          {/* Sun, set behind the guardian's head */}
          <g id="sun"><g data-depth="0.15"><circle className="sky-sun" cx="1296" cy="318" r="210" fill="url(#sunG)" /></g></g>

          {/* Far Sahyadri ridge with a hill fort */}
          <g id="far"><g data-depth="0.3" className="hill">
            <path d="M0 520 C 120 470 220 440 330 470 C 420 495 470 430 560 420 C 650 410 700 470 800 455 C 900 440 960 380 1060 390 C 1160 400 1220 460 1330 440 C 1430 420 1520 450 1600 430 L1600 900 L0 900 Z" fill="#f6c08e" />
            <path d="M988 394 v-20 h9 v-7 h7 v7 h11 v-7 h7 v7 h11 v-7 h7 v7 h9 v-13 h16 v13 h9 v-7 h7 v7 h11 v-7 h7 v7 h9 v20 Z" fill="#dc9360" />
            <path d="M160 470 l16 -10 l16 10 Z M190 466 l12 -8 l12 8 Z" fill="#eaa877" />
          </g></g>

          {/* Mid hills */}
          <g id="mid"><g data-depth="0.5" className="hill">
            <path d="M0 600 C 150 540 260 560 380 590 C 520 625 600 540 720 530 C 840 520 900 590 1020 580 C 1140 570 1230 500 1360 520 C 1460 535 1530 570 1600 560 L1600 900 L0 900 Z" fill="url(#midG)" />
          </g></g>

          {/* Near ridge, ground and the ghat road */}
          <g id="near"><g data-depth="0.8" className="hill">
            <path d="M0 700 C 160 660 300 690 420 710 C 560 735 700 650 860 660 C 1000 670 1080 720 1200 700 C 1290 685 1330 640 1400 650 C 1480 660 1540 700 1600 690 L1600 900 L0 900 Z" fill="url(#nearG)" />
            <path d="M0 800 C 300 770 600 810 900 790 C 1200 770 1400 800 1600 780 L1600 900 L0 900 Z" fill="#261b1a" />
            {/* asphalt */}
            <path className="route-path" d={ROAD_B} stroke="#3b2a28" strokeWidth="22" />
            <path className="route-path" d={ROAD_A} stroke="#3b2a28" strokeWidth="46" />
            <path className="route-path" d={ROAD_B} stroke="#fff4df" strokeWidth="1.6" strokeDasharray="8 9" opacity="0.7" />
            <path className="route-path" d={ROAD_A} stroke="#fff4df" strokeWidth="3" strokeDasharray="18 16" opacity="0.75" />
            {/* the intelligence route */}
            <path className="route-path route-draw" d={ROUTE} stroke="url(#fireG)" strokeWidth="5" pathLength={1} strokeDasharray="1" filter="url(#glow)" />
            {/* Indian milestones */}
            {[[420, 872, 1], [706, 822, 0.8], [602, 726, 0.55]].map(([x, y, s]) => (
              <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
                <path d="M-10 0 v-20 a10 10 0 0 1 20 0 v20 Z" fill="#fff4df" />
                <path d="M-10 -20 a10 10 0 0 1 20 0 v3 h-20 Z" fill="#ffb52e" />
              </g>
            ))}
            {/* chevron board at the hairpin */}
            <g transform="translate(872 742)">
              <rect x="-1.5" y="0" width="3" height="26" fill="#1a1110" />
              <rect x="-22" y="-16" width="44" height="18" rx="2" fill="#ffb52e" />
              <path d="M-14 -13 l6 6 l-6 6 M-3 -13 l6 6 l-6 6 M8 -13 l6 6 l-6 6" stroke="#1a1110" strokeWidth="3" fill="none" />
            </g>
          </g></g>

          {/* The guardian, silhouetted against the sun, lighting the dangerous bend */}
          <g id="guard"><g data-depth="1.1">
            <g className="guardian" transform="translate(1300 692)">
              <path className="beam" d="M-125 -347 L-560 72 L-410 120 Z" fill="url(#beamG)" style={{ mixBlendMode: "screen" }} />
              <path d="M70 -440 L70 6" stroke="#1a1110" strokeWidth="7" strokeLinecap="round" />
              <path d="M73 -438 L128 -420 L73 -400 Z" fill="#e74727" />
              <path d="M-66 -330 C -112 -250 -138 -120 -168 6 L 140 6 C 128 -100 112 -230 66 -330 Z" fill="url(#capeG)" />
              <path d="M66 -330 C 120 -260 170 -120 214 -14 C 180 -30 160 -4 140 6 Z" fill="#5a1426" />
              <path d="M-50 -330 L 46 -330 L 36 -176 L -42 -176 Z" fill="url(#armourG)" />
              <path d="M-50 -330 L 46 -330 L -20 -176 L -42 -176 Z" fill="#174d42" opacity="0.9" />
              <path d="M-24 -268 Q -2 -290 20 -268 Q -2 -246 -24 -268 Z" fill="#fff4df" />
              <circle cx="-2" cy="-268" r="6.5" fill="#e74727" />
              <rect x="-44" y="-184" width="82" height="14" rx="3" fill="#261b1a" />
              <rect x="-8" y="-186" width="14" height="18" rx="3" fill="#ffb52e" />
              <circle cx="-58" cy="-322" r="22" fill="#c9662e" />
              <circle cx="54" cy="-322" r="22" fill="#c9662e" />
              <path d="M-62 -322 L -98 -352 L -126 -386" stroke="#c9662e" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <path d="M54 -322 L 66 -270 L 70 -240" stroke="#c9662e" strokeWidth="18" strokeLinecap="round" fill="none" />
              {/* lantern */}
              <path d="M-126 -386 L -126 -366" stroke="#261b1a" strokeWidth="3" />
              <path d="M-140 -366 h28 l-4 34 h-20 Z" fill="#261b1a" />
              <circle cx="-126" cy="-348" r="9" fill="#fff4df" filter="url(#glow)" />
              {/* head with pagdi and the glowing band of sight */}
              <rect x="-10" y="-352" width="18" height="22" rx="6" fill="#8a4128" />
              <circle cx="-2" cy="-372" r="25" fill="#9a4b2e" />
              <path d="M-30 -376 C -36 -420 34 -424 30 -378 C 18 -398 -16 -400 -30 -376 Z" fill="#e74727" />
              <path d="M-28 -388 C -8 -404 14 -404 28 -390" stroke="#ffb52e" strokeWidth="5" fill="none" strokeLinecap="round" />
              <path d="M-26 -398 C -6 -414 16 -412 26 -400" stroke="#ffd27a" strokeWidth="3" fill="none" strokeLinecap="round" />
              <path d="M4 -420 C 10 -446 26 -452 34 -446 C 22 -440 14 -432 10 -418 Z" fill="#fff4df" />
              <rect x="-27" y="-379" width="44" height="6" rx="3" fill="#fff4df" filter="url(#glow)" />
            </g>
          </g></g>
        </svg>
      </div>

      {/* Interactive bend markers (positioned over the illustration) */}
      <div className="scene" style={{ zIndex: 5, pointerEvents: "none" }}>
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
        <g id="mk"><g data-depth="0.8" style={{ pointerEvents: "auto" }}>
          {markers.map((m) => (
            <g key={m.key} className="marker" transform={`translate(${m.x} ${m.y})`} tabIndex={0} role="button"
              aria-label={m.seg ? `${m.band} bend ${m.seg.id}: score ${m.seg.score}, wet advisory ${m.seg.wet} km/h` : m.band + " bend"}
              onMouseEnter={(e) => show(m, e)} onFocus={(e) => show(m, e)} onMouseLeave={() => setTip(null)} onBlur={() => setTip(null)}
              onClick={() => m.seg && go("/authority/segments/" + m.seg.id)}>
              <circle className="halo" r="14" fill="none" stroke={BAND_FILL[m.band]} strokeWidth="3" />
              <circle r="11" fill={BAND_FILL[m.band]} stroke="#fff4df" strokeWidth="3" />
              {m.band === "Red" && <path d="M0 -5 v6 M0 4 v1" stroke="#fff4df" strokeWidth="2.6" strokeLinecap="round" />}
            </g>
          ))}
        </g></g>
      </svg>
      </div>
      {tip && (
        <div className="marker-tip" style={{ left: tip.x, top: tip.y }} role="status">
          {tip.m.seg ? (
            <>
              <b>{tip.m.band} · {tip.m.seg.id}</b> · {tip.m.seg.severity}
              <br />Risk {tip.m.seg.score} · wet {tip.m.seg.wet} km/h · dry {tip.m.seg.dry} km/h
              <br /><span style={{ opacity: 0.7 }}>Live analysis · click to inspect</span>
            </>
          ) : "Loading live analysis…"}
        </div>
      )}

      <div className="hero-copy">
        <span className="kicker"><Radar size={14} /> Road-safety intelligence · Pune ghats</span>
        <h1 id="hero-title" aria-label="See the danger. Before it happens.">
          {LINES.map((l) => (
            <span className="line" key={l} aria-hidden="true">
              {l.split(" ").map((w, i) => <span className="word" key={i}>{w}</span>)}
            </span>
          ))}
        </h1>
        <p className="lede">Every road tells a story. Every turn carries a possibility. Divya Drishti transforms road intelligence into proactive protection.</p>
        <div className="ctas">
          <Magnetic className="btn-fire" onClick={() => go("/intelligence/model")}>Explore Intelligence <ArrowUpRight size={18} /></Magnetic>
          <Magnetic className="btn-line" onClick={() => go("/authority/dashboard")}>Experience the Platform</Magnetic>
        </div>
        <p className="note">Illustration. Bend markers carry live values from real OSRM geometry with simulated road attributes. Research prototype — not for driving.</p>
      </div>
      <button className="scroll-cue" onClick={() => document.getElementById("what")?.scrollIntoView({ behavior: "smooth" })} aria-label="Scroll to the story">
        <i aria-hidden="true" /> Scroll
      </button>
    </section>
  );
}
