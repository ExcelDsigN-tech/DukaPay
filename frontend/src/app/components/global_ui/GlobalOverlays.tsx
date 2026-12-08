"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useToastStore } from "../../stores/useToastStore";
import { useGamificationStore } from "../../stores/useGamificationStore";

// These overlays draw nothing until a toast, level-up or XP event fires, and each pulls in
// framer-motion. Each one loads the first time its store has something to show, then stays
// mounted so exit animations play. Loading them on every route right after hydration was
// the last long task on the home page and set Lighthouse's TTI (issues #939, #940, #965).
const Toaster = dynamic(() => import("../ui/Toaster").then((m) => m.Toaster), { ssr: false });
const LevelUpModal = dynamic(
  () => import("../gamification/LevelUpModal").then((m) => m.LevelUpModal),
  { ssr: false },
);
const GlobalXPGain = dynamic(() => import("./GlobalXPGain").then((m) => m.GlobalXPGain), {
  ssr: false,
});

// True from the first render where `now` is true, and from then on.
function useLatch(now: boolean): boolean {
  const [seen, setSeen] = useState(now);
  if (now && !seen) setSeen(true);
  return seen || now;
}

export function GlobalOverlays() {
  const hasToasts = useLatch(useToastStore((s) => s.toasts.length > 0));
  const levelUp = useLatch(useGamificationStore((s) => s.showLevelUpModal));
  const xpGain = useLatch(useGamificationStore((s) => s.recentXPGain !== null));

  return (
    <>
      {hasToasts && <Toaster />}
      {levelUp && <LevelUpModal />}
      {xpGain && <GlobalXPGain />}
    </>
  );
}
