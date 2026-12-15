"use client";

import { useEffect, type RefObject } from "react";

export function useTilt<T extends HTMLElement = HTMLElement>(
  ref: RefObject<T | null>,
  maxDeg = 11,
  scale = 1.04,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") return;

    const hasFinePointer =
      window.matchMedia("(pointer: fine)").matches ||
      window.matchMedia("(any-pointer: fine)").matches;
    if (!hasFinePointer) return;

    const baseTransform = el.dataset.baseTransform ?? el.style.transform ?? "";
    if (baseTransform && !el.dataset.baseTransform) {
      el.dataset.baseTransform = baseTransform;
    }

    let raf = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      const rotateY = (x - 0.5) * maxDeg * 2;
      const rotateX = (0.5 - y) * maxDeg * 2;
      const tiltTransform = `perspective(1000px) rotateY(${rotateY.toFixed(2)}deg) rotateX(${rotateX.toFixed(2)}deg) scale(${scale})`;

      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.transition = "box-shadow 0.3s ease";
        el.style.transform = baseTransform ? `${baseTransform} ${tiltTransform}` : tiltTransform;
        el.style.setProperty("--mx", `${(x * 100).toFixed(2)}%`);
        el.style.setProperty("--my", `${(y * 100).toFixed(2)}%`);
      });
    };

    const onPointerLeave = () => {
      cancelAnimationFrame(raf);
      el.style.transition =
        "transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.3s ease";
      el.style.transform = baseTransform;
    };

    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerleave", onPointerLeave);

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerleave", onPointerLeave);
      el.style.transform = baseTransform;
      el.style.transition = "";
    };
  }, [ref, maxDeg, scale]);
}
