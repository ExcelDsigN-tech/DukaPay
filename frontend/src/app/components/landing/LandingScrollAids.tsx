"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { ConnectButton } from "./ConnectButton";
import { btnPrimary } from "./buttonStyles";
import { useSmoothScroll } from "./useSmoothScroll";

interface LandingScrollAidsProps {
  /** The hero CTA. Once it scrolls away, the sticky CTA and back-to-top appear. */
  ctaId: string;
  /** The pinned hero track, brought back into view when keyboard focus returns to it. */
  trackId: string;
  mobileCta: string;
  backToTop: string;
}

/** The scroll behaviour of the landing page: the only part of it that runs in the browser. */
export function LandingScrollAids({
  ctaId,
  trackId,
  mobileCta,
  backToTop,
}: LandingScrollAidsProps) {
  const [ctaVisible, setCtaVisible] = useState(true);
  useSmoothScroll();

  // Mobile only: show a sticky CTA once the hero button scrolls out of view.
  useEffect(() => {
    const cta = document.getElementById(ctaId);
    if (!cta || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) =>
      setCtaVisible(entries[0]?.isIntersecting ?? true),
    );
    io.observe(cta);
    return () => io.disconnect();
  }, [ctaId]);

  // The pinned hero can sit behind the next section, so bring it back for keyboard focus.
  useEffect(() => {
    const track = document.getElementById(trackId);
    if (!track) return;
    const onFocus = (event: FocusEvent) => {
      const target = event.target as Element;
      if (target.matches(":focus-visible") && window.scrollY > window.innerHeight * 2.5) {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    };
    track.addEventListener("focusin", onFocus);
    return () => track.removeEventListener("focusin", onFocus);
  }, [trackId]);

  return (
    <>
      {/* Fixed, so the sections scroll under it. */}
      <div
        className={`fixed inset-x-0 bottom-0 z-50 border-t border-line bg-canvas px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] transition-transform duration-250 sm:hidden ${
          ctaVisible ? "translate-y-[120%]" : "translate-y-0"
        }`}
        aria-hidden={ctaVisible}
      >
        <ConnectButton tabIndex={ctaVisible ? -1 : 0} className={`${btnPrimary} w-full`}>
          {mobileCta}
        </ConnectButton>
      </div>

      {/* Back to top: appears once the hero CTA scrolls away. On mobile it sits above the
          sticky CTA bar. Neutral, so coral stays on the one main action. */}
      <button
        type="button"
        onClick={() => {
          const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
          window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        }}
        aria-label={backToTop}
        aria-hidden={ctaVisible}
        tabIndex={ctaVisible ? -1 : 0}
        className={`paper-token fixed right-4 bottom-[calc(88px+env(safe-area-inset-bottom,0px))] z-50 flex h-12 w-12 items-center justify-center rounded-full border border-line-strong bg-surface text-fg transition-[opacity,transform,border-color] duration-300 hover:border-fg-muted sm:right-8 sm:bottom-8 ${
          ctaVisible ? "pointer-events-none translate-y-3 opacity-0" : "translate-y-0 opacity-100"
        }`}
      >
        <ArrowUp className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
      </button>
    </>
  );
}
