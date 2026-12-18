import type { ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ConnectButton } from "./ConnectButton";
import { HeroNetwork } from "./HeroNetwork";
import { ShopFront } from "./ShopFront";
import styles from "./LandingSections.module.css";

const REPO = "https://github.com/ExcelDsigN-tech/dukapay";

const section = "mx-auto max-w-[1440px] px-[clamp(16px,5vw,96px)] py-[clamp(72px,9vw,144px)]";
const h2 =
  "m-0 font-display text-[clamp(34px,4.6vw,66px)] font-semibold leading-[1.05] tracking-[-0.04em] text-balance text-fg";
const h3 = "m-0 font-display text-[22px] font-semibold leading-tight tracking-[-0.02em] text-fg";
const lead = "m-0 max-w-[62ch] text-lg text-fg-muted";
const note = "text-[13px] text-fg-muted";
const fakeBtn =
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold select-none";

export function LandingSections() {
  const t = useTranslations("Landing");
  const locale = useLocale();

  const problems = [
    { q: t("problem.q1"), a: t("problem.a1") },
    { q: t("problem.q2"), a: t("problem.a2") },
    { q: t("problem.q3"), a: t("problem.a3") },
  ];
  const slip = [
    [t("features.collateral"), "$625.00"],
    [t("features.haircut"), "80%"],
    [t("features.floatLimit"), "$500.00"],
    [t("features.issued"), "$180.00"],
  ];
  const rows = [
    {
      title: t("features.solvencyTitle"),
      desc: t("features.solvencyDesc"),
      photo: "safe",
      link: t("features.solvencyLink"),
      href: `${REPO}/blob/main/contracts/agent_vault/src/lib.rs`,
    },
    {
      title: t("features.pickupTitle"),
      desc: t("features.pickupDesc"),
      photo: "counter",
    },
    {
      title: t("features.loanTitleRow"),
      desc: t("features.loanDesc"),
      photo: "coins",
      link: t("features.loanLink"),
      href: `/${locale}/request-loan`,
    },
    {
      title: t("features.agentTitle"),
      desc: t("features.agentDesc"),
      photo: "phone",
      link: t("features.agentLink"),
      href: `/${locale}/agent/dashboard`,
    },
  ];
  const steps = [
    { title: t("steps.s1Title"), desc: t("steps.s1Desc") },
    { title: t("steps.s2Title"), desc: t("steps.s2Desc") },
    { title: t("steps.s3Title"), desc: t("steps.s3Desc") },
    { title: t("steps.s4Title"), desc: t("steps.s4Desc") },
  ];
  const costs = [
    { title: t("costs.networkTitle"), desc: t("costs.networkDesc") },
    { title: t("costs.interestTitle"), desc: t("costs.interestDesc") },
    { title: t("costs.extendTitle"), desc: t("costs.extendDesc") },
    { title: t("costs.lateTitle"), desc: t("costs.lateDesc") },
    { title: t("costs.agentTitle"), desc: t("costs.agentDesc") },
  ];
  const status = [
    { title: t("partners.builtTitle"), desc: t("partners.builtDesc") },
    { title: t("partners.testedTitle"), desc: t("partners.testedDesc") },
    { title: t("partners.reviewTitle"), desc: t("partners.reviewDesc") },
  ];
  const faqs = [
    { q: t("faq.q1"), a: t("faq.a1") },
    { q: t("faq.q2"), a: t("faq.a2") },
    { q: t("faq.q3"), a: t("faq.a3") },
    { q: t("faq.q4"), a: t("faq.a4") },
  ];

  return (
    <div className="bg-canvas text-fg">
      {/* ── Proof ─────────────────────────────────────────────── */}
      <section aria-label={t("proof.label")} className="border-y border-line bg-surface">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-8 gap-y-2 px-[clamp(16px,5vw,96px)] py-6">
          <p className="m-0 text-fg">{t("proof.text")}</p>
          <span className="inline-flex items-center gap-2 text-sm text-fg-muted">
            {t("proof.builtOn")}
            {/* Official Stellar logo, unaltered (stellar.org/brand-policy). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/partners/stellar-black.webp"
              alt="Stellar"
              width={80}
              height={20}
              loading="lazy"
              className="h-5 w-auto dark:hidden"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/partners/stellar-white.webp"
              alt="Stellar"
              width={80}
              height={20}
              loading="lazy"
              className="hidden h-5 w-auto dark:block"
            />
          </span>
          <OutLink href={REPO}>{t("proof.link")}</OutLink>
        </div>
      </section>

      {/* ── Problem ───────────────────────────────────────────── */}
      <section aria-labelledby="landing-problem-title" className={styles.problem}>
        <div className={`${styles.problemPin} ${section} flex flex-col gap-[clamp(32px,4vw,56px)]`}>
          <div className="flex max-w-[800px] flex-col gap-5">
            <h2 id="landing-problem-title" className={`${h2} ${styles.sweep}`}>
              <span>{t("problem.title")}</span>
            </h2>
            <p className={lead}>{t("problem.subtitle")}</p>
          </div>
          <dl className="m-0">
            {problems.map((item) => (
              <div
                key={item.q}
                className={`${styles.question} grid grid-cols-1 items-baseline gap-x-16 gap-y-2 border-t border-line-strong py-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]`}
              >
                <dt className="font-display text-[clamp(24px,3vw,44px)] leading-tight font-medium tracking-[-0.02em]">
                  {item.q}
                </dt>
                <dd className="m-0 text-lg text-fg-muted">{item.a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── Solution ──────────────────────────────────────────── */}
      <section
        aria-labelledby="landing-features-title"
        className={`border-y border-line bg-surface`}
      >
        <div
          className={`${section} grid grid-cols-1 items-start gap-[clamp(32px,6vw,96px)] lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]`}
        >
          <div className={`${styles.aside} flex min-w-0 flex-col gap-5`}>
            <h2 id="landing-features-title" className={`${h2} ${styles.sweep}`}>
              <span>{t("features.title")}</span>
            </h2>
            <p className={lead}>{t("features.subtitle")}</p>
            {/* A shop receipt: the solvency rule worked through, torn off at the bottom. */}
            <div
              role="img"
              aria-label={t("features.previewLabel")}
              className={`${styles.print} paper-token mt-5 max-w-[420px]`}
            >
              <div
                aria-hidden="true"
                className="bg-subtle px-6 pt-6 pb-10 [mask:conic-gradient(from_-45deg_at_bottom,#0000,#000_1deg_89deg,#0000_90deg)_50%/16px_100%]"
              >
                <span className="font-display text-xl font-semibold">
                  {t("features.floatTitle")}
                </span>
                <dl className="m-0 mt-4 flex flex-col gap-3 border-t border-dashed border-line-strong py-4 text-[15px]">
                  {slip.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4">
                      <dt className="text-fg-muted">{label}</dt>
                      <dd className="m-0 font-mono tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex items-baseline justify-between gap-4 border-t border-dashed border-line-strong pt-4">
                  <span className="font-semibold">{t("features.headroom")}</span>
                  <span className="font-display text-[clamp(28px,3vw,40px)] leading-none font-semibold tracking-[-0.03em] tabular-nums">
                    $320.00
                  </span>
                </div>
              </div>
            </div>
            <span className={note}>{t("features.previewNote")}</span>
          </div>

          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((row) => (
              <li
                key={row.title}
                className={`${styles.benefit} grid grid-cols-1 items-center gap-x-10 gap-y-6 border-t border-line py-8 first:border-t-0 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]`}
              >
                <div className="flex flex-col gap-3">
                  <h3 className={`${h3} text-[clamp(24px,2.6vw,38px)]`}>{row.title}</h3>
                  <p className="m-0 max-w-[52ch] text-lg text-fg-muted">{row.desc}</p>
                  {row.href && (
                    <Link
                      href={row.href}
                      className="group inline-flex w-fit items-center gap-1.5 font-semibold text-link hover:underline"
                    >
                      {row.link}
                      <ArrowRight
                        className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                    </Link>
                  )}
                </div>
                {/* Decorative: the heading says what the photo shows. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  loading="lazy"
                  sizes="(min-width: 1280px) 320px, (min-width: 640px) 480px, 300px"
                  srcSet={`/landing/features/${row.photo}-640.webp 640w, /landing/features/${row.photo}-1120.webp 1120w`}
                  src={`/landing/features/${row.photo}-640.webp`}
                  width={640}
                  height={480}
                  alt=""
                  className={`${styles.photo} aspect-[4/3] h-auto w-full max-w-[300px] sm:max-w-[480px] rounded-2xl object-cover`}
                />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Trust ─────────────────────────────────────────────── */}
      <section
        aria-labelledby="landing-trust-title"
        // Dark in both themes: the class flips every colour token inside.
        className={`dark bg-canvas text-fg ${styles.panel}`}
      >
        <div
          className={`${section} grid grid-cols-1 items-center gap-[clamp(32px,6vw,96px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]`}
        >
          <div className="flex min-w-0 flex-col gap-4">
            <h2 id="landing-trust-title" className={`${h2} ${styles.sweep}`}>
              <span>{t("trust.title")}</span>
            </h2>
            <p className={lead}>{t("trust.subtitle")}</p>
            <div className="pt-2">
              <TrustItem title={t("trust.testnetTitle")} desc={t("trust.testnetDesc")} />
              <TrustItem title={t("trust.stellarTitle")} desc={t("trust.stellarDesc")} />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <div
              role="img"
              aria-label={t("trust.previewLabel")}
              className={`${styles.tilt} flex flex-col gap-[18px] rounded-[24px] border border-line bg-surface p-[clamp(24px,3vw,40px)] shadow-2xl`}
            >
              <div aria-hidden="true" className="contents">
                <h3 className={`${h3} text-xl`}>{t("trust.reviewTitle")}</h3>
                <div>
                  <ReviewRow label={t("trust.reviewRepay")} value="−$120.00" />
                  <ReviewRow label={t("trust.reviewBalance")} value="−$120.00" negative />
                  <ReviewRow label={t("trust.reviewFee")} value="0.00001 XLM" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <span
                    className={`${fakeBtn} h-[46px] border border-line-strong px-2 text-[15px] text-fg`}
                  >
                    {t("trust.cancel")}
                  </span>
                  <span
                    className={`${fakeBtn} h-[46px] bg-support px-2 text-[15px] text-on-support`}
                  >
                    {t("trust.sign")}
                  </span>
                </div>
              </div>
            </div>
            <span className={`${note} self-end`}>{t("trust.previewNote")}</span>
          </div>
        </div>
      </section>

      {/* ── Costs ─────────────────────────────────────────────── */}
      <section aria-labelledby="landing-costs-title">
        <div
          className={`${section} grid grid-cols-1 items-start gap-[clamp(32px,6vw,96px)] lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]`}
        >
          <div className="flex flex-col gap-5">
            <h2 id="landing-costs-title" className={`${h2} ${styles.sweep}`}>
              <span>{t("costs.title")}</span>
            </h2>
            <p className={lead}>{t("costs.subtitle")}</p>
          </div>
          <dl className="m-0">
            {costs.map((item) => (
              <div
                key={item.title}
                className={`${styles.rise} grid grid-cols-1 gap-x-10 gap-y-1 border-b border-line py-5 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]`}
              >
                <dt className="text-lg font-semibold text-fg">{item.title}</dt>
                <dd className="m-0 text-fg-muted">{item.desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── How it works ──────────────────────────────────────── */}
      <section
        id="how-it-works"
        aria-labelledby="landing-steps-title"
        className="scroll-mt-4 border-y border-line bg-surface"
      >
        <div className={`${section} flex flex-col gap-[clamp(32px,4vw,56px)]`}>
          <h2 id="landing-steps-title" className={`${h2} ${styles.sweep}`}>
            <span>{t("steps.title")}</span>
          </h2>
          <ol
            className={`${styles.steps} m-0 grid list-none grid-cols-1 gap-x-6 gap-y-8 p-0 sm:grid-cols-2 lg:grid-cols-4`}
          >
            {steps.map((item, index) => (
              <li
                key={item.title}
                className={`${styles.step} flex flex-col gap-2 border-t border-line-strong pt-4`}
              >
                <span aria-hidden="true" className="font-mono text-fg-muted">
                  {index + 1}
                </span>
                <h3 className={h3}>{item.title}</h3>
                <p className="m-0 text-fg-muted">{item.desc}</p>
              </li>
            ))}
          </ol>
          <div className="mx-auto w-full max-w-[860px]">
            <HeroNetwork />
          </div>
        </div>
      </section>

      {/* ── FAQ ───────────────────────────────────────────────── */}
      <section aria-labelledby="landing-faq-title">
        <div
          className={`${section} grid grid-cols-1 items-start gap-[clamp(32px,6vw,96px)] lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]`}
        >
          <h2 id="landing-faq-title" className={`${h2} ${styles.sweep}`}>
            <span>{t("faq.title")}</span>
          </h2>
          <div>
            {faqs.map((item) => (
              <details
                key={item.q}
                className={`${styles.faq} ${styles.rise} group border-b border-line`}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-5 text-lg font-semibold text-fg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-link [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronDown
                    className="h-5 w-5 shrink-0 text-fg-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </summary>
                <p className="m-0 max-w-[62ch] pb-5 text-fg-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── Partners ──────────────────────────────────────────── */}
      <section
        aria-labelledby="landing-partners-title"
        className={`border-t border-line bg-surface`}
      >
        <div className={`${section} flex flex-col gap-[clamp(32px,4vw,56px)]`}>
          <div className="flex max-w-[800px] flex-col gap-5">
            <h2 id="landing-partners-title" className={`${h2} ${styles.sweep}`}>
              <span>{t("partners.title")}</span>
            </h2>
            <p className={lead}>{t("partners.subtitle")}</p>
          </div>
          <div className="grid grid-cols-1 gap-x-6 gap-y-8 md:grid-cols-3">
            {status.map((item) => (
              <div
                key={item.title}
                className={`${styles.rise} flex flex-col gap-2 border-t border-line-strong pt-4`}
              >
                <h3 className={h3}>{item.title}</h3>
                <p className="m-0 text-fg-muted">{item.desc}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <OutLink href={REPO}>{t("partners.code")}</OutLink>
            <OutLink href={`${REPO}/issues`}>{t("partners.contact")}</OutLink>
          </div>
        </div>
      </section>

      {/* ── Final call to action ──────────────────────────────── */}
      <section
        aria-labelledby="landing-gates-title"
        // Dark in both themes: the shop, lit up at night.
        className={`dark overflow-clip bg-canvas text-fg ${styles.panel}`}
      >
        <div className={`${section} flex flex-col items-center gap-6 pb-0 text-center`}>
          <h2 id="landing-gates-title" className={`${h2} ${styles.sweep} max-w-[18ch]`}>
            <span>{t("gates.title")}</span>
          </h2>
          <p className={lead}>{t("gates.subtitle")}</p>
          <ConnectButton className="mt-2 inline-flex h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-primary px-8 text-lg font-semibold text-on-primary transition-[color,background-color,border-color,scale] duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-link focus-visible:ring-offset-2 focus-visible:ring-offset-canvas motion-safe:active:scale-[0.97] sm:w-auto">
            {t("gates.cta")}
          </ConnectButton>
          <ShopFront className={styles.finaleShop} sizes="min(760px, 88vw)" />
        </div>
      </section>

      {/* ── Footer ────────────────────────────────────────────── */}
      <footer className={`mx-auto max-w-[1440px] px-[clamp(16px,5vw,96px)]`}>
        <div className="flex flex-col gap-10 pt-12 pb-8">
          <div className="flex flex-wrap justify-between gap-12">
            <div className="flex max-w-[340px] flex-col gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/dukapay-logo-ivory.svg"
                alt="DukaPay"
                loading="lazy"
                className="h-7 w-auto self-start dark:hidden"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/dukapay-logo-deep-teal.svg"
                alt="DukaPay"
                loading="lazy"
                className="hidden h-7 w-auto self-start dark:block"
              />
              <p className="m-0 text-fg-muted">{t("footer.tagline")}</p>
            </div>
            <div className="flex flex-wrap gap-20 max-sm:gap-10">
              <FooterColumn title={t("footer.product")}>
                <FooterLink href={`/${locale}/request-loan`}>{t("nav.borrow")}</FooterLink>
                <FooterLink href={`/${locale}/send-remittance`}>{t("nav.send")}</FooterLink>
                <FooterLink href={`/${locale}/lend`}>{t("nav.lend")}</FooterLink>
                <FooterLink href={`/${locale}/kingdom`}>{t("nav.kingdom")}</FooterLink>
                <FooterLink href={`/${locale}/solvency`}>{t("footer.solvency")}</FooterLink>
              </FooterColumn>
              <FooterColumn title={t("footer.openSource")}>
                <a
                  href={REPO}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[15px] text-fg-muted hover:text-fg"
                >
                  {t("footer.github")}
                </a>
              </FooterColumn>
            </div>
          </div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-6 text-sm text-fg-muted">
            <span>{t("footer.copyright", { year: new Date().getFullYear() })}</span>
            <span>{t("footer.disclaimer")}</span>
          </div>
          <p className="m-0 max-w-[90ch] text-xs text-fg-muted">{t("footer.stellarNotice")}</p>
        </div>
      </footer>
    </div>
  );
}

function TrustItem({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="flex flex-col gap-2 border-t border-line py-5 first:border-t-0">
      <h3 className={`${h3} text-xl`}>{title}</h3>
      <p className="m-0 max-w-[62ch] text-fg-muted">{desc}</p>
    </div>
  );
}

function ReviewRow({
  label,
  value,
  negative,
}: {
  label: string;
  value: string;
  negative?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4 border-b border-line py-[13px] text-[15px] text-fg-muted">
      <span>{label}</span>
      <strong className={`font-mono font-normal ${negative ? "text-danger" : "text-fg"}`}>
        {value}
      </strong>
    </div>
  );
}

function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group inline-flex items-center gap-1.5 font-semibold text-link hover:underline"
    >
      {children}
      <ArrowRight
        className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
        aria-hidden="true"
      />
    </a>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <strong className="text-[15px]">{title}</strong>
      {children}
    </div>
  );
}

function FooterLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-[15px] text-fg-muted hover:text-fg">
      {children}
    </Link>
  );
}
