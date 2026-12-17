import type { Metadata } from "next";
import { buildPageMetadata } from "../../lib/metadata";
import { SolvencyPageClient } from "./SolvencyPageClient";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  return buildPageMetadata({
    locale,
    path: "/solvency",
    title: "Public Agent Solvency | DukaPay",
    description:
      "View agent float, collateral, and the live on-chain solvency invariant across the DukaPay network.",
  });
}

export default function SolvencyPage() {
  return <SolvencyPageClient />;
}
