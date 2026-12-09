"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useVerifySession } from "../../../../hooks/useApi";
import { useUserStore } from "../../../../stores/useUserStore";

// False on the server and on the hydration render, true once the persisted
// session has been read back. Without it a hard load sees the store's initial
// `isAuthenticated: false` and redirects a signed-in admin. The persist API is
// missing on the server (no localStorage), hence the optional chaining.
const subscribeHydration = (onDone: () => void) =>
  useUserStore.persist?.onFinishHydration(onDone) ?? (() => {});
const hasHydrated = () => useUserStore.persist?.hasHydrated() ?? false;

function useUserStoreHydrated() {
  return useSyncExternalStore(subscribeHydration, hasHydrated, () => false);
}

export function useAdminGuard() {
  const router = useRouter();
  const hydrated = useUserStoreHydrated();
  const user = useUserStore((state) => state.user);
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const session = useVerifySession({ enabled: isAuthenticated });
  const role = session.data?.role ?? user?.role;
  const isChecking = !hydrated || (isAuthenticated && !role && session.isLoading);
  const isAdmin = hydrated && role === "admin";

  useEffect(() => {
    if (isChecking) return;
    if (!isAuthenticated || !isAdmin) {
      router.replace("/");
    }
  }, [isAdmin, isChecking, isAuthenticated, router]);

  return { isAdmin, isChecking };
}
