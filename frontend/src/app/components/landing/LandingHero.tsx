import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ThemeToggle } from "../ui/ThemeToggle";
import { ConnectButton } from "./ConnectButton";
import { btnBase, btnPrimary } from "./buttonStyles";
import { HeroAccent } from "./HeroAccent";
import { DeferredLandingScrollAids } from "./DeferredLandingScrollAids";
import { LandingMobileMenu } from "./LandingMobileMenu";
import { LandingNavMenu } from "./LandingNavMenu";
import { ShopFront } from "./ShopFront";
import styles from "./LandingHero.module.css";

const btnGhost = `${btnBase} h-[52px] rounded-xl border border-line-strong px-6 text-base text-fg hover:border-fg-muted`;

const HERO_CTA = "landing-hero-cta";
const HERO_TRACK = "landing-hero-track";

export function LandingHero() {
  const t = useTranslations("Landing");
  const locale = useLocale();

  return (
    <>
      <div id={HERO_TRACK} className={styles.track}>
        <div className={`${styles.stage} bg-canvas text-fg`}>
          <div className={styles.inner}>
            <header className="relative z-30 flex h-16 items-center justify-between gap-6 sm:h-[76px]">
              <Link
                href={`/${locale}`}
                aria-label={t("nav.home")}
                className="block shrink-0 leading-none"
              >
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
                <ConnectButton
                  // Phones keep the hero CTA right below; the header has room only for the menu.
                  className={`${btnBase} h-10 rounded-[10px] border border-line-strong px-4 text-[15px] text-fg hover:border-fg-muted max-sm:hidden`}
                >
                  {t("nav.connect")}
                </ConnectButton>
                <LandingMobileMenu />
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
                  <ConnectButton id={HERO_CTA} className={btnPrimary}>
                    {t("hero.cta")}
                  </ConnectButton>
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

      <DeferredLandingScrollAids
        ctaId={HERO_CTA}
        trackId={HERO_TRACK}
        mobileCta={t("hero.mobileCta")}
        backToTop={t("backToTop")}
      />
    </>
  );
}
