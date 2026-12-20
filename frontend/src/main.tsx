import React, { useState, useMemo, useEffect, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/inter";
import { MapPin, CloudRain, LocateFixed, Menu, X, TriangleAlert, Download } from "lucide-react";
import { Driver, get } from "./Driver";
import { colors } from "./colors";
import { Home } from "./Home";
import { About } from "./About";
import { CursorLight } from "./motion";
import "./index.css";

const RoadMap = lazy(() => import("./Map").then((m) => ({ default: m.RoadMap })));
const Camera = lazy(() => import("./Camera").then((m) => ({ default: m.Camera })));
const Intel = lazy(() => import("./Intel").then((m) => ({ default: m.Intel })));
const RouteGuide = lazy(() => import("./Route").then((m) => ({ default: m.RouteGuide })));

function Logo() {
  return (
    <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="#261b1a" />
      <path d="M5 21c4-6.5 9-9.5 15-9.5S31 14.5 35 21c-4 6.5-9 9.5-15 9.5S9 27.5 5 21Z" fill="none" stroke="#ffb52e" strokeWidth="2.4" />
      <circle cx="20" cy="21" r="5.5" fill="#e74727" />
      <circle cx="20" cy="21" r="2" fill="#fff4df" />
    </svg>
  );
}

function Bars({ data, scale = 1 }: any) {
  return Object.entries(data).map(([k, v]: any) => (
    <div className="bar" key={k}>
      <span>{k}</span>
      <div><i style={{ width: Math.min(100, v * scale) + "%" }} /></div>
      <b>{scale === 1 ? v : Math.round(v * 100) + "%"}</b>
    </div>
  ));
}

function Details({ x, go }) {
  const p = x.prediction;
  return (
    <section className="panel details">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <label>Segment / {x.id}</label>
        <span className={"band " + x.band}>{x.band} · {x.score}</span>
      </div>
      <h2>{x.severity} {x.severity === "Straight" ? "section" : "curve"}</h2>
      <p>{x.road} · {x.road_class}</p>
      <div className="pair">
        {[
          ["Radius", x.radius === 10000 ? "∞" : x.radius + " m"],
          ["Gradient", x.grade + "%"],
          ["Dry advisory", x.dry + " km/h"],
          ["Wet advisory", x.wet + " km/h"],
        ].map(([k, v]) => <div key={k}>{k}<strong>{v}</strong></div>)}
      </div>
      <p>Assumed limit {x.posted} km/h · Turn {x.deflection}°</p>
      <button className="gold" onClick={() => go("/driver/advisor")}>Simulate approach ↗</button>
      <hr />
      <label>Engineering review</label>
      {x.actions.map((a) => <p key={a} style={{ margin: "8px 0" }}>• {a}</p>)}
      <hr />
      <label>Risk components / 100</label>
      <Bars data={x.components} />
      <hr />
      <label>XGBoost · DD-1 · Synthetic</label>
      <h2>{p.label} proxy risk</h2>
      <Bars data={p.probabilities} scale={100} />
      <p style={{ marginTop: 12 }}>SHAP · class margin</p>
      {p.contributors.map(([k, v]) => (
        <div className="spot" key={k}><span>{k}</span><b>{v.toFixed(2)}</b></div>
      ))}
    </section>
  );
}

const HEADS: Record<string, [string, string, string]> = {
  authority: ["Authority", "Command Centre", "Rank every 100 m of the corridor, find the dangerous bends and act on them."],
  interventions: ["Authority", "Interventions", "Engineering review actions for every segment, highest risk first."],
  driver: ["Driver", "Driver Advisor", "Understand the bend before you reach it: advisory speed, staged warnings and voice."],
  camera: ["Camera", "Road Camera", "On-device object detection on a dashcam sample or your own camera. No frames are uploaded."],
  intelligence: ["Intelligence", "Intelligence Engine", "How a bend is judged: transparent physics, a weighted score and an explainable model."],
  reports: ["Reports", "Corridor Reports", "Summaries and exports for the current corridor, weather and vehicle."],
};

const NAV: [string, string][] = [
  ["Authority", "/authority/dashboard"],
  ["Driver", "/driver/advisor"],
  ["Camera", "/camera"],
  ["Intelligence", "/intelligence/model"],
  ["Reports", "/authority/reports"],
  ["About", "/about"],
];

function App() {
  const [path, P] = useState(location.pathname),
    [data, U] = useState<any[]>([]),
    [road, O] = useState(""),
    [scenario, W] = useState("Wet night"),
    [vehicle, V] = useState("Car"),
    [id, I] = useState(path.split("/")[3] || ""),
    [band, B] = useState(""),
    [category, C] = useState(""),
    [focus, F] = useState(false),
    [weather, T] = useState("Manual simulation"),
    [error, E] = useState(""),
    [model, M] = useState<any>(),
    [menu, setMenu] = useState(false),
    [scrolled, setScrolled] = useState(false),
    [under, setUnder] = useState(false);
  const go = (s) => {
    if (s.startsWith("/driver") && x) I(x.id);
    history.pushState({}, "", s);
    P(s);
    setMenu(false);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    window.onpopstate = () => {
      P(location.pathname);
      I(location.pathname.split("/")[3] || "");
    };
    const onScroll = () => {
      setScrolled(scrollY > 30);
      const el = document.elementFromPoint(innerWidth / 2, 80);
      setUnder(!!el?.closest(".dark, .maroon, .forest, footer.foot"));
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    Promise.all([get("ml/model-info"), get("ml/metrics")])
      .then(([m, s]) => M({ ...m, ...s[m.model] }))
      .catch(() => E("Model unavailable"));
    return () => removeEventListener("scroll", onScroll);
  }, []);
  const q = new URLSearchParams({ scenario, vehicle });
  useEffect(() => {
    let active = true;
    get("segments?" + q)
      .then((r) => { if (active) { U(r); E(""); } })
      .catch(() => E("Cannot load segments. Check the API and database."));
    return () => { active = false; };
  }, [scenario, vehicle]);
  const roads = Array.from(new Set<string>(data.map((x) => x.road)));
  const current = road || data.find((x) => x.id === id)?.road || roads[0];
  const rows = useMemo(
    () => data.filter((x) => x.road === current && (!band || x.band === band) && (!category || x.road_class === category)),
    [data, current, band, category],
  );
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  const x = rows.find((x) => x.id === id) || sorted[0];
  const pick = (k) => { I(k); F(true); go("/authority/segments/" + k); };
  const select = (title, value, values, change) => (
    <select aria-label={title} value={value} onChange={(e) => change(e.target.value)}>
      {values.map((k) => <option key={k} value={k}>{k || title}</option>)}
    </select>
  );
  const home = path === "/",
    about = path === "/about",
    camera = path === "/camera",
    driver = path.startsWith("/driver"),
    ml = path.startsWith("/intelligence"),
    report = path.endsWith("reports"),
    interventions = path.endsWith("interventions");
  const light = home || about;
  useEffect(() => { document.body.classList.toggle("module", !light); setUnder(false); }, [light, path]);
  useEffect(() => {
    document.title = (home ? "" : (NAV.find(([, v]) => v.split("/")[1] === path.split("/")[1] && (!report || v.endsWith("reports")))?.[0] || "Divya Drishti") + " · ") + "Divya Drishti";
  }, [path]);
  const head = HEADS[camera ? "camera" : driver ? "driver" : ml ? "intelligence" : report ? "reports" : interventions ? "interventions" : "authority"];
  const map = x && (
    <Suspense fallback={<div className="map" aria-busy="true" />}>
      <RoadMap rows={rows} selected={x} pick={pick} focus={focus} />
    </Suspense>
  );
  const table = (
    <section className="panel list">
      <label>{interventions ? "Interventions" : "Top 10 · " + current}</label>
      {sorted.slice(0, interventions ? rows.length : 10).map((r, i) => (
        <button key={r.id} onClick={() => pick(r.id)}>
          <span>{i + 1}. {r.id}</span>
          <span className={"band " + r.band}>{r.score} {r.band}</span>
          <span>ML · {r.prediction.label}</span>
          <span>{r.actions[0]}</span>
        </button>
      ))}
    </section>
  );
  const counts = ["Green", "Amber", "Red"].map((k) => [k, rows.filter((r) => r.band === k).length] as [string, number]);
  const distribution = (
    <>
      <div className="mini-bands" aria-hidden="true">
        {counts.map(([k, n]) => <i key={k} style={{ flexGrow: n, background: colors[k] }} />)}
      </div>
      {counts.map(([k, n]) => (
        <div className="spot" key={k}><span className={"band " + k}>{k}</span><b>{n} · {rows.length ? Math.round((n / rows.length) * 100) : 0}%</b></div>
      ))}
    </>
  );
  const spots = [...rows].sort((a, b) => a.distance - b.distance).slice(0, 5);

  let body: React.ReactNode;
  if (home) body = <Home rows={data} go={go} />;
  else if (about) body = <About go={go} />;
  else
    body = (
      <>
        <section className="module-head">
          <div className="wrap">
            <span className="kicker">{head[0]}</span>
            <h1>{head[1]}</h1>
            <p>{head[2]}</p>
          </div>
        </section>
        <main className="workspace" id="main">
          {error && <p role="alert" className="notice">{error}</p>}
          {camera ? (
            <Suspense fallback={<p aria-busy="true">Loading camera…</p>}><Camera /></Suspense>
          ) : !data.length ? (
            <p aria-busy="true">Loading corridor data…</p>
          ) : (
            <>
              <div className="notice"><TriangleAlert size={16} aria-hidden="true" style={{ flex: "none" }} /> Research demo · Road attributes and black spots are simulated. Follow posted signs and actual conditions. Do not use for driving.</div>
              <div className="toolbar">
                <MapPin size={18} aria-hidden="true" />
                {select("Corridor", current, roads, (v) => { O(v); I(""); F(false); T("Manual simulation"); B(""); C(""); })}
                {select("All classes", category, ["", "Rural", "State highway"], C)}
                {select("All risk", band, ["", "Green", "Amber", "Red"], B)}
                <CloudRain size={19} aria-hidden="true" />
                {select("Weather", scenario, ["Dry day", "Wet day", "Dry night", "Wet night"], (v) => { W(v); T("Manual simulation"); })}
                {select("Vehicle", vehicle, ["Car", "Bus", "Heavy", "Two-wheeler"], V)}
                <button
                  onClick={async () => {
                    try {
                      const r = await get("weather/current?road=" + encodeURIComponent(current));
                      W(r.scenario);
                      T(r.source + " · " + r.values.rain + " mm");
                    } catch { T("Unavailable"); }
                  }}
                >Get weather</button>
                <small>{weather}</small>
              </div>
              {!x ? (
                <p>No segments match. Clear a filter.</p>
              ) : driver ? (
                <>
                <div className="grid2">
                  <Driver key={x.id + vehicle + scenario} row={x} rows={data} vehicle={vehicle} scenario={scenario} />
                  {map}
                </div>
                <Suspense fallback={<p aria-busy="true">Loading route guidance…</p>}>
                  <RouteGuide scenario={scenario} vehicle={vehicle} />
                </Suspense>
                </>
              ) : report ? (
                <>
                  <section className="panel">
                    <label>Corridor summary</label>
                    <h2>{current}</h2>
                    <p>{current} · {rows.length} segments · {scenario} · {vehicle}</p>
                    {distribution}
                    <div className="downloads">
                      {[["csv", "Spreadsheet-ready rows"], ["geojson", "For QGIS or any web map"], ["pdf", "Printable list for site visits"]].map(([k, d]) => (
                        <div className="download-card" key={k}>
                          <h3>{k.toUpperCase()}</h3>
                          <p>{d}</p>
                          <a className="download" download={"segments." + k}
                            href={"/api/v1/reports/export/" + k + "?" + new URLSearchParams({ road: current, band, category, scenario, vehicle })}>
                            <Download size={16} aria-hidden="true" /> {k.toUpperCase()}
                          </a>
                        </div>
                      ))}
                    </div>
                  </section>
                  <div className="grid3">
                    {sorted.slice(0, 3).map((r) => (
                      <section className="panel" key={r.id}>
                        <label>Highest risk · {r.id}</label>
                        <h2>{r.severity}</h2>
                        <p><span className={"band " + r.band}>{r.band} · {r.score}</span></p>
                        <p>Wet {r.wet} km/h · dry {r.dry} km/h · {r.actions[0]}</p>
                      </section>
                    ))}
                  </div>
                </>
              ) : ml ? (
                <div className="grid2">
                  <Suspense fallback={<section className="panel" aria-busy="true">Loading model…</section>}>
                    <Intel model={model} table={table} />
                  </Suspense>
                  <Details x={x} go={go} />
                </div>
              ) : (
                <>
                  <div className="stats">
                    {[
                      ["Segments", rows.length],
                      ...counts,
                      ["Mean risk", (rows.reduce((s, r) => s + r.score, 0) / rows.length).toFixed(1)],
                      ["ML critical", rows.filter((r) => r.prediction.label === "Critical").length],
                    ].map(([k, v]) => (
                      <div key={k}>{k}<strong style={{ color: colors[k] }}>{v}</strong></div>
                    ))}
                  </div>
                  <div className="grid2">
                    <div>
                      <div className="heading">
                        <h2>Risk map <small> / Pune district</small></h2>
                        <button onClick={() => F(false)}><LocateFixed size={15} aria-hidden="true" /> Fit route</button>
                      </div>
                      {map}
                      <div className="heading" style={{ marginTop: 14 }}>
                        <small style={{ color: "var(--on-night-3)" }}>Highest individual score · {[...data].sort((a, b) => b.score - a.score)[0].road}</small>
                        <button onClick={() => go(interventions ? "/authority/dashboard" : "/authority/interventions")}>
                          {interventions ? "Top 10" : "All interventions"} ↗
                        </button>
                      </div>
                      {table}
                      <div className="grid3">
                        <section className="panel">
                          <label>Risk distribution</label>
                          {distribution}
                        </section>
                        <section className="panel span2">
                          <label>Nearest simulated black spots</label>
                          {spots.map((r) => (
                            <div className="spot" key={r.id}>
                              <span><b>{r.id}</b> · {r.severity}</span>
                              <span>{r.distance} m · <span className={"band " + r.band}>{r.score}</span></span>
                            </div>
                          ))}
                        </section>
                      </div>
                    </div>
                    <Details x={x} go={go} />
                  </div>
                </>
              )}
            </>
          )}
        </main>
      </>
    );

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <CursorLight />
      <header className={"top" + (scrolled || menu ? " scrolled" : "") + (light && !under ? "" : " on-dark")}>
        <div className="hbar">
          <button className="brand" onClick={() => go("/")} aria-label="Divya Drishti home"><Logo /> DIVYA DRISHTI</button>
          <button className="menu-btn" aria-expanded={menu} aria-controls="main-nav" onClick={() => setMenu(!menu)}>
            {menu ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />} Menu
          </button>
          <nav id="main-nav" className={"main" + (menu ? " open" : "")} aria-label="Main">
            {NAV.map(([k, v]) => {
              const on = report ? k === "Reports" : k !== "Reports" && path.split("/")[1] === v.split("/")[1];
              return (
                <button key={k} className={on ? "active" : ""} aria-current={on ? "page" : undefined} onClick={() => go(v)}>{k}</button>
              );
            })}
          </nav>
          <span className="status-pill">● Local demo</span>
        </div>
      </header>
      {body}
      <footer className="foot">
        <div className="wrap">
          <div className="big">Divya<br /><span className="fire-text">Drishti</span></div>
          <p>
            © OpenStreetMap contributors · Cached OSRM geometry · Simulated road attributes and black spots · Synthetic ML
            <br />Prototype only. Follow posted limits, signs and actual conditions. Do not use for driving. <a href="/docs">API reference ↗</a>
          </p>
        </div>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
// Installable app: offline shell and cached vision models (production builds only).
if (import.meta.env.PROD && "serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
