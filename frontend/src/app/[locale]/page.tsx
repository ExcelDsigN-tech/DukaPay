import { useTranslations } from "next-intl";
import { LandingPage } from "../components/landing/LandingPage";
import { HomeGate } from "./HomeGate";

// Server-rendered, so the landing page arrives as HTML and React hydrates only its few
// interactive parts (issue #966).
export default function Home() {
  const t = useTranslations("HomePage");

  return (
    <HomeGate>
      <main className="min-h-screen" aria-label={t("landingLabel")}>
        <LandingPage />
      </main>
    </HomeGate>
  );
}
