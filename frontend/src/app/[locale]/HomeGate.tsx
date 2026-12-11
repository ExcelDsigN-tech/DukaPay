"use client";

import { Suspense, use, useCallback, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { NextIntlClientProvider, useLocale } from "next-intl";
import type { Locale } from "../lib/locales";
import type { Messages } from "../lib/messages";
import { useWalletStore, selectIsWalletConnected } from "../stores/useWalletStore";
import { DashboardSkeleton } from "../components/skeletons/DashboardSkeleton";
import { ConnectIntent } from "../components/landing/ConnectIntent";

// Signed-out visitors only see the landing page, so the dashboard, its data hooks, the app
// chrome (Sidebar, Header, BottomNav, framer-motion) and the app providers (wallet, data,
// overlays) load on demand, instead of on the landing page's critical path (LCP/TBT/TTI,
// issues #939, #940, #964, #966). App routes get them statically from the (app) layout.
const HomeDashboard = dynamic(
  () =>
    Promise.all([
      import("./HomeDashboard"),
      import("../components/global_ui/DashboardShell"),
      import("../components/providers/AppProviders"),
      import("../lib/messages"),
    ]).then(
      ([{ HomeDashboard: Dashboard }, { DashboardShell }, { AppProviders }, { loadMessages }]) => {
        // The landing page ships only its own messages, so the dashboard loads the rest here.
        const loaded = new Map<string, Promise<Messages>>();
        function DashboardMessages({ children }: { children: ReactNode }) {
          const locale = useLocale() as Locale;
          if (!loaded.has(locale)) loaded.set(locale, loadMessages(locale));
          return (
            <NextIntlClientProvider locale={locale} messages={use(loaded.get(locale)!)}>
              {children}
            </NextIntlClientProvider>
          );
        }
        return function HomeDashboardWithChrome() {
          return (
            <Suspense fallback={<DashboardSkeleton />}>
              <DashboardMessages>
                <AppProviders>
                  <DashboardShell>
                    <Dashboard />
                  </DashboardShell>
                </AppProviders>
              </DashboardMessages>
            </Suspense>
          );
        };
      },
    ),
  { loading: () => <DashboardSkeleton /> },
);

// Loaded on the first Connect click: the providers, then the usual connect flow and toasts.
const LazyConnect = dynamic(
  () =>
    Promise.all([
      import("../components/providers/AppProviders"),
      import("../components/landing/LandingConnect"),
    ]).then(
      ([{ AppProviders }, { LandingConnect }]) =>
        function LazyConnectWithProviders({ request }: { request: number }) {
          return (
            <AppProviders>
              <LandingConnect request={request} />
            </AppProviders>
          );
        },
    ),
  { ssr: false },
);

/** Shows the server-rendered landing page until a wallet connects, then the dashboard. */
export function HomeGate({ children }: { children: ReactNode }) {
  const isConnected = useWalletStore(selectIsWalletConnected);
  const [connectRequests, setConnectRequests] = useState(0);
  const requestConnect = useCallback(() => setConnectRequests((n) => n + 1), []);

  if (isConnected) return <HomeDashboard />;

  return (
    <ConnectIntent.Provider value={requestConnect}>
      {children}
      {connectRequests > 0 && <LazyConnect request={connectRequests} />}
    </ConnectIntent.Provider>
  );
}
