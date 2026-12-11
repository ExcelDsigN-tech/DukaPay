"use client";

import { LandingHero } from "./LandingHero";
import { LandingSections } from "./LandingSections";
import { useSmoothScroll } from "./useSmoothScroll";
import styles from "./LandingHero.module.css";

interface LandingPageProps {
  onConnect: () => void;
}

export function LandingPage({ onConnect }: LandingPageProps) {
  useSmoothScroll();

  return (
    <div className="bg-canvas pb-[calc(76px+env(safe-area-inset-bottom,0px))] text-fg sm:pb-0">
      <LandingHero onConnect={onConnect} />
      <div className={styles.cover}>
        <LandingSections onConnect={onConnect} />
      </div>
    </div>
  );
}
