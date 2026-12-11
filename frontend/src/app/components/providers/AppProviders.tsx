"use client";

import type { ReactNode } from "react";
import { QueryProvider } from "./QueryProvider";
import { WalletProvider } from "./WalletProvider";
import { GlobalOverlays } from "../global_ui/GlobalOverlays";
import { ErrorBoundary } from "../global_ui/ErrorBoundary";

/**
 * Wallet, data cache, toasts and modals for the app. App routes get it from their layout; the
 * signed-out home page loads it only once a visitor connects, so none of it runs before the
 * landing page paints (LCP, issue #966).
 */
export function AppProviders({ children }: { children?: ReactNode }) {
  return (
    <QueryProvider>
      <WalletProvider>
        <ErrorBoundary scope="active page" variant="section">
          {children}
        </ErrorBoundary>
      </WalletProvider>
      <GlobalOverlays />
    </QueryProvider>
  );
}
