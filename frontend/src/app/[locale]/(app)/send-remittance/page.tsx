"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { RemittanceForm } from "../../../components/remittance/RemittanceForm";
import { useWalletStore, selectIsWalletConnected } from "../../../stores/useWalletStore";
import { ErrorBoundary } from "../../../components/global_ui/ErrorBoundary";

const FAQ_KEYS = ["address", "duration", "fees", "creditScore", "wrongAddress"] as const;

export default function SendRemittancePage() {
  const t = useTranslations("SendRemittance");
  const router = useRouter();
  const locale = useLocale();
  const isConnected = useWalletStore(selectIsWalletConnected);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleSuccess = () => {
    setIsSubmitted(true);
    // Redirect to remittances page after 2 seconds
    setTimeout(() => {
      router.push(`/${locale}/remittances`);
    }, 2000);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-6">
        <button
          onClick={() => router.back()}
          className="mb-4 inline-flex items-center gap-1.5 rounded px-1 text-sm text-fg-muted transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          {t("back")}
        </button>
        <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
        <p className="mt-1 text-sm text-fg-muted">{t("subtitle")}</p>
      </header>

      {!isConnected && (
        <ErrorBoundary scope="wallet connection warning" variant="section">
          <div className="mb-6 rounded-2xl border border-warning-border bg-warning-bg px-5 py-4">
            <p className="text-sm text-fg">{t("connectWallet")}</p>
          </div>
        </ErrorBoundary>
      )}

      {isSubmitted && (
        <ErrorBoundary scope="success message" variant="section">
          <div className="mb-6 rounded-2xl border border-line bg-surface px-5 py-4">
            <p className="text-sm text-ok">{t("success")}</p>
          </div>
        </ErrorBoundary>
      )}

      <ErrorBoundary scope="remittance form" variant="section">
        <RemittanceForm onSuccess={handleSuccess} />
      </ErrorBoundary>

      <ErrorBoundary scope="faq section" variant="section">
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-medium text-fg">{t("faq.title")}</h2>
          <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {FAQ_KEYS.map((key) => (
              <details key={key} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-fg">
                  <span>{t(`faq.${key}.q`)}</span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-fg-muted transition-transform group-open:rotate-180"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </summary>
                <p className="mt-3 text-sm text-fg-muted">{t(`faq.${key}.a`)}</p>
              </details>
            ))}
          </div>
        </section>
      </ErrorBoundary>
    </div>
  );
}
