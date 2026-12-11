"use client";

import { useEffect, useRef } from "react";
import { useWalletConnectAction } from "../../hooks/useWalletConnectAction";

/** Runs the normal connect flow once per click on a landing Connect button. */
export function LandingConnect({ request }: { request: number }) {
  const connect = useWalletConnectAction();
  const handled = useRef(0);

  useEffect(() => {
    if (handled.current === request) return;
    handled.current = request;
    void connect();
  }, [request, connect]);

  return null;
}
