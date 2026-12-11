import { LandingHero } from "./LandingHero";
import { LandingSections } from "./LandingSections";
import styles from "./LandingHero.module.css";

export function LandingPage() {
  return (
    <div className="bg-canvas pb-[calc(76px+env(safe-area-inset-bottom,0px))] text-fg sm:pb-0">
      <LandingHero />
      <div className={styles.cover}>
        <LandingSections />
      </div>
    </div>
  );
}
