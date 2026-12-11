import { useEffect } from "react";

/** Gentle momentum for mouse wheels. Touch, keyboard and reduced-motion scrolling stay native. */
export function useSmoothScroll() {
  useEffect(() => {
    const query = "(prefers-reduced-motion: no-preference) and (pointer: fine)";
    if (!window.matchMedia?.(query).matches) return;

    let stop: (() => void) | undefined;
    let unmounted = false;
    // Loaded on demand so it stays off the critical path.
    void import("lenis").then(({ default: Lenis }) => {
      if (unmounted) return;
      const lenis = new Lenis({
        autoRaf: true,
        lerp: 0.08,
        wheelMultiplier: 0.85,
        anchors: true,
        // Dialogs scroll themselves.
        prevent: (node) => node.closest('dialog, [role="dialog"]') !== null,
      });
      stop = () => lenis.destroy();
    });
    return () => {
      unmounted = true;
      stop?.();
    };
  }, []);
}
