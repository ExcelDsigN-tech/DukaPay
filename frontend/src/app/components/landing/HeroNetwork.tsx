"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import type { Labels } from "./heroNetworkEngine";

/**
 * Illustrative money-flow diagram for the landing "How it works" section.
 * Spec: Figma "Landing" hero + hero motion spec (10s loop, ledger closes every 5s).
 * One clock drives the ledger ring, the packets and the activity log so they never drift.
 */

const LOG_KEYS = ["log1", "log2", "log3", "log4", "log5", "log6", "log7"] as const;

export function HeroNetwork() {
  const t = useTranslations("Landing.network");
  const stageRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLOListElement>(null);

  // Labels are read once per mount; switching locale remounts the page.
  const labels = useRef<Labels>({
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
    log: Object.fromEntries(LOG_KEYS.map((key) => [key, t(key)])),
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

    // Fetch the drawing code and start when the visitor scrolls near. Building the SVG,
    // measuring every path and fetching the icons during load cost Lighthouse TTI and TBT
    // (issues #965, #966). The stage reserves its box, so nothing shifts.
    let stop: (() => void) | undefined;
    let cancelled = false;
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        void import("./heroNetworkEngine").then(({ startHeroNetwork }) => {
          if (!cancelled) stop = startHeroNetwork(stage, logEl, labels.current);
        });
      },
      { rootMargin: "800px 0px" },
    );
    near.observe(stage);

    return () => {
      cancelled = true;
      near.disconnect();
      stop?.();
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
