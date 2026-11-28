import { act } from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { FinancialPerformanceDashboard } from "./FinancialPerformanceDashboard";

jest.mock("next-intl", () => ({ useLocale: () => "en" }));

// Charts load client-only (ssr: false); they are not part of the hydrated markup.
jest.mock("next/dynamic", () => () => () => null);

jest.mock("@/app/hooks/useApi", () => {
  const idle = () => ({ data: undefined, isLoading: false, error: null, refetch: jest.fn() });
  return {
    useCreditScoreHistory: idle,
    useYieldHistory: idle,
    useLoans: idle,
    usePoolStats: idle,
    useDepositorPortfolio: idle,
  };
});

describe("FinancialPerformanceDashboard demo data", () => {
  it.each(["borrower", "lender"] as const)(
    "hydrates the %s view without a server/client mismatch",
    async (userType) => {
      const ui = <FinancialPerformanceDashboard userId="demo_user" userType={userType} />;
      const container = document.createElement("div");
      container.innerHTML = renderToString(ui);
      document.body.appendChild(container);

      const onRecoverableError = jest.fn();
      await act(async () => {
        hydrateRoot(container, ui, { onRecoverableError });
      });

      expect(onRecoverableError).not.toHaveBeenCalled();
      container.remove();
    },
  );
});
