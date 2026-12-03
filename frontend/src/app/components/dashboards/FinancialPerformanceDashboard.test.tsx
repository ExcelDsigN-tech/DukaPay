import { act } from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { render, screen } from "@testing-library/react";
import { FinancialPerformanceDashboard } from "./FinancialPerformanceDashboard";

jest.mock("next-intl", () => ({ useLocale: () => "en" }));

// Charts load client-only (ssr: false); they are not part of the hydrated markup.
jest.mock("next/dynamic", () => () => () => null);

const WALLET = "GCJPBXSE6WCQDCEYZW6C3YVZCSSCHC4AE72L5KWKCYL2CLLL7NH5VSCI";
const idle = () => ({
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
  refetch: jest.fn(),
});
let borrowerLoans: Array<{ status: string }> = [];

jest.mock("@/app/hooks/useApi", () => ({
  useCreditScoreHistory: () => idle(),
  useYieldHistory: () => idle(),
  useLoans: () => idle(),
  usePoolStats: () => idle(),
  useDepositorPortfolio: () => idle(),
  useBorrowerLoans: () => ({ ...idle(), loans: borrowerLoans }),
}));

afterEach(() => {
  borrowerLoans = [];
});

describe("FinancialPerformanceDashboard", () => {
  it.each(["borrower", "lender"] as const)(
    "hydrates the %s view without a server/client mismatch",
    async (userType) => {
      const ui = <FinancialPerformanceDashboard userType={userType} walletAddress={WALLET} />;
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

  it("shows the borrower's real loan counts, not sample data", () => {
    borrowerLoans = [{ status: "active" }, { status: "repaid" }, { status: "repaid" }];
    render(<FinancialPerformanceDashboard userType="borrower" walletAddress={WALLET} />);

    const figure = (label: string) =>
      screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;
    expect(figure("Loans")).toBe("3");
    expect(figure("Active")).toBe("1");
    expect(figure("Repaid")).toBe("2");
    expect(screen.queryByText(/demo mode/i)).not.toBeInTheDocument();
  });

  it("says so when there is no score history yet", () => {
    render(<FinancialPerformanceDashboard userType="borrower" walletAddress={WALLET} />);
    expect(screen.getByText("No score changes yet.")).toBeInTheDocument();
  });
});
