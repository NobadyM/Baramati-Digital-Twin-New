import { useEffect, useState } from "react";

let cachedWebGL = null;

export function supportsWebGL() {
  if (cachedWebGL !== null) return cachedWebGL;
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext("experimental-webgl");
    cachedWebGL = Boolean(gl);
    return cachedWebGL;
  } catch {
    cachedWebGL = false;
    return false;
  }
}

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

export function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.innerWidth < breakpoint;
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onResize = () => setIsMobile(window.innerWidth < breakpoint);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, [breakpoint]);

  return isMobile;
}

// Tracks which full-height scroll-snap section is currently centered,
// guaranteeing only one WebGL scene is mounted at a time.
export function useActiveSection(containerRef, sectionIds, ready = true) {
  const [activeId, setActiveId] = useState(sectionIds[0]);

  useEffect(() => {
    if (!ready) return undefined;
    const root = containerRef?.current;
    if (!root || typeof IntersectionObserver === "undefined") return undefined;

    const heights = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          // Use visible pixel height so tall non-snapping sections ("the receipts")
          // activate reliably even when taller than the viewport.
          heights.set(entry.target.id, entry.isIntersecting ? entry.intersectionRect.height : 0);
        }
        let bestId = null;
        let bestHeight = 0;
        for (const id of sectionIds) {
          const h = heights.get(id) ?? 0;
          if (h > bestHeight) {
            bestHeight = h;
            bestId = id;
          }
        }
        if (bestId && bestHeight > 40) {
          setActiveId(bestId);
        }
      },
      {
        root,
        threshold: [0, 0.05, 0.15, 0.3, 0.5, 0.75, 1],
      }
    );

    const els = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);
    els.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, sectionIds.join(","), ready]);

  return activeId;
}
