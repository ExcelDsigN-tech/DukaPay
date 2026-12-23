"use client";

import dynamic from "next/dynamic";

const LandingScrollAids = dynamic(
  () => import("./LandingScrollAids").then((module) => module.LandingScrollAids),
  { ssr: false },
);

interface DeferredLandingScrollAidsProps {
  ctaId: string;
  trackId: string;
  mobileCta: string;
  backToTop: string;
}

export function DeferredLandingScrollAids(props: DeferredLandingScrollAidsProps) {
  return <LandingScrollAids {...props} />;
}
