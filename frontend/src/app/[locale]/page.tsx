"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useWalletStore, selectIsWalletConnected } from "../stores/useWalletStore";
import { useWalletConnectAction } from "../hooks/useWalletConnectAction";
import { LandingPage } from "../components/landing/LandingPage";
import { DashboardSkeleton } from "../components/skeletons/DashboardSkeleton";

// Signed-out visitors only see the landing page, so the dashboard, its data hooks and the app
// chrome (Sidebar, Header, BottomNav, framer-motion) load on demand once a wallet connects,
// instead of on the landing page's critical path (LCP/TBT/TTI, issues #939, #940, #964).
// App routes get the chrome statically from the (app) layout.
const HomeDashboard = dynamic(
  () =>
    Promise.all([import("./HomeDashboard"), import("../components/global_ui/DashboardShell")]).then(
      ([{ HomeDashboard: Dashboard }, { DashboardShell }]) =>
        function HomeDashboardWithChrome() {
          return (
            <DashboardShell>
              <Dashboard />
            </DashboardShell>
          );
        },
    ),
  { loading: () => <DashboardSkeleton /> },
);

export default function Home() {
  const t = useTranslations("HomePage");
  const isConnected = useWalletStore(selectIsWalletConnected);
  const connectWithFeedback = useWalletConnectAction();

  if (isConnected) {
    return <HomeDashboard />;
  }

  return (
    <main className="min-h-screen" aria-label={t("landingLabel")}>
      <LandingPage
        onConnect={() => {
          void connectWithFeedback();
        }}
      />
    </main>
  );
}
