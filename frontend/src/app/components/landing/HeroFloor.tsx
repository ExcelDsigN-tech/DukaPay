"use client";

import { useEffect, useRef } from "react";

/**
 * Perspective grid floor with slow drifting particles behind the landing hero.
 * Spec: hero motion spec, "Background floor". Canvas only, about 30fps, DPR capped at 1.5,
 * paused off-screen and in hidden tabs, one still frame for reduced motion.
 */

type Palette = { line: string; star: string; bg: string; k: number };

// Ivory: deep teal ink at 80% strength so the floor reads on the light canvas; Deep Teal at full.
const IVORY: Palette = { line: "35,78,75", star: "27,43,42", bg: "243,236,233", k: 0.8 };
const DEEP_TEAL: Palette = { line: "127,181,175", star: "243,236,233", bg: "15,31,30", k: 1 };

type Particle = {
  x: number;
  y: number;
  r: number;
  a: number;
  vy: number;
  vx: number;
  tw: number;
  tinted: boolean;
};

export function HeroFloor() {
  // Two layers: everything that never moves (sky, sun, horizon band, converging lines, bottom
  // fade) is painted once on the base canvas; each frame only clears and redraws the moving
  // cross lines and stars on the fx canvas above it. Repainting the full-size gradients every
  // frame cost long main-thread tasks on slow CPUs and failed the Lighthouse TTI/TBT budgets.
  const baseRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const base = baseRef.current;
    const fx = fxRef.current;
    const bctx = base?.getContext("2d");
    const ctx = fx?.getContext("2d");
    if (!base || !fx || !bctx || !ctx) return;

    const root = document.documentElement;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let pal = root.classList.contains("dark") ? DEEP_TEAL : IVORY;
    let W = 0;
    let H = 0;
    let hy = 0;
    let parts: Particle[] = [];
    let phase = 0;
    let last = 0;
    let on = true;
    let raf = 0;

    const size = () => {
      const r = fx.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      hy = Math.round(H * (W < 640 ? 0.8 : 0.72));
      for (const [c, c2d] of [
        [base, bctx],
        [fx, ctx],
      ] as const) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
        c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      const n = Math.min(W < 640 ? 60 : 150, Math.round((W * H) / 9000));
      parts = Array.from({ length: n }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 0.5 + Math.random() * 1.1,
        a: 0.12 + Math.random() * 0.38,
        vy: 3 + Math.random() * 7,
        vx: (Math.random() - 0.5) * 2,
        tw: Math.random() * 6.28,
        tinted: Math.random() < 0.3,
      }));
    };

    // Static layer: painted on size and theme changes only.
    const drawBase = () => {
      const { line, bg, k } = pal;
      const light = k < 1;
      bctx.clearRect(0, 0, W, H);
      const vx = W * 0.5;

      // Light is the day version: a pale sky fading into the ivory at the horizon and a
      // low warm sun glow behind the diagram. Dark keeps the night sky of drifting stars.
      if (light) {
        const sky = bctx.createLinearGradient(0, 0, 0, hy);
        sky.addColorStop(0, "rgba(190,220,216,0.6)");
        sky.addColorStop(1, "rgba(190,220,216,0)");
        bctx.fillStyle = sky;
        bctx.fillRect(0, 0, W, hy);
        const sx = W * (W < 640 ? 0.5 : 0.72);
        const sun = bctx.createRadialGradient(sx, hy, 0, sx, hy, Math.max(W, H) * 0.42);
        sun.addColorStop(0, "rgba(250,226,196,0.7)");
        sun.addColorStop(1, "rgba(250,226,196,0)");
        bctx.fillStyle = sun;
        bctx.fillRect(0, 0, W, H);
      }

      // soft band on the horizon
      const g = bctx.createLinearGradient(0, hy - 70, 0, hy + 50);
      g.addColorStop(0, `rgba(${line},0)`);
      g.addColorStop(0.58, `rgba(${line},${light ? 0.05 : 0.07})`);
      g.addColorStop(1, `rgba(${line},0)`);
      bctx.fillStyle = g;
      bctx.fillRect(0, hy - 70, W, 120);
      bctx.lineWidth = 1;

      // converging lines
      const sB = W < 640 ? 90 : 150;
      const cols = Math.ceil(W / sB) + 4;
      for (let i = -cols; i <= cols; i++) {
        const xb = vx + i * sB * 1.6;
        const xt = vx + i * sB * 0.06;
        const a = 0.2 * k * Math.max(0, 1 - Math.abs(i) / (cols * 0.75));
        if (a <= 0.005) continue;
        const lg = bctx.createLinearGradient(0, hy, 0, H);
        lg.addColorStop(0, `rgba(${line},${light ? 0 : (a * 1.3).toFixed(3)})`);
        if (light) lg.addColorStop(0.3, `rgba(${line},${(a * 1.1).toFixed(3)})`);
        lg.addColorStop(1, `rgba(${line},${(a * 0.25).toFixed(3)})`);
        bctx.strokeStyle = lg;
        bctx.beginPath();
        bctx.moveTo(xt, hy);
        bctx.lineTo(xb, H);
        bctx.stroke();
      }

      // blend the bottom edge into the page (the fx layer fades out with a CSS mask)
      const fadeBottom = bctx.createLinearGradient(0, H - 140, 0, H);
      fadeBottom.addColorStop(0, `rgba(${bg},0)`);
      fadeBottom.addColorStop(1, `rgba(${bg},1)`);
      bctx.fillStyle = fadeBottom;
      bctx.fillRect(0, H - 140, W, 140);
    };

    // Moving layer: cross lines toward the viewer and stars.
    const drawFx = (dt: number) => {
      const { line, star, k } = pal;
      const light = k < 1;
      ctx.clearRect(0, 0, W, H);
      const depth = H - hy;
      ctx.lineWidth = 1;

      phase = (phase + dt * 0.22) % 1;
      for (let row = 1; row < 22; row++) {
        const z = row - phase;
        if (z < 0.6) continue;
        const y = hy + depth * (0.9 / z);
        if (y > H) continue;
        const t = (y - hy) / depth;
        const al = 0.2 * k * Math.min(1, t * (light ? 3 : 12)) * (1 - t * 0.7);
        ctx.strokeStyle = `rgba(${line},${al.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      // particles, mostly above the horizon: stars at night, none in the day sky
      for (const p of light ? [] : parts) {
        p.y -= p.vy * dt;
        p.x += p.vx * dt;
        p.tw += dt * 1.4;
        if (p.y < -4) {
          p.y = hy + Math.random() * 40;
          p.x = Math.random() * W;
        }
        const fade = p.y > hy ? Math.max(0, 1 - (p.y - hy) / 60) : 1;
        const al = p.a * (0.65 + 0.35 * Math.sin(p.tw)) * fade;
        ctx.fillStyle = `rgba(${p.tinted ? line : star},${al.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, 6.2832);
        ctx.fill();
      }
    };

    // redraw when the theme class flips
    const themeObserver = new MutationObserver(() => {
      pal = root.classList.contains("dark") ? DEEP_TEAL : IVORY;
      drawBase();
      drawFx(0);
    });
    themeObserver.observe(root, { attributes: true, attributeFilter: ["class"] });

    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        size();
        drawBase();
        drawFx(0);
      }, 150);
    };
    window.addEventListener("resize", onResize);

    let io: IntersectionObserver | null = null;
    const loop = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      if (on && !document.hidden && dt >= 1 / 32) {
        drawFx(dt);
        last = now;
      } else if (!last || !on || document.hidden) {
        last = now;
      }
      raf = requestAnimationFrame(loop);
    };

    // First paint and the loop start in an idle task after hydration, not inside it: the
    // full-size gradient paint was part of the long hydration tasks behind Lighthouse's
    // TTI and TBT (issue #965). The canvas is decoration, so a short delay is invisible.
    const start = () => {
      size();
      drawBase();
      drawFx(0);
      if (reduce) return;
      io = new IntersectionObserver((entries) => {
        on = entries[0]?.isIntersecting ?? true;
      });
      io.observe(fx);
      raf = requestAnimationFrame(loop);
    };
    const idle = window.requestIdleCallback?.(start, { timeout: 1000 });
    const fallback = idle === undefined ? setTimeout(start, 0) : undefined;

    return () => {
      if (idle !== undefined) window.cancelIdleCallback(idle);
      clearTimeout(fallback);
      cancelAnimationFrame(raf);
      io?.disconnect();
      themeObserver.disconnect();
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <>
      <canvas
        ref={baseRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 block h-full w-full"
      />
      <canvas
        ref={fxRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 block h-full w-full [mask-image:linear-gradient(to_bottom,#000_calc(100%-140px),transparent)]"
      />
    </>
  );
}
