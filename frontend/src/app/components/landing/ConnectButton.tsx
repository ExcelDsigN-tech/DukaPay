"use client";

import { useContext, type ReactNode } from "react";
import { ConnectIntent } from "./ConnectIntent";

interface ConnectButtonProps {
  className: string;
  children: ReactNode;
  id?: string;
  tabIndex?: number;
}

/** The landing page's wallet button. The page around it renders on the server. */
export function ConnectButton({ className, children, id, tabIndex }: ConnectButtonProps) {
  const requestConnect = useContext(ConnectIntent);

  return (
    <button
      id={id}
      type="button"
      tabIndex={tabIndex}
      onClick={requestConnect}
      className={className}
    >
      {children}
    </button>
  );
}
