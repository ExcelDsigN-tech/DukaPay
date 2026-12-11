import type { ReactNode } from "react";
import { DashboardShell } from "../../components/global_ui/DashboardShell";
import { AppProviders } from "../../components/providers/AppProviders";

// App routes get the full chrome (Sidebar, Header, BottomNav) from a static import, so they
// hydrate without delay. The signed-out home page lives outside this group and doesn't
// download any of it (Lighthouse LCP/TTI, issue #964).
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppProviders>
      <DashboardShell>{children}</DashboardShell>
    </AppProviders>
  );
}
