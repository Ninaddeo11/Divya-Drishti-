import React, { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);
export { gsap, ScrollTrigger };

export const reduced = () =>
  typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Rich pointer effects only for a mouse or trackpad, never on touch. */
export const finePointer = () =>
  typeof matchMedia !== "undefined" && matchMedia("(hover: hover) and (pointer: fine)").matches;

/** Button drifts toward the cursor while hovered, then springs back. */
export function Magnetic({ children, strength = 0.35, ...rest }: any) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || !finePointer()) return;
    const x = gsap.quickTo(el, "x", { duration: 0.5, ease: "power3" });
    const y = gsap.quickTo(el, "y", { duration: 0.5, ease: "power3" });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - r.left - r.width / 2) * strength);
      y((e.clientY - r.top - r.height / 2) * strength);
    };
    const leave = () => { x(0); y(0); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [strength]);
  const { as: Tag = "button", className = "", ...props } = rest;
  return <Tag ref={ref} className={"magnetic " + className} {...props}>{children}</Tag>;
}

/** 3D tilt that follows the pointer, with a light spot at the pointer. */
export function useTilt<T extends HTMLElement>(max = 9) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || !finePointer()) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      el.style.transform = `rotateY(${(px - 0.5) * max * 2}deg) rotateX(${(0.5 - py) * max * 2}deg)`;
      el.style.setProperty("--px", px * 100 + "%");
      el.style.setProperty("--py", py * 100 + "%");
    };
    const leave = () => { el.style.transform = ""; };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [max]);
  return ref;
}

/** A soft ring that trails the native cursor (the cursor itself is never hidden). */
export function CursorRing() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || !finePointer()) return;
    const x = gsap.quickTo(el, "x", { duration: 0.35, ease: "power3" });
    const y = gsap.quickTo(el, "y", { duration: 0.35, ease: "power3" });
    const move = (e: PointerEvent) => {
      x(e.clientX); y(e.clientY);
      el.classList.add("on");
      const t = e.target as HTMLElement;
      el.classList.toggle("hot", !!t.closest?.("a,button,select,input,.marker,.tilt"));
      // Cursor-responsive light used by the hero.
      document.documentElement.style.setProperty("--mx", e.clientX + "px");
      document.documentElement.style.setProperty("--my", e.clientY + "px");
    };
    const out = () => el.classList.remove("on");
    addEventListener("pointermove", move);
    document.addEventListener("pointerleave", out);
    return () => { removeEventListener("pointermove", move); document.removeEventListener("pointerleave", out); };
  }, []);
  return <div ref={ref} className="cursor-ring" aria-hidden="true" />;
}

/** Counts up from zero when the element scrolls into view. */
export function Counter({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced()) { el.textContent = value.toFixed(decimals); return; }
    const o = { v: 0 };
    const t = gsap.to(o, {
      v: value, duration: 1.6, ease: "power2.out",
      onUpdate: () => { el.textContent = o.v.toFixed(decimals); },
      scrollTrigger: { trigger: el, start: "top 88%", once: true },
    });
    return () => { t.scrollTrigger?.kill(); t.kill(); };
  }, [value, decimals]);
  return <b ref={ref}>0</b>;
}

/** Curved section edge, filled with the colour of the neighbouring section. */
export function Curve({ fill, flip = false, bottom = false }: { fill: string; flip?: boolean; bottom?: boolean }) {
  const d = flip ? "M0 0 C 360 110 1080 0 1440 90 L1440 0 Z" : "M0 90 C 420 0 1020 110 1440 0 L1440 0 L0 0 Z";
  return (
    <svg className={"curve " + (bottom ? "bottom" : "top")} viewBox="0 0 1440 110" preserveAspectRatio="none" aria-hidden="true"
      style={bottom ? { transform: "scaleY(-1)" } : undefined}>
      <path d={d} fill={fill} />
    </svg>
  );
}
