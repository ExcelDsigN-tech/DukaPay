"use client";

import { Toaster as SonnerToaster } from "sonner";
import { useEffect, useState } from "react";

/**
 * Toast notification component using Sonner.
 * Provides a clean, accessible toast system with dark mode support.
 */
export function Toaster() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true); // eslint-disable-line react-hooks/set-state-in-effect -- SSR mount detection
  }, []);

  if (!mounted) return null;

  return (
    <SonnerToaster
      position="top-right"
      expand={false}
      richColors
      closeButton
      duration={4000}
      toastOptions={{
        classNames: {
          toast: "rounded-xl border border-line bg-surface shadow-lg",
          title: "text-sm font-medium text-fg",
          description: "text-sm text-fg-muted",
          actionButton: "bg-primary text-on-primary hover:bg-primary-hover",
          cancelButton: "bg-subtle text-fg",
          closeButton: "bg-surface border-line text-fg-muted",
          success: "[&_[data-icon]]:text-ok",
          error: "[&_[data-icon]]:text-danger",
          warning: "[&_[data-icon]]:text-warning",
          info: "[&_[data-icon]]:text-fg-muted",
        },
      }}
    />
  );
}
