import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { LandingPage } from "../components/landing/LandingPage";
import { HomeGate } from "./HomeGate";

// Server-rendered, so the landing page arrives as HTML and React hydrates only its few
// interactive parts (issue #966). Content delivery prioritizes the h1 (LCP element) paint.
export default async function Home() {
  const t = await getTranslations("HomePage");
  const { nav, network } = (await getMessages()).Landing;

  return (
    <HomeGate>
      <main className="min-h-screen" aria-label={t("landingLabel")}>
        {/* Only the messages the landing page's browser code reads (nav menu, diagram). */}
        <NextIntlClientProvider messages={{ Landing: { nav, network } }}>
          <LandingPage />
        </NextIntlClientProvider>
      </main>
    </HomeGate>
  );
}
