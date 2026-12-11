"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUp } from "lucide-react";
import { ThemeToggle } from "../ui/ThemeToggle";
import { HeroAccent } from "./HeroAccent";
import { LandingNavMenu } from "./LandingNavMenu";
import { ShopFront } from "./ShopFront";
import styles from "./LandingHero.module.css";

interface LandingHeroProps {
  onConnect: () => void;
}

const btnBase =
  "inline-flex items-center justify-center gap-2.5 whitespace-nowrap font-semibold transition-[color,background-color,border-color,scale] duration-150 motion-safe:active:scale-[0.97] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-link focus-visible:ring-offset-2 focus-visible:ring-offset-canvas";
const btnPrimary = `${btnBase} h-[52px] rounded-xl bg-primary px-6 text-base text-on-primary hover:bg-primary-hover`;
const btnGhost = `${btnBase} h-[52px] rounded-xl border border-line-strong px-6 text-base text-fg hover:border-fg-muted`;

export function LandingHero({ onConnect }: LandingHeroProps) {
  const t = useTranslations("Landing");
  const locale = useLocale();
  const ctaRef = useRef<HTMLButtonElement>(null);
  const [ctaVisible, setCtaVisible] = useState(true);

  // Mobile only: show a sticky CTA once the hero button scrolls out of view.
  useEffect(() => {
    const cta = ctaRef.current;
    if (!cta || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) =>
      setCtaVisible(entries[0]?.isIntersecting ?? true),
    );
    io.observe(cta);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div
        className={styles.track}
        // The pinned hero can sit behind the next section, so bring it back for keyboard focus.
        onFocus={(event) => {
          if (event.target.matches(":focus-visible") && window.scrollY > window.innerHeight * 2.5) {
            window.scrollTo({ top: 0, behavior: "instant" });
          }
        }}
      >
        <div className={`${styles.stage} bg-canvas text-fg`}>
          <div className={styles.inner}>
            <header className="relative z-30 flex h-16 items-center justify-between gap-6 sm:h-[76px]">
              <Link href={`/${locale}`} aria-label={t("nav.home")} className="block leading-none">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/dukapay-logo-ivory.svg"
                  alt=""
                  className="h-8 w-auto dark:hidden"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/dukapay-logo-deep-teal.svg"
                  alt=""
                  className="hidden h-8 w-auto dark:block"
                />
              </Link>
              <LandingNavMenu />
              <div className="flex items-center gap-2.5">
                <ThemeToggle />
                <button
                  type="button"
                  onClick={onConnect}
                  className={`${btnBase} h-10 rounded-[10px] border border-line-strong px-4 text-[15px] text-fg hover:border-fg-muted`}
                >
                  {t("nav.connect")}
                </button>
              </div>
            </header>

            <section aria-labelledby="landing-hero-title" className={styles.hero}>
              <h1 id="landing-hero-title" className={`${styles.title} m-0 font-display font-bold`}>
                {t.rich("hero.title", {
                  br: () => <br />,
                  // The one accent phrase on the page, paired with the hero CTA.
                  accent: (chunks) => (
                    <HeroAccent alternates={[t("hero.accent2"), t("hero.accent3")]}>
                      {chunks}
                    </HeroAccent>
                  ),
                })}
              </h1>
              <div className={`${styles.copy} flex flex-col gap-6`}>
                <p className="m-0 max-w-[34em] text-[17px] leading-normal text-fg-muted">
                  {t("hero.tagline")}
                </p>
                <div className={`${styles.actions} flex flex-col gap-3 sm:flex-row`}>
                  <button ref={ctaRef} type="button" onClick={onConnect} className={btnPrimary}>
                    {t("hero.cta")}
                  </button>
                  <a href="#how-it-works" className={btnGhost}>
                    {t("hero.howItWorks")}
                  </a>
                </div>
              </div>
              <span
                className={`${styles.status} inline-flex items-center gap-2.5 text-[15px] text-fg`}
              >
                <i aria-hidden="true" className="block h-2 w-2 rounded-full bg-ok" />
                {t("hero.status")}
              </span>
              {/* Desktop only, as the shop opens. Restates the tagline, so it is hidden from
                  screen readers. */}
              <ul
                aria-hidden="true"
                className={`${styles.points} m-0 list-none flex-col gap-5 p-0 font-display font-semibold`}
              >
                <li>{t("hero.point1")}</li>
                <li>{t("hero.point2")}</li>
                <li>{t("hero.point3")}</li>
              </ul>
              {/* The headline, acted out: scrolling rolls the shutter up on a bank counter. */}
              <ShopFront
                className={styles.shop}
                sizes="(min-width: 1024px) 50vw, min(90vw, 560px)"
                priority
              >
                <div className={styles.bay}>
                  <div className={styles.shutter} data-testid="hero-shutter" />
                </div>
              </ShopFront>
            </section>
          </div>
        </div>
      </div>

      {/* Fixed, so the sections scroll under it. */}
      <div
        className={`fixed inset-x-0 bottom-0 z-50 border-t border-line bg-canvas px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] transition-transform duration-250 sm:hidden ${
          ctaVisible ? "translate-y-[120%]" : "translate-y-0"
        }`}
        aria-hidden={ctaVisible}
      >
        <button
          type="button"
          onClick={onConnect}
          tabIndex={ctaVisible ? -1 : 0}
          className={`${btnPrimary} w-full`}
        >
          {t("hero.mobileCta")}
        </button>
      </div>

      {/* Back to top: appears once the hero CTA scrolls away. On mobile it sits above the
          sticky CTA bar. Neutral, so coral stays on the one main action. */}
      <button
        type="button"
        onClick={() => {
          const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
          window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        }}
        aria-label={t("backToTop")}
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
