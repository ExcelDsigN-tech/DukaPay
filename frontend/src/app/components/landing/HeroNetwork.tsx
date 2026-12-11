"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

/**
 * Illustrative money-flow diagram for the landing "How it works" section.
 * Spec: Figma "Landing" hero + hero motion spec (10s loop, ledger closes every 5s).
 * One clock drives the ledger ring, the packets and the activity log so they never drift.
 */

type Side = "t" | "b" | "l" | "r";
type NodeKey = "sender" | "agentA" | "agentB" | "recip" | "lender" | "shop";
type Node = [x: number, y: number, title: string, sub: string, icon: IconKey, side: Side];
type IconKey = "phone" | "store" | "home" | "piggy" | "wallet";
type Layout = {
  w: number;
  h: number;
  hub: [number, number, number];
  bow?: Partial<Record<EdgeKey, number>>;
  nodes: Record<NodeKey, Node>;
};
type EdgeKey = "e1" | "e2" | "e3" | "e4" | "e5" | "e6" | "e7" | "e8";
type Tone = "" | "ok" | "gold";

const NS = "http://www.w3.org/2000/svg";
const LOOP = 10;
const LEDGER = 5;
const START = 5.9; // a frame with packets in flight, also used as the reduced-motion still

// 3D clay icons (Higgsfield render, see docs/DESIGN.md). Transparent, so they sit on
// the node circle in both themes.
const ICON_SRC: Record<IconKey, string> = {
  phone: "/hero/phone.webp",
  store: "/hero/store.webp",
  home: "/hero/home.webp",
  piggy: "/hero/piggy.webp",
  wallet: "/hero/wallet.webp",
};

// from, to, bow (perpendicular curve offset)
const EDGES: Record<EdgeKey, [string, string, number]> = {
  e1: ["sender", "agentA", -40],
  e2: ["agentA", "hub", 30],
  e3: ["hub", "agentB", 30],
  e4: ["agentB", "recip", -40],
  e5: ["lender", "hub", -36],
  e6: ["hub", "shop", -36],
  e7: ["shop", "hub", -36],
  e8: ["hub", "lender", -36],
};

// edge, start, end (seconds in the loop), colour
const TRIPS: [EdgeKey, number, number, "primary" | "gold"][] = [
  ["e1", 0.3, 1.7, "primary"],
  ["e2", 1.8, 3.1, "primary"],
  ["e3", 5.1, 6.4, "primary"],
  ["e4", 6.5, 7.8, "primary"],
  ["e5", 1.0, 2.6, "primary"],
  ["e6", 5.1, 6.7, "primary"],
  ["e7", 7.0, 8.7, "gold"],
  ["e8", 10.1, 11.7, "gold"],
];

const EVENTS: [number, string, Tone][] = [
  [0.3, "log1", ""],
  [1.0, "log2", ""],
  [5.0, "log3", "ok"],
  [6.6, "log4", ""],
  [7.8, "log5", ""],
  [8.7, "log6", "gold"],
  [10.0, "log7", "ok"],
];

const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const wrap = (t: number) => ((t % LOOP) + LOOP) % LOOP;

