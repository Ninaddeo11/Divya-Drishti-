import React, { useEffect, useRef } from "react";
import * as maplibre from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
maplibre.setWorkerUrl(workerUrl);
export const colors = { Red: "#ff5e65", Green: "#31db98", Amber: "#ffb337" };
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
            paint: { "background-color": "#102641" },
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
                "#11507a",
                "#163946",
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
                "#2471a1",
                "#36536a",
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
        ["outline", 10, "#071426"],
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
    function draw() {
      const points = rows.flatMap((r) => r.geometry.coordinates);
      m.getSource("route").setData({
        type: "FeatureCollection",
        features: rows.map((r) => ({
          type: "Feature",
          properties: { color: colors[r.band], id: r.id },
          geometry: r.geometry,
        })),
      });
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
      marker = new maplibre.Marker({ element: el }).setLngLat(center).addTo(m);
      if (focus) m.easeTo({ center, zoom: 15.7, duration: 450 });
      else m.fitBounds(b, { padding: 48, duration: 0, maxZoom: 16 });
    }
    if (m.getSource("route")) draw();
    else m.on("ready-road", draw);
    return () => {
      marker?.remove();
      m.off("ready-road", draw);
    };
  }, [rows, selected, focus]);
  return (
    <div className="map">
      <div ref={ref} style={{ position: "absolute", inset: 0 }} />
      <small className="credit">
        <a href="https://www.openstreetmap.org/copyright">
          Â© OpenStreetMap contributors
        </a>{" "}
        Â· OSRM
      </small>
    </div>
  );
}
