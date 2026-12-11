"use client";

import { useRef } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, Menu, X } from "lucide-react";
import { useLandingMenus } from "./LandingNavMenu";

const iconBtn =
  "flex h-10 w-10 items-center justify-center rounded-[10px] border border-line-strong text-fg transition-colors hover:border-fg-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-link";

/**
 * The landing nav below lg, where the dropdowns don't fit. A native modal dialog, so focus,
 * Escape and the backdrop come from the browser.
 */
export function LandingMobileMenu() {
  const t = useTranslations("Landing.nav");
  const menus = useLandingMenus();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const close = () => dialogRef.current?.close();

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label={t("openMenu")}
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
        className={iconBtn}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      <dialog
        ref={dialogRef}
        aria-label={t("label")}
        // Tapping the backdrop (the dialog itself, outside the panel) closes it.
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="m-0 ml-auto h-dvh max-h-none w-full max-w-[420px] border-0 border-l border-line bg-surface p-0 text-fg backdrop:bg-black/40"
      >
        <div className="flex min-h-full flex-col gap-2 px-5 pt-4 pb-8">
          <div className="flex justify-end">
            <button type="button" aria-label={t("closeMenu")} onClick={close} className={iconBtn}>
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <nav>
            {menus.map((menu) => {
              const Icon = menu.icon;
              return (
                <section key={menu.key} className="border-b border-line py-4 last:border-b-0">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-subtle">
                      <Icon className="h-[18px] w-[18px]" aria-hidden={true} />
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <h2 className="m-0 font-display text-lg font-semibold">{menu.label}</h2>
                      <p className="m-0 text-sm leading-snug text-fg-muted">{menu.description}</p>
                    </div>
                  </div>
                  <ul className="m-0 mt-2 list-none p-0 pl-12">
                    {menu.links.map((link) => (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          onClick={close}
                          className="flex items-center justify-between rounded-[10px] py-2.5 text-[15px] font-medium text-fg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-link"
                        >
                          {link.label}
                          <ArrowRight className="h-4 w-4 text-fg-muted" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </nav>
        </div>
      </dialog>
    </div>
  );
}
