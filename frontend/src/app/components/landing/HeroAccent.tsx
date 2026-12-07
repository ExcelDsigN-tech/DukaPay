"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * The one coral phrase in the hero headline. It starts on the phrase from the title
 * (so the h1 reads correctly before hydration and for crawlers), then cycles through
 * `alternates`, redrawing a hand-drawn underline each time. Reduced motion: no cycling.
 * The h1 carries an aria-label with the plain title, so its accessible name never changes.
 */
export function HeroAccent({
  children,
  alternates,
}: {
  children: ReactNode;
  alternates: string[];
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (alternates.length === 0) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      // Skip ticks while the tab is hidden so it doesn't jump several phrases on return.
      if (document.visibilityState === "visible") {
        setIndex((i) => (i + 1) % (alternates.length + 1));
      }
    }, 2800);
    return () => window.clearInterval(id);
  }, [alternates.length]);

  return (
    <em className="relative whitespace-nowrap text-accent-text not-italic">
      <span key={index} className="animate-word-in">
        {index === 0 ? children : alternates[index - 1]}
      </span>
      <svg
        key={`line-${index}`}
        aria-hidden="true"
        viewBox="0 0 200 12"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-[0.02em] left-0 h-[0.16em] w-full overflow-visible"
      >
        {/* Hand-drawn: a slightly wavy stroke that rises at the end, not a ruled line. */}
        <path
          d="M3 8.5C28 5.5 52 9.8 84 7.2S146 4.1 170 6.4C182 7.5 191 5.6 197 3.6"
          pathLength={1}
          fill="none"
          stroke="currentColor"
          strokeWidth={3.5}
          strokeLinecap="round"
          className="animate-draw-line"
        />
      </svg>
    </em>
  );
}
