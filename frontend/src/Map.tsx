import React, { useEffect, useRef } from "react";
import * as maplibre from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
maplibre.setWorkerUrl(workerUrl);
import { colors } from "./colors";
export { colors };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export function RoadMap({ rows, selected, pick, focus }) {
  const ref = useRef(null),
    map = useRef<any>(),
    callback = useRef(pick);
  callback.current = pick;
  useEffect(() => {
    const m: any = (map.current = new maplibre.Map({
      container: ref.current,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          context: { type: "geojson", data: location.origin + "/context.json" },
        },
        layers: [
          {
            id: "base",
            type: "background",
            paint: { "background-color": "#2a1d1b" },
          },
          {
            id: "areas",
            type: "fill",
            source: "context",
            filter: ["==", "$type", "Polygon"],
            paint: {
              "fill-color": [
                "match",
                ["get", "kind"],
                "water",
                "#1d3b3a",
                "#33241f",
              ],
            },
          },
          {
            id: "lines",
            type: "line",
            source: "context",
            paint: {
              "line-width": 1.3,
              "line-color": [
                "match",
                ["get", "kind"],
                "water",
                "#2f5f5a",
                "#5a4038",
              ],
            },
          },
        ],
      },
    }));
    m.addControl(new maplibre.NavigationControl({ showCompass: false }));
    m.on("load", () => {
      m.addSource("route", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      for (const [id, width, color] of [
        ["outline", 11, "#1a1110"],
        ["route", 6, ["get", "color"]],
        ["hit", 22, "transparent"],
      ] as any)
        m.addLayer({
          id,
          type: "line",
          source: "route",
          paint: { "line-width": width, "line-color": color },
          layout: { "line-join": "round" },
        });
      m.on("click", "hit", (e) =>
        callback.current(e.features[0].properties.id),
      );
      m.on("mouseenter", "hit", () => (m.getCanvas().style.cursor = "pointer"));
      m.on("mouseleave", "hit", () => (m.getCanvas().style.cursor = ""));
      m.fire("ready-road" as any);
    });
    const observer = new ResizeObserver(() => m.resize());
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    const m = map.current;
    let marker;
    let raf = 0;
    function draw() {
      const points = rows.flatMap((r) => r.geometry.coordinates);
      const features = rows.map((r) => ({
        type: "Feature",
        properties: { color: colors[r.band], id: r.id },
        geometry: r.geometry,
      }));
      const src = m.getSource("route");
      // Animated route drawing: reveal segments in travel order (skipped for reduced motion or a focused segment).
      if (focus || calm()) src.setData({ type: "FeatureCollection", features });
      else {
        const t0 = performance.now();
        const step = (t: number) => {
          const k = Math.ceil(features.length * Math.min(1, (t - t0) / 1100));
          src.setData({ type: "FeatureCollection", features: features.slice(0, k) });
          if (k < features.length) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      }
      if (!points.length) return;
      const b = new maplibre.LngLatBounds();
      points.forEach((p) => b.extend(p));
      const center =
        selected.geometry.coordinates[
          Math.floor(selected.geometry.coordinates.length / 2)
        ];
      const el = document.createElement("div");
      el.className = "pin";
      el.style.background = colors[selected.band];
      el.style.color = colors[selected.band];
      marker = new maplibre.Marker({ element: el }).setLngLat(center).addTo(m);
      if (focus) m.easeTo({ center, zoom: 15.7, duration: 450 });
      else m.fitBounds(b, { padding: 48, duration: 0, maxZoom: 16 });
    }
    if (m.getSource("route")) draw();
    else m.on("ready-road", draw);
    return () => {
      cancelAnimationFrame(raf);
      marker?.remove();
      m.off("ready-road", draw);
    };
  }, [rows, selected, focus]);
  return (
    <div className="map">
      <div ref={ref} style={{ position: "absolute", inset: 0 }} role="region" aria-label={"Road risk map. Selected segment " + (selected?.id || "none")} />
      <div className="map-legend" aria-hidden="true">
        <span className="band Green">Safe · below 30</span>
        <span className="band Amber">Caution · 30–55</span>
        <span className="band Red">High risk · 55+</span>
      </div>
      <small className="credit">
        <a href="https://www.openstreetmap.org/copyright">
          © OpenStreetMap contributors
        </a>{" "}
        · OSRM
      </small>
    </div>
  );
}
