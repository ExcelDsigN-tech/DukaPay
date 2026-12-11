"use client";

import type { ReactNode } from "react";
import { useWalletConnectAction } from "../../hooks/useWalletConnectAction";

export const btnBase =
  "inline-flex items-center justify-center gap-2.5 whitespace-nowrap font-semibold transition-[color,background-color,border-color,scale] duration-150 motion-safe:active:scale-[0.97] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-link focus-visible:ring-offset-2 focus-visible:ring-offset-canvas";
export const btnPrimary = `${btnBase} h-[52px] rounded-xl bg-primary px-6 text-base text-on-primary hover:bg-primary-hover`;

interface ConnectButtonProps {
  className: string;
  children: ReactNode;
  id?: string;
  tabIndex?: number;
}

/** The landing page's wallet button. The page around it renders on the server. */
export function ConnectButton({ className, children, id, tabIndex }: ConnectButtonProps) {
  const connect = useWalletConnectAction();

  return (
    <button
      id={id}
      type="button"
      tabIndex={tabIndex}
      onClick={() => void connect()}
      className={className}
    >
      {children}
    </button>
  );
}
