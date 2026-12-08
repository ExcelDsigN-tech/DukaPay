"use client";

import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";

/**
 * The current path with its locale prefix. The proxy serves `/` as the default-locale home
 * without a redirect, so the browser path there is `/`; this maps it to `/<locale>` so active
 * links and the landing check treat both the same.
 */
export function useLocalePathname(): string {
  const pathname = usePathname();
  const locale = useLocale();
  return !pathname || pathname === "/" ? `/${locale}` : pathname;
}
