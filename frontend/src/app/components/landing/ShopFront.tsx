import type { ReactNode } from "react";
import styles from "./LandingHero.module.css";

interface ShopFrontProps {
  className: string;
  sizes: string;
  /** The hero shop is the largest paint, so it loads ahead of the scripts (LCP budget). */
  priority?: boolean;
  children?: ReactNode;
}

/** The 3D clay shop, decorative. Drawn with its shutter up; children sit on top of it. */
export function ShopFront({ className, sizes, priority, children }: ShopFrontProps) {
  return (
    <div className={className} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        // Before src, or Safari can start loading eagerly.
        loading={priority ? undefined : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        sizes={sizes}
        srcSet="/hero/shop-720.webp 720w, /hero/shop-1280.webp 1280w"
        src="/hero/shop-1280.webp"
        width={1280}
        height={1280}
        alt=""
        className={styles.shopImage}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        loading={priority ? undefined : "lazy"}
        src="/brand/dukapay-logo-deep-teal.svg"
        alt=""
        className={styles.sign}
      />
      {children}
    </div>
  );
}
