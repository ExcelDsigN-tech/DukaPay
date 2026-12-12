"use client";

import { useRef } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import { useLandingMenus } from "./LandingNavMenu";
import styles from "./LandingMobileMenu.module.css";

const iconBtn =
  "flex h-10 w-10 items-center justify-center rounded-[10px] border border-line-strong text-fg transition-colors hover:border-fg-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-link";

/**
 * The landing nav below lg, where the dropdowns don't fit. A native modal dialog, so focus,
 * Escape and the backdrop come from the browser. Each group is a collapsed <details>: a tap
 * opens it, and scrolling down opens each group whose header has come fully into view.
 */
export function LandingMobileMenu() {
  const t = useTranslations("Landing.nav");
  const menus = useLandingMenus();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lastScrollTop = useRef(0);
  const close = () => dialogRef.current?.close();

  // Only while scrolling down, so the panel never jumps under a finger moving back up, and
  // nothing closes on its own.
  const openGroupsInView = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const scrollingDown = dialog.scrollTop > lastScrollTop.current;
    lastScrollTop.current = dialog.scrollTop;
    if (!scrollingDown) return;
    const top = dialog.getBoundingClientRect().top;
    const bottom = top + dialog.clientHeight;
    for (const group of dialog.querySelectorAll<HTMLDetailsElement>("details:not([open])")) {
      const at = group.getBoundingClientRect().top;
      // The header (one 68px row) is fully in view.
      if (at >= top && at + 68 <= bottom) group.open = true;
    }
  };

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label={t("openMenu")}
        aria-haspopup="dialog"
        onClick={() => {
          lastScrollTop.current = 0;
          dialogRef.current?.showModal();
        }}
        className={iconBtn}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      <dialog
        ref={dialogRef}
        aria-label={t("label")}
        onScroll={openGroupsInView}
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
                <details
                  key={menu.key}
                  className={`${styles.group} group border-b border-line last:border-b-0`}
                >
                  <summary className="flex cursor-pointer list-none items-center gap-3 rounded-[10px] py-4 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-link [&::-webkit-details-marker]:hidden">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-subtle">
                      <Icon className="h-[18px] w-[18px]" aria-hidden={true} />
                    </span>
                    <span className="flex-1 font-display text-lg font-semibold">{menu.label}</span>
                    <ChevronDown
                      className="h-5 w-5 shrink-0 text-fg-muted transition-transform duration-300 group-open:rotate-180 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="pb-4 pl-12">
                    <p className="m-0 text-sm leading-snug text-fg-muted">{menu.description}</p>
                    <ul className="m-0 mt-2 list-none p-0">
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
                  </div>
                </details>
              );
            })}
          </nav>
        </div>
      </dialog>
    </div>
  );
}
