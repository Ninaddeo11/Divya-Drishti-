import React, { useEffect, useRef, useState } from "react";
import { Siren, Phone, MessageSquare, Share2, X } from "lucide-react";
import "./sos.css";

const KEY = "dd-sos-contact";
const SPIKE = 4 * 9.81; // m/s², sudden deceleration typical of an impact (heuristic)

function where(): Promise<GeolocationPosition | null> {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok(null);
    navigator.geolocation.getCurrentPosition(ok, () => ok(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 });
  });
}

/**
 * SOS: hold for 1.5 s (or a detected crash) opens the emergency sheet with a 15 s countdown.
 * A web app cannot send SMS or call silently: it opens the dialer (112) and an SMS draft to
 * your saved contact with your location, and the share sheet.
 */
export function Sos({ crashDetect = false }: { crashDetect?: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [count, setCount] = useState(15);
  const [pos, setPos] = useState<GeolocationPosition | null>(null);
  const [contact, setContact] = useState(() => localStorage.getItem(KEY) || "");
  const [hold, setHold] = useState(0);
  const timer = useRef(0);

  const trigger = async (why: string) => {
    setReason(why); setOpen(true); setCount(15);
    navigator.vibrate?.([300, 120, 300]);
    setPos(await where());
  };

  // Crash heuristic from the accelerometer.
  useEffect(() => {
    if (!crashDetect) return;
    let lastAt = 0;
    const on = (e: DeviceMotionEvent) => {
      const a = e.acceleration;
      if (!a || a.x == null) return;
      const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
      if (m > SPIKE && Date.now() - lastAt > 60000) { lastAt = Date.now(); trigger("Possible crash detected (" + (m / 9.81).toFixed(1) + " g)"); }
    };
    addEventListener("devicemotion", on);
    return () => removeEventListener("devicemotion", on);
  }, [crashDetect]);

  // Countdown: at zero, open the dialer for 112.
  useEffect(() => {
    if (!open) return;
    if (count <= 0) { location.href = "tel:112"; return; }
    const t = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [open, count]);

  const link = pos ? `https://maps.google.com/?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}` : "";
  const text = "SOS from Divya Drishti. I may need help." + (link ? " My location: " + link : " Location unavailable.");
  const start = () => {
    const t0 = Date.now();
    clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / 1500);
      setHold(p);
      if (p >= 1) { clearInterval(timer.current); setHold(0); trigger("SOS pressed"); }
    }, 50);
  };
  const end = () => { clearInterval(timer.current); setHold(0); };

  return (
    <>
      <button
        className="sos-btn"
        style={{ ["--hold" as any]: hold * 360 + "deg" }}
        onPointerDown={start} onPointerUp={end} onPointerLeave={end} onPointerCancel={end}
        onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) start(); }}
        onKeyUp={end}
        aria-label="SOS. Press and hold for one and a half seconds"
      >
        <Siren size={22} aria-hidden="true" /> SOS
      </button>
      {open && (
        <div className="sos-sheet" role="alertdialog" aria-modal="true" aria-labelledby="sos-t">
          <div className="sos-card">
            <button className="sos-x" onClick={() => setOpen(false)} aria-label="Cancel SOS"><X size={20} /></button>
            <h2 id="sos-t">Emergency</h2>
            <p>{reason}. Calling 112 in <b>{count}s</b> unless you cancel.</p>
            <p className="muted">{pos ? "Location ± " + Math.round(pos.coords.accuracy) + " m ready to share." : "Getting your location…"}</p>
            <div className="sos-actions">
              <a className="btn sos-call" href="tel:112"><Phone size={18} aria-hidden="true" /> Call 112 now</a>
              {contact && <a className="btn" href={`sms:${contact}?&body=${encodeURIComponent(text)}`}><MessageSquare size={18} aria-hidden="true" /> SMS {contact}</a>}
              {"share" in navigator && <button onClick={() => (navigator as any).share({ title: "SOS", text }).catch(() => {})}><Share2 size={18} aria-hidden="true" /> Share location</button>}
              <button onClick={() => setOpen(false)}>I'm OK, cancel</button>
            </div>
            <label className="sos-contact">
              Emergency contact (saved on this device only)
              <input type="tel" inputMode="tel" placeholder="+91…" value={contact} onChange={(e) => { setContact(e.target.value); localStorage.setItem(KEY, e.target.value); }} />
            </label>
          </div>
        </div>
      )}
    </>
  );
}
