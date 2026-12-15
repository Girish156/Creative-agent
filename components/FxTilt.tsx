"use client";
import { useEffect } from "react";

export default function FxTilt() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!matchMedia("(pointer: fine)").matches) return;

    let raf = 0;
    const apply = (el: HTMLElement, e: PointerEvent, max: number, scale: number) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.transform =
          `perspective(1000px) rotateY(${(x - 0.5) * max * 2}deg) rotateX(${(0.5 - y) * max * 2}deg) scale(${scale})`;
        el.style.setProperty("--mx", x * 100 + "%");
        el.style.setProperty("--my", y * 100 + "%");
      });
    };
    const move = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t?.closest) return;
      const card = t.closest(".ca-card") as HTMLElement | null;
      if (card) return apply(card, e, 11, 1.04);
      const box = t.closest(".ca-prompt") as HTMLElement | null;
      if (box) apply(box, e, 2.5, 1);
    };
    const leave = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t?.closest) return;
      const el = (t.closest(".ca-card") || t.closest(".ca-prompt")) as HTMLElement | null;
      if (el && !el.contains(e.relatedTarget as Node)) {
        cancelAnimationFrame(raf);
        el.style.transform = "";
      }
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerout", leave);
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", leave);
      cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
