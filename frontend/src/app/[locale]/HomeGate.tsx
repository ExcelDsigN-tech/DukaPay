"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { useWalletStore, selectIsWalletConnected } from "../stores/useWalletStore";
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

/** Shows the server-rendered landing page until a wallet connects, then the dashboard. */
export function HomeGate({ children }: { children: ReactNode }) {
  const isConnected = useWalletStore(selectIsWalletConnected);
  return isConnected ? <HomeDashboard /> : children;
}
