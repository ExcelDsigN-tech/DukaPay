"use client";

import { useEffect, useState, type ReactNode } from "react";

const HOLD_MS = 3500;

interface HeroAccentProps {
  children: ReactNode;
  /** Take turns with the accent phrase, on a loop. */
  alternates: string[];
}

/** The one coral phrase in the hero headline. Screen readers only ever hear the main phrase. */
export function HeroAccent({ children, alternates }: HeroAccentProps) {
  const phrases = [children, ...alternates];
  const count = phrases.length;
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) return;

    const atTop = () => window.scrollY < 80;
    const timer = setInterval(() => {
      if (atTop()) setStep((step) => step + 1);
    }, HOLD_MS);
    // Scrolling starts the shop's story, so rest on the main phrase until they come back up.
    const settle = () => {
      if (!atTop()) setStep((step) => Math.ceil(step / count) * count);
    };
    window.addEventListener("scroll", settle, { passive: true });
    return () => {
      clearInterval(timer);
      window.removeEventListener("scroll", settle);
    };
  }, [count]);

  return (
    // Stacked in one grid cell, so the widest phrase holds the space and nothing jumps.
    <em className="inline-grid whitespace-nowrap text-left text-accent-text not-italic">
      {phrases.map((phrase, index) => {
        const isCurrent = index === step % count;
        const isLeaving = step > 0 && index === (step - 1) % count;
        return (
          <span
            key={index}
            aria-hidden={index > 0 || undefined}
            className={`col-start-1 row-start-1 transition-[opacity,translate] duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${
              isCurrent
                ? "translate-y-0 opacity-100"
                : isLeaving
                  ? "-translate-y-[0.4em] opacity-0"
                  : "translate-y-[0.4em] opacity-0"
            }`}
          >
            {phrase}
          </span>
        );
      })}
    </em>
  );
}
