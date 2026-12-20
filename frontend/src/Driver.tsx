import React, { useState, useEffect, useRef } from "react";
export async function get(path: string, body?: any) {
  const r = await fetch(
    "/api/v1/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!r.ok) throw Error("Request failed " + r.status);
  return r.json();
}
export function Driver({ row, rows, vehicle, scenario, matching = true }) {
  const [speed, S] = useState(75),
    [distance, D] = useState(240),
    [run, R] = useState(false),
    [alert, A] = useState<any>({}),
    [lang, L] = useState("en-IN"),
    [gps, G] = useState(false),
    [status, T] = useState("Simulation · GPS off"),
    [target, H] = useState(row.id);
  const last = useRef(0),
    x = rows.find((r) => r.id === target) || row;
  useEffect(() => {
    if (run && !gps) {
      const t = setInterval(() => D((d) => Math.max(0, d - speed / 3.6)), 1000);
      return () => clearInterval(t);
    }
  }, [run, speed, gps]);
  useEffect(() => {
    if (!distance) R(false);
    if (gps) return;
    let active = true;
    get("driver/alert", {
      current: speed,
      distance,
      target: x.advice,
      grade: x.grade,
    })
      .then((a) => active && A(a))
      .catch(() => {
        if (active) {
          A({});
          T("Alert service offline");
        }
      });
    return () => {
      active = false;
    };
  }, [distance, speed, x, gps]);
  useEffect(() => {
    if (!gps) return;
    let active = true;
    if (!navigator.geolocation) {
      T("Location unavailable");
      return;
    }
    let sequence = 0;
    const watch = navigator.geolocation.watchPosition(
      async (p) => {
        const request = ++sequence;
        const { latitude: lat, longitude: lon, speed, heading } = p.coords;
        if (speed == null || !Number.isFinite(heading)) {
          T("Waiting for speed and heading");
          A({});
          return;
        }
        try {
          const a = await get("driver/location", {
            lat,
            lon,
            heading,
            current: speed * 3.6,
            vehicle,
            scenario,
          });
          if (!active || request !== sequence) return;
          T(lat.toFixed(4) + ", " + lon.toFixed(4) + " · " + a.here);
          H(a.id || a.here);
          A(a);
          D(a.distance || 0);
          S(Math.round(speed * 3.6));
        } catch {
          if (active && request === sequence) {
            A({});
            T("No forward match or service offline");
          }
        }
      },
      () => {
        sequence++;
        T("Location unavailable");
        A({});
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
    return () => {
      active = false;
      navigator.geolocation.clearWatch(watch);
    };
  }, [gps, scenario, vehicle]);
  useEffect(() => {
    if (
      !(gps || run) ||
      !alert.level ||
      alert.level === "Clear" ||
      Date.now() - last.current < 30000
    )
      return;
    last.current = Date.now();
    const msg =
      lang === "en-IN"
        ? "Slow down. Hazard ahead."
        : lang === "hi-IN"
          ? "गति कम करें। आगे खतरा है।"
          : "वेग कमी करा. पुढे धोका आहे.";
    if (window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance(msg);
      u.lang = lang;
      speechSynthesis.speak(u);
    }
    navigator.vibrate?.(250);
  }, [alert, run, gps, lang]);
  return (
    <section className="driver panel">
      <label>{status}</label>
      <h2>
        {x.road} · {x.id}
      </h2>
      <h1 style={{ color: alert.level === "Clear" ? "#5fd39c" : alert.level ? "#ffb52e" : "#d9c4a4" }}>
        {alert.level || "Waiting"}{" "}
        {gps && !alert.id ? "" : " · " + Math.round(distance) + " m"}
      </h1>
      {!gps && (
        <div
          className={"roadstrip" + (run ? " moving" : "")}
          role="img"
          aria-label={"Simulated approach: " + Math.round(distance) + " m to the " + x.severity.toLowerCase() + " segment" + (alert.lookahead ? ", warning zone " + alert.lookahead + " m" : "")}
        >
          <span className="lane" />
          {alert.lookahead > 0 && (
            <span
              className={"warnzone" + (alert.level && alert.level !== "Clear" && distance <= alert.lookahead ? " crit" : "")}
              style={{ left: Math.max(0, 94 - (Math.min(alert.lookahead, 240) / 240) * 94) + "%", width: (Math.min(alert.lookahead, 240) / 240) * 94 + "%" }}
            />
          )}
          <svg className="bend" width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <path d="M3 30 L17 4 L31 30 Z" fill="#ffb52e" stroke="#261b1a" strokeWidth="2" />
            <path d="M13 22 q4-8 8-4" fill="none" stroke="#261b1a" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <svg className="car" style={{ left: 4 + (1 - Math.min(distance, 240) / 240) * 88 + "%" }} width="44" height="22" viewBox="0 0 44 22" aria-hidden="true">
            <rect x="2" y="4" width="38" height="14" rx="6" fill="#e74727" />
            <rect x="24" y="6" width="10" height="10" rx="3" fill="#fff4df" opacity=".8" />
            <path d="M40 8 l4 -2 v10 l-4 -2 z" fill="#ffe08a" />
          </svg>
          <span className="scale" aria-hidden="true"><span>240 m</span><span>{x.severity}</span></span>
        </div>
      )}
      <div className="pair">
        <div>
          Current<strong>{speed}</strong>km/h
        </div>
        <div>
          Advisory<strong>{gps && !alert.id ? "—" : x.advice}</strong>km/h
        </div>
      </div>
      <p>
        {gps && !alert.id
          ? "No confirmed hazard"
          : x.severity +
            " · " +
            x.band +
            " risk · Warning distance " +
            (alert.lookahead ?? "—") +
            " m"}
      </p>
      {!gps && (
        <>
          <input
            aria-label="Simulated speed"
            type="range"
            min="10"
            max="110"
            value={speed}
            onChange={(e) => S(+e.target.value)}
          />
          <button
            className="gold"
            onClick={() => {
              if (!distance) D(240);
              R(!run);
            }}
          >
            {run ? "Pause" : "Start approach"}
          </button>{" "}
          <button
            onClick={() => {
              R(false);
              D(240);
            }}
          >
            Reset
          </button>
        </>
      )}
      <select
        aria-label="Voice language"
        value={lang}
        onChange={(e) => L(e.target.value)}
      >
        <option value="en-IN">English</option>
        <option value="hi-IN">हिन्दी</option>
        <option value="mr-IN">मराठी</option>
      </select>
      {matching ? (
        <>
          <p>
            GPS sends coordinates to this server for matching while active. Voice
            depends on device support.
          </p>
          <button
            onClick={() => {
              R(false);
              A({});
              H(row.id);
              G(!gps);
              T(gps ? "Simulation · GPS off" : "Locating…");
              D(240);
              S(75);
            }}
          >
            {gps ? "Stop GPS" : "Allow GPS matching"}
          </button>
        </>
      ) : (
        <p>For live GPS on this route use “Guide with GPS” in route guidance below. Voice depends on device support.</p>
      )}
    </section>
  );
}