export function HeroNetwork() {
  const t = useTranslations("Landing.network");
  const stageRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLOListElement>(null);

  // Labels are read once per mount; switching locale remounts the page.
  const labels = useRef({
    sender: t("sender"),
    senderSub: t("senderSub"),
    agent: t("agent"),
    cashIn: t("cashIn"),
    cashOut: t("cashOut"),
    recipient: t("recipient"),
    recipientSub: t("recipientSub"),
    lender: t("lender"),
    lenderSub: t("lenderSub"),
    lenderSubShort: t("lenderSubShort"),
    shop: t("shop"),
    shopSub: t("shopSub"),
    shopSubShort: t("shopSubShort"),
    hub: t("hub"),
    hubSub: t("hubSub"),
    aria: t("aria"),
    log: Object.fromEntries(EVENTS.map(([, key]) => [key, t(key)])) as Record<string, string>,
  });

  useEffect(() => {
    const stage = stageRef.current;
    const logEl = logRef.current;
    // getTotalLength is missing in non-browser renderers (jsdom), so skip the drawing there.
    if (
      !stage ||
      !logEl ||
      typeof SVGPathElement === "undefined" ||
      !SVGPathElement.prototype.getTotalLength
    ) {
      return;
    }
    const L = labels.current;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    const LAYOUTS: Record<"wide" | "narrow", Layout> = {
      wide: {
        w: 720,
        h: 590,
        hub: [372, 282, 58],
        nodes: {
          sender: [70, 110, L.sender, L.senderSub, "phone", "t"],
          agentA: [96, 360, L.agent, L.cashIn, "store", "b"],
          agentB: [650, 110, L.agent, L.cashOut, "store", "t"],
          recip: [656, 372, L.recipient, L.recipientSub, "home", "b"],
          lender: [236, 498, L.lender, L.lenderSub, "piggy", "b"],
          shop: [516, 498, L.shop, L.shopSub, "wallet", "b"],
        },
      },
      narrow: {
        w: 360,
        h: 490,
        hub: [180, 286, 44],
        bow: { e1: 34, e4: 34, e2: 20, e3: 20 },
        nodes: {
          sender: [34, 40, L.sender, L.senderSub, "phone", "r"],
          agentA: [34, 168, L.agent, L.cashIn, "store", "r"],
          agentB: [326, 168, L.agent, L.cashOut, "store", "l"],
          recip: [326, 40, L.recipient, L.recipientSub, "home", "l"],
          lender: [74, 424, L.lender, L.lenderSubShort, "piggy", "b"],
          shop: [286, 424, L.shop, L.shopSubShort, "wallet", "b"],
        },
      },
    };

    const el = (tag: string, attrs: Record<string, string | number>, parent?: Element) => {
      const n = document.createElementNS(NS, tag);
      for (const k in attrs) n.setAttribute(k, String(attrs[k]));
      if (parent) parent.appendChild(n);
      return n as SVGElement;
    };

    type Path = {
      route: SVGPathElement;
      trail: SVGPathElement;
      dot: SVGCircleElement;
      len: number;
      to: string;
    };
    type NodeParts = {
      ring: SVGCircleElement;
      halo: SVGCircleElement;
      bounce: SVGGElement;
      // last arrival state written, so idle frames skip the DOM writes (the circles carry a
      // drop-shadow filter in light mode, so every write repaints it)
      lit?: boolean;
    };
    type State = {
      lay: Layout;
      paths: Record<EdgeKey, Path>;
      ring: SVGCircleElement;
      ringLen: number;
      pulse: SVGCircleElement;
      tick: SVGGElement;
      nodes: Record<string, NodeParts>;
    };
    let state: State | null = null;

    const pos = (lay: Layout, key: string) =>
      key === "hub" ? lay.hub : (lay.nodes[key as NodeKey] as unknown as number[]);

    function build() {
      const lay = stage!.clientWidth < 520 ? LAYOUTS.narrow : LAYOUTS.wide;
      if (state && state.lay === lay) return;
      stage!.replaceChildren();
      const svg = el(
        "svg",
        { viewBox: `0 0 ${lay.w} ${lay.h}`, role: "img", "aria-label": L.aria },
        stage!,
      );
      svg.setAttribute("class", "block h-auto w-full overflow-visible");
      const gE = el("g", {}, svg);
      const gT = el("g", {}, svg);
      const gN = el("g", {}, svg);

      const paths = {} as Record<EdgeKey, Path>;
      (Object.keys(EDGES) as EdgeKey[]).forEach((id) => {
        const [from, to, defBow] = EDGES[id];
        const a = pos(lay, from);
        const b = pos(lay, to);
        const bow = lay.bow?.[id] ?? defBow;
        const r1 = from === "hub" ? lay.hub[2] + 10 : 34;
        const r2 = to === "hub" ? lay.hub[2] + 10 : 34;
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        const ux = dx / len;
        const uy = dy / len;
        const sx = a[0] + ux * r1;
        const sy = a[1] + uy * r1;
        const ex = b[0] - ux * r2;
        const ey = b[1] - uy * r2;
        const mx = (sx + ex) / 2 - uy * bow;
        const my = (sy + ey) / 2 + ux * bow;
        const d = `M${sx.toFixed(1)} ${sy.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
        // Routes: dotted support teal that drifts in the direction money flows.
        const route = el(
          "path",
          {
            d,
            fill: "none",
            stroke: "var(--support)",
            "stroke-opacity": 0.5,
            "stroke-width": 1.75,
            "stroke-linecap": "round",
            "stroke-dasharray": "1.5 6",
          },
          gE,
        ) as SVGPathElement;
        const trail = el(
          "path",
          {
            d,
            fill: "none",
            "stroke-width": 2.5,
            "stroke-linecap": "round",
            stroke: "var(--support)",
            opacity: 0,
          },
          gT,
        ) as SVGPathElement;
        const dot = el(
          "circle",
          { r: 4.5, fill: "var(--support)", opacity: 0 },
          gT,
        ) as SVGCircleElement;
        paths[id] = { route, trail, dot, len: trail.getTotalLength(), to };
      });

      const [hx, hy, hr] = lay.hub;
      const hubG = el("g", {}, gN);
      el(
        "circle",
        {
          cx: hx,
          cy: hy,
          r: hr + 10,
          fill: "none",
          stroke: "var(--support)",
          "stroke-opacity": 0.2,
          "stroke-width": 4,
        },
        hubG,
      );
      const ring = el(
        "circle",
        {
          cx: hx,
          cy: hy,
          r: hr + 10,
          fill: "none",
          stroke: "var(--support)",
          "stroke-width": 4,
          "stroke-linecap": "round",
          transform: `rotate(-90 ${hx} ${hy})`,
        },
        hubG,
      ) as SVGCircleElement;
      const pulse = el(
        "circle",
        {
          cx: hx,
          cy: hy,
          r: hr + 10,
          fill: "none",
          stroke: "var(--support)",
          "stroke-width": 2,
          opacity: 0,
        },
        hubG,
      ) as SVGCircleElement;
      el(
        "circle",
        {
          cx: hx,
          cy: hy,
          r: hr,
          fill: "var(--surface)",
          stroke: "var(--line-strong)",
          "stroke-width": 1.5,
          class: "paper-token",
        },
        hubG,
      );
      const t1 = el("text", { x: hx, y: hy - 2, "text-anchor": "middle", fill: "var(--fg)" }, hubG);
      t1.style.font = "700 20px var(--font-sora), var(--font-geist-sans), sans-serif";
      t1.style.letterSpacing = "-0.02em";
      t1.textContent = L.hub;
      const t2 = el(
        "text",
        { x: hx, y: hy + 20, "text-anchor": "middle", fill: "var(--fg-muted)" },
        hubG,
      );
      t2.style.font = "400 13px var(--font-geist-sans), sans-serif";
      t2.textContent = L.hubSub;
      const ringLen = 2 * Math.PI * (hr + 10);
      ring.setAttribute("stroke-dasharray", `0 ${ringLen}`);

      // Ledger-close badge on the ring, top right: a check that pops when a ledger closes.
      const bx = hx + (hr + 10) * Math.SQRT1_2;
      const by = hy - (hr + 10) * Math.SQRT1_2;
      const tick = el("g", { opacity: 0 }, hubG) as SVGGElement;
      el("circle", { cx: bx, cy: by, r: 11, fill: "var(--support)" }, tick);
      el(
        "path",
        {
          d: `M${bx - 4.5} ${by + 0.5}l3 3 6-6.5`,
          fill: "none",
          stroke: "var(--on-support)",
          "stroke-width": 2.2,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        },
        tick,
      );

      const nodes: Record<string, NodeParts> = {};
      (Object.keys(lay.nodes) as NodeKey[]).forEach((k) => {
        const [nx, ny, title, sub, icon, side] = lay.nodes[k];
        const g = el("g", {}, gN);
        // Arrival glow behind the node.
        const halo = el(
          "circle",
          { cx: nx, cy: ny, r: 30, fill: "var(--support)", opacity: 0 },
          g,
        ) as SVGCircleElement;
        const c = el(
          "circle",
          {
            cx: nx,
            cy: ny,
            r: 30,
            fill: "var(--surface)",
            stroke: "var(--line-strong)",
            "stroke-width": 1.5,
            class: "paper-token",
          },
          g,
        ) as SVGCircleElement;
        c.style.transition = "stroke .3s ease";
        // The icon sits in its own group so it can bounce around the node centre.
        const bounce = el("g", {}, g) as SVGGElement;
        el(
          "image",
          {
            href: ICON_SRC[icon],
            x: nx - 27,
            y: ny - 29,
            width: 54,
            height: 54,
            preserveAspectRatio: "xMidYMid meet",
          },
          bounce,
        );
        let tx = nx;
        let ty = ny;
        let anchor = "middle";
        if (side === "b") ty = ny + 52;
        else if (side === "t") ty = ny - 58;
        else if (side === "r") [tx, ty, anchor] = [nx + 42, ny - 2, "start"];
        else [tx, ty, anchor] = [nx - 42, ny - 2, "end"];
        const a = el("text", { x: tx, y: ty, "text-anchor": anchor, fill: "var(--fg)" }, g);
        a.style.font = "600 14px var(--font-geist-sans), sans-serif";
        a.textContent = title;
        const b = el(
          "text",
          { x: tx, y: ty + 18, "text-anchor": anchor, fill: "var(--fg-muted)" },
          g,
        );
        b.style.font = "400 13px var(--font-geist-sans), sans-serif";
        b.textContent = sub;
        nodes[k] = { ring: c, halo, bounce };
      });
      state = { lay, paths, ring, ringLen, pulse, tick, nodes };
    }

    function render(time: number) {
      if (!state) return;
      const tl = wrap(time);
      const [, , hr] = state.lay.hub;
      const lp = (tl % LEDGER) / LEDGER;
      state.ring.setAttribute(
        "stroke-dasharray",
        `${(lp * state.ringLen).toFixed(1)} ${state.ringLen.toFixed(1)}`,
      );
      const since = tl % LEDGER;
      if (since < 0.7) {
        const q = since / 0.7;
        state.pulse.setAttribute("r", (hr + 10 + q * 26).toFixed(1));
        state.pulse.setAttribute("opacity", (0.8 * (1 - q)).toFixed(2));
      } else state.pulse.setAttribute("opacity", "0");

      // Ledger close: the check pops in, holds, then fades (0 to 1.8s after each close).
      if (since < 1.8) {
        const pop = since < 0.25 ? since / 0.25 : 1;
        const fade = since > 1.4 ? 1 - (since - 1.4) / 0.4 : 1;
        const [cx, cy] = state.lay.hub;
        const bx = cx + (hr + 10) * Math.SQRT1_2;
        const by = cy - (hr + 10) * Math.SQRT1_2;
        const sc = 0.6 + 0.4 * pop + 0.08 * Math.sin(Math.PI * Math.min(1, since / 0.4));
        state.tick.setAttribute("opacity", (pop * fade).toFixed(2));
        state.tick.setAttribute(
          "transform",
          `translate(${bx} ${by}) scale(${sc.toFixed(3)}) translate(${-bx} ${-by})`,
        );
      } else state.tick.setAttribute("opacity", "0");

      // Routes drift toward their destination, about 12px a second.
      const flow = (-(tl * 12) % 7.5).toFixed(2);
      const arrive: Record<string, number> = {};
      Object.values(state.paths).forEach((p) => {
        p.route.setAttribute("stroke-dashoffset", flow);
        p.trail.setAttribute("opacity", "0");
        p.dot.setAttribute("opacity", "0");
      });
      for (const [id, s, e, tone] of TRIPS) {
        const p = state.paths[id];
        let lt = tl;
        if (e > LOOP && tl < e - LOOP) lt = tl + LOOP;
        const color = tone === "gold" ? "var(--gold)" : "var(--support)";
        if (lt >= s && lt <= e) {
          const at = ease((lt - s) / (e - s)) * p.len;
          const tail = Math.min(70, at);
          const pt = p.trail.getPointAtLength(at);
          p.dot.setAttribute("cx", pt.x.toFixed(1));
          p.dot.setAttribute("cy", pt.y.toFixed(1));
          p.dot.setAttribute("fill", color);
          p.dot.setAttribute("opacity", "1");
          p.trail.setAttribute("stroke", color);
          p.trail.setAttribute("stroke-dasharray", `${tail.toFixed(1)} ${(p.len * 2).toFixed(1)}`);
          p.trail.setAttribute("stroke-dashoffset", (-(at - tail)).toFixed(1));
          p.trail.setAttribute("opacity", "0.9");
        } else if (lt > e && lt < e + 0.7 && p.to !== "hub") {
          arrive[p.to] = (lt - e) / 0.7;
        }
        // a packet that reached the hub waits there until the ledger closes
        if (p.to === "hub" && lt > e && lt < (Math.floor(e / LEDGER) + 1) * LEDGER) {
          const end = p.trail.getPointAtLength(p.len);
          p.dot.setAttribute("cx", end.x.toFixed(1));
          p.dot.setAttribute("cy", end.y.toFixed(1));
          p.dot.setAttribute("fill", color);
          p.dot.setAttribute("opacity", "1");
        }
      }
      // Arrival: the node outline darkens, a soft glow spreads and the icon gives a small bounce.
      for (const k in state.nodes) {
        const n = state.nodes[k];
        const q = arrive[k];
        const [nx, ny] = state.lay.nodes[k as NodeKey];
        const lit = q !== undefined;
        if (!lit && n.lit === false) continue;
        if (lit !== n.lit) n.ring.setAttribute("stroke", lit ? "var(--fg)" : "var(--line-strong)");
        n.lit = lit;
        if (q !== undefined) {
          n.halo.setAttribute("r", (30 + 14 * q).toFixed(1));
          n.halo.setAttribute("opacity", (0.28 * (1 - q)).toFixed(3));
          const s = 1 + 0.14 * Math.sin(Math.PI * Math.min(1, q * 1.6));
          n.bounce.setAttribute(
            "transform",
            `translate(${nx} ${ny}) scale(${s.toFixed(3)}) translate(${-nx} ${-ny})`,
          );
        } else {
          n.halo.setAttribute("opacity", "0");
          n.bounce.removeAttribute("transform");
        }
      }
    }

    const toneClass: Record<Tone, string> = { "": "bg-support", ok: "bg-ok", gold: "bg-gold" };
    const makeItem = (text: string, tone: Tone) => {
      const li = document.createElement("li");
      li.className =
        "flex items-center gap-2.5 text-[15px] transition-[opacity,transform] duration-[400ms]";
      const b = document.createElement("b");
      b.className = `h-2 w-2 shrink-0 rounded-[2px] ${toneClass[tone]}`;
      const span = document.createElement("span");
      span.textContent = text;
      li.append(b, span);
      return li;
    };
    const restyleLog = () => {
      Array.from(logEl.children).forEach((li, i) => {
        const node = li as HTMLLIElement;
        node.style.color = i === 0 ? "var(--fg)" : "var(--fg-muted)";
        node.style.opacity = String([1, 0.7, 0.4][i] ?? 0);
      });
    };
    const seedLog = (tl: number) => {
      logEl.replaceChildren();
      let past = EVENTS.filter((e) => e[0] <= tl);
      if (past.length < 3) past = EVENTS.slice(-(3 - past.length)).concat(past);
      past.slice(-3).forEach(([, key, tone]) => logEl.prepend(makeItem(L.log[key], tone)));
      restyleLog();
    };
    const pushEvent = ([, key, tone]: [number, string, Tone]) => {
      const li = makeItem(L.log[key], tone);
      li.style.opacity = "0";
      li.style.transform = "translateY(-6px)";
      logEl.prepend(li);
      while (logEl.children.length > 3) logEl.lastElementChild?.remove();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          li.style.transform = "";
          restyleLog();
        }),
      );
    };

    let raf = 0;
    let last = START;
    let t0: number | null = null;
    let visible = true;
    let io: IntersectionObserver | null = null;
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;

    // Build the diagram and start its loop when the visitor scrolls near it. Building the SVG,
    // measuring every path and fetching the icons during load cost Lighthouse TTI and TBT
    // (issue #965). The stage reserves its box, so nothing shifts.
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        build();
        render(last);
      }, 120);
    };

    const start = () => {
      build();
      seedLog(START);
      render(START);

      if (!reduce) {
        io = new IntersectionObserver((entries) => {
          visible = entries[0]?.isIntersecting ?? true;
        });
        io.observe(stage);
        // About 30fps, like the floor: the motion is slow, and full 60fps doubled the
        // main-thread work on slow phones (Lighthouse TBT/TTI budgets).
        let lastFrame = 0;
        const tick = (now: number) => {
          if (t0 === null) t0 = now - START * 1000;
          if (visible && !document.hidden && now - lastFrame < 1000 / 32) {
            raf = requestAnimationFrame(tick);
            return;
          }
          if (visible && !document.hidden) {
            lastFrame = now;
            const time = (now - t0) / 1000;
            const prev = wrap(last);
            const cur = wrap(time);
            for (const ev of EVENTS) {
              const et = ev[0] % LOOP;
              if (
                (prev < cur && et > prev && et <= cur) ||
                (prev > cur && (et > prev || et <= cur))
              ) {
                pushEvent(ev);
              }
            }
            last = time;
            render(time);
          } else {
            t0 = now - last * 1000;
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }

      window.addEventListener("resize", onResize);
    };
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        start();
      },
      { rootMargin: "800px 0px" },
    );
    near.observe(stage);

    return () => {
      near.disconnect();
      cancelAnimationFrame(raf);
      io?.disconnect();
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <figure
      className="@container m-0 flex min-w-0 flex-col gap-3.5"
      aria-labelledby="hero-network-caption"
    >
      {/* The SVG is drawn after hydration. Reserve its box (LAYOUTS w/h, switched at the same
          520px stage width as build()) so the log below doesn't shift down (CLS, issue #941). */}
      <div
        ref={stageRef}
        className="relative aspect-[360/490] w-full max-w-full @min-[520px]:aspect-[720/590]"
      />
      <div className="flex flex-col gap-3">
        <ol
          ref={logRef}
          aria-hidden="true"
          className="m-0 flex min-h-[100px] min-w-0 list-none flex-col gap-1.5 border-t border-line p-0 pt-3.5"
        />
        <figcaption id="hero-network-caption" className="text-[13px] text-fg-muted">
          {t("caption")}
        </figcaption>
      </div>
    </figure>
  );
}
