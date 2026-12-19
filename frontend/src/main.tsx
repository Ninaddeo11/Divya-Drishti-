import React, { useState, useMemo, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Camera } from "./Camera";
import {
  Radar,
  ArrowUpRight,
  MapPin,
  CloudRain,
  LocateFixed,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { Driver, get } from "./Driver";
import { RoadMap, colors } from "./Map";
import "./index.css";

function Bars({ data, scale = 1 }) {
  return Object.entries(data).map(([k, v]: any) => (
    <div className="bar" key={k}>
      <span>{k}</span>
      <div>
        <i style={{ width: v * scale + "%" }} />
      </div>
      <b>{scale === 1 ? v : Math.round(v * 100) + "%"}</b>
    </div>
  ));
}
function Details({ x, go }) {
  const p = x.prediction;
  return (
    <section className="panel details">
      <div className="flex justify-between">
        <label>Segment / {x.id}</label>
        <b style={{ color: colors[x.band] }}>
          {x.band} · {x.score}
        </b>
      </div>
      <h2>
        {x.severity} {x.severity === "Straight" ? "section" : "curve"}
      </h2>
      <p>
        {x.road} · {x.road_class}
      </p>
      <div className="pair">
        {[
          ["Radius", x.radius === 10000 ? "∞" : x.radius + " m"],
          ["Gradient", x.grade + "%"],
          ["Dry advisory", x.dry + " km/h"],
          ["Wet advisory", x.wet + " km/h"],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <p>
        Assumed limit {x.posted} km/h · Turn {x.deflection}°
      </p>
      <button className="gold" onClick={() => go("/driver/advisor")}>
        Simulate approach ↗
      </button>
      <hr />
      <label>Engineering review</label>
      {x.actions.map((a) => (
        <p key={a}>• {a}</p>
      ))}
      <hr />
      <label>Risk components / 100</label>
      <Bars data={x.components} />
      <hr />
      <label>XGBoost · DD-1 · Synthetic</label>
      <h2>{p.label} proxy risk</h2>
      <Bars data={p.probabilities} scale={100} />
      <p>SHAP · class margin</p>
      {p.contributors.map(([k, v]) => (
        <div className="flex justify-between" key={k}>
          {k}
          <b>{v.toFixed(2)}</b>
        </div>
      ))}
    </section>
  );
}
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
    [model, M] = useState<any>();
  const go = (s) => {
    if (s.startsWith("/driver") && x) I(x.id);
    history.pushState({}, "", s);
    P(s);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    window.onpopstate = () => {
      P(location.pathname);
      I(location.pathname.split("/")[3] || "");
    };
    Promise.all([get("ml/model-info"), get("ml/metrics")])
      .then(([m, s]) => M({ ...m, ...s[m.model] }))
      .catch(() => E("Model unavailable"));
  }, []);
  const q = new URLSearchParams({ scenario, vehicle });
  useEffect(() => {
    let active = true;
    get("segments?" + q)
      .then((r) => {
        if (active) {
          U(r);
          E("");
        }
      })
      .catch(() => E("Cannot load segments. Check the API and database."));
    return () => {
      active = false;
    };
  }, [scenario, vehicle]);
  const roads = Array.from(new Set<string>(data.map((x) => x.road)));
  const current = road || data.find((x) => x.id === id)?.road || roads[0];
  const rows = useMemo(
    () =>
      data.filter(
        (x) =>
          x.road === current &&
          (!band || x.band === band) &&
          (!category || x.road_class === category),
      ),
    [data, current, band, category],
  );
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  const x = rows.find((x) => x.id === id) || sorted[0];
  const pick = (k) => {
    I(k);
    F(true);
    go("/authority/segments/" + k);
  };
  const select = (title, value, values, change) => (
    <select
      aria-label={title}
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      {values.map((k) => (
        <option key={k} value={k}>
          {k || title}
        </option>
      ))}
    </select>
  );
  const home = path === "/",
    driver = path.startsWith("/driver"),
    ml = path.startsWith("/intelligence"),
    report = path.endsWith("reports");
  const map = x && (
    <RoadMap rows={rows} selected={x} pick={pick} focus={focus} />
  );
  const table = (
    <section className="panel list">
      <label>
        {path.endsWith("interventions")
          ? "Interventions"
          : "Top 10 · " + current}
      </label>
      {sorted
        .slice(0, path.endsWith("interventions") ? rows.length : 10)
        .map((r, i) => (
          <button key={r.id} onClick={() => pick(r.id)}>
            <span>
              {i + 1}.　{r.id}
            </span>
            <b style={{ color: colors[r.band] }}>
              {r.score} {r.band}
            </b>
            <span>ML · {r.prediction.label}</span>
            <span>{r.actions[0]}</span>
          </button>
        ))}
    </section>
  );
  return (
    <>
      <header>
        <button className="brand" onClick={() => go("/")}>
          <Radar size={34} /> DIVYA DRISHTI
        </button>
        <nav>
          {[
            ["Authority", "/authority/dashboard"],
            ["Driver", "/driver/advisor"],
            ["Camera", "/camera"],
            ["Intelligence", "/intelligence/model"],
            ["Reports", "/authority/reports"],
            ["About", "/about"],
          ].map(([k, v]) => (
            <button
              className={
                path.split("/")[1] === v.split("/")[1] &&
                (!report || k === "Reports")
                  ? "active"
                  : ""
              }
              key={k}
              onClick={() => go(v)}
            >
              {k}
            </button>
          ))}
        </nav>
        <small>●　LOCAL DEMO</small>
      </header>
      <main>
        {error && <p>{error}</p>}
        {path === "/camera" ? (
          <Camera />
        ) : !data.length ? (
          "Loading corridor data…"
        ) : home ? (
          <div className="hero">
            <article>
              <label>Road safety intelligence　 /　 Pune, India</label>
              <h1>
                See the Danger
                <br />
                <em>Before It Happens.</em>
              </h1>
              <p>
                Inspect a bend, compare wet and dry advisory speeds, then follow
                the same stretch from the driver’s seat.
              </p>
              <button
                className="gold"
                onClick={() => go("/authority/dashboard")}
              >
                Explore risk map <ArrowUpRight size={18} />
              </button>{" "}
              <button onClick={() => go("/driver/advisor")}>
                Driver simulator
              </button>
              <button onClick={() => go("/camera")}>Road camera</button>
            </article>
            {map}
          </div>
        ) : path === "/about" ? (
          <section className="panel">
            <h1>Divya Drishti</h1>
            <p>
              Foresight for rural roads. Two views share one centreline and one
              physics calculation. Every 100 m, the smallest locally smoothed
              radius informs a prototype speed capped at a simulated posted
              limit.
            </p>
            <p>
              Risk weights · Curve 35%, gradient 10%, width and class 10%,
              exposure 15%, simulated black spots 20%, environment 10%. Green
              below 30, amber below 55, red from 55.
            </p>
            <p>
              Only mapped geometry is observed. No crash outcomes or field
              calibration. Do not use for driving.
            </p>
            <a href="/docs">API reference ↗</a>
          </section>
        ) : (
          <>
            <div className="notice">
              Research demo · Road attributes and black spots are simulated.
              Follow posted signs and actual conditions. Do not use for driving.
            </div>
            <div className="toolbar">
              <MapPin size={18} />
              {select("Corridor", current, roads, (v) => {
                O(v);
                I("");
                F(false);
                T("Manual simulation");
                B("");
                C("");
              })}
              {select(
                "All classes",
                category,
                ["", "Rural", "State highway"],
                C,
              )}
              {select("All risk", band, ["", "Green", "Amber", "Red"], B)}
              <CloudRain size={19} />
              {select(
                "Weather",
                scenario,
                ["Dry day", "Wet day", "Dry night", "Wet night"],
                (v) => {
                  W(v);
                  T("Manual simulation");
                },
              )}
              {select(
                "Vehicle",
                vehicle,
                ["Car", "Bus", "Heavy", "Two-wheeler"],
                V,
              )}
              <button
                onClick={async () => {
                  try {
                    const r = await get(
                      "weather/current?road=" + encodeURIComponent(current),
                    );
                    W(r.scenario);
                    T(r.source + " · " + r.values.rain + " mm");
                  } catch {
                    T("Unavailable");
                  }
                }}
              >
                Get weather
              </button>
              <small>{weather}</small>
            </div>
            {!x ? (
              <p>No segments match. Clear a filter.</p>
            ) : driver ? (
              <div className="grid2">
                <Driver
                  key={x.id + vehicle + scenario}
                  row={x}
                  rows={data}
                  vehicle={vehicle}
                  scenario={scenario}
                />
                {map}
              </div>
            ) : report ? (
              <section className="panel">
                <h1>Corridor reports</h1>
                <p>
                  {current} · {rows.length} segments · {scenario} · {vehicle}
                </p>
                {["csv", "geojson", "pdf"].map((k) => (
                  <a
                    className="download"
                    key={k}
                    download={"segments." + k}
                    href={
                      "/api/v1/reports/export/" +
                      k +
                      "?" +
                      new URLSearchParams({
                        road: current,
                        band,
                        category,
                        scenario,
                        vehicle,
                      })
                    }
                  >
                    ↓ {k.toUpperCase()}
                  </a>
                ))}
              </section>
            ) : ml ? (
              <div className="grid2">
                <section className="panel">
                  <label>DD-1 / Synthetic holdout</label>
                  <h1>XGBoost</h1>
                  {model && (
                    <>
                      <h2>
                        {(model.report.accuracy * 100).toFixed(1)}% accuracy ·{" "}
                        {model.report["macro avg"]["f1-score"].toFixed(3)} macro
                        F1
                      </h2>
                      <p>
                        960 synthetic test cases. No measured crash
                        probabilities.
                      </p>
                      <hr />
                      <label>Global feature importance · gain</label>
                      <ResponsiveContainer width="100%" height={360}>
                        <BarChart
                          layout="vertical"
                          data={Object.entries(model.importance)
                            .sort((a: any, b: any) => b[1] - a[1])
                            .slice(0, 10)
                            .map(([name, value]) => ({ name, value }))}
                        >
                          <XAxis type="number" />
                          <YAxis
                            type="category"
                            dataKey="name"
                            width={125}
                            stroke="#abc"
                          />
                          <Tooltip />
                          <Bar dataKey="value" fill="#38bdf8" />
                        </BarChart>
                      </ResponsiveContainer>
                    </>
                  )}
                  {table}
                </section>
                <Details x={x} go={go} />
              </div>
            ) : (
              <>
                <div className="stats">
                  {[
                    ["Segments", rows.length],
                    ...Object.keys(colors).map((k) => [
                      k,
                      rows.filter((r) => r.band === k).length,
                    ]),
                    [
                      "Mean risk",
                      (
                        rows.reduce((s, r) => s + r.score, 0) / rows.length
                      ).toFixed(1),
                    ],
                    [
                      "ML critical",
                      rows.filter((r) => r.prediction.label === "Critical")
                        .length,
                    ],
                  ].map(([k, v]) => (
                    <div key={k}>
                      {k}
                      <strong style={{ color: colors[k] }}>{v}</strong>
                    </div>
                  ))}
                </div>
                <div className="grid2">
                  <div>
                    <div className="heading">
                      <h2>
                        Risk map <small> / Pune district</small>
                      </h2>
                      <button onClick={() => F(false)}>
                        <LocateFixed size={15} /> Fit route
                      </button>
                    </div>
                    {map}
                    <div className="heading">
                      <small>
                        Highest individual score ·{" "}
                        {[...data].sort((a, b) => b.score - a.score)[0].road}
                      </small>
                      <button
                        onClick={() =>
                          go(
                            path.endsWith("interventions")
                              ? "/authority/dashboard"
                              : "/authority/interventions",
                          )
                        }
                      >
                        {path.endsWith("interventions")
                          ? "Top 10"
                          : "All interventions"}{" "}
                        ↗
                      </button>
                    </div>
                    {table}
                  </div>
                  <Details x={x} go={go} />
                </div>
              </>
            )}
          </>
        )}
        <footer>
          © OpenStreetMap contributors · Cached OSRM geometry · Simulated road
          attributes and black spots · Synthetic ML
          <br />
          Prototype only. Follow posted limits, signs and actual conditions. Do
          not use for driving.
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
