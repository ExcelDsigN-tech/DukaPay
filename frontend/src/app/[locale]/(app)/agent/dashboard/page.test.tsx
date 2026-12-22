import { screen } from "@testing-library/react";
import { renderWithIntl } from "../../../../../test-utils/intl";
import AgentDashboardPage from "./page";
import type { AgentDashboardData } from "../../../../hooks/useApi";

let mockDashboardData: AgentDashboardData;

jest.mock("../../../../stores/useUserStore", () => ({
  useUserStore: (selector: (state: { user: { role: string } }) => unknown) =>
    selector({ user: { role: "agent" } }),
}));

jest.mock("../../../../hooks/useApi", () => ({
  clearAgentDashboardCache: jest.fn(),
  useAgentDashboard: () => ({
    data: mockDashboardData,
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
}));

jest.mock("../../../../hooks/useAgentVaultStream", () => ({
  useAgentVaultStream: () => "disconnected",
}));

jest.mock("../../../../components/agent/AgentVaultActions", () => ({
  AgentVaultActions: () => <div />,
}));

jest.mock("../../../../components/agent/CashPickupRedeemPanel", () => ({
  CashPickupRedeemPanel: () => <div />,
}));

jest.mock("../../../../components/agent/AgentApplicationPanel", () => ({
  AgentApplicationPanel: () => <div />,
}));

const dashboardData = (available: boolean, balance: number): AgentDashboardData => ({
  agentPublicKey: "G_AGENT",
  floatUtilization: { totalFloat: 40, allocated: 10, utilizationPct: 25 },
  earnings: { daily: 1, weekly: 2, monthly: 3, total: 4 },
  borrowerPortfolio: {
    totalLoans: 5,
    activeLoans: 2,
    defaultedLoans: 0,
    totalOutstanding: 0,
    byStatus: {},
  },
  pendingSettlements: { count: 0, totalValue: 0 },
  collateralRatio: { totalCollateral: 10, totalDebt: 5, ratio: 2 },
  vault: {
    available,
    collateral: balance,
    float: balance,
    maxFloat: balance,
    headroom: balance,
    haircutBps: 0,
  },
  recentTransactions: [],
});

describe("Agent dashboard vault availability", () => {
  it("shows vault figures when the vault is available", () => {
    mockDashboardData = dashboardData(true, 50);

    renderWithIntl(<AgentDashboardPage />);

    expect(screen.getByRole("meter", { name: "Outstanding float" })).toHaveAttribute(
      "aria-valuenow",
      "50",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows available zero balances as real vault figures", () => {
    mockDashboardData = dashboardData(true, 0);

    renderWithIntl(<AgentDashboardPage />);

    expect(screen.getByRole("meter", { name: "Outstanding float" })).toHaveAttribute(
      "aria-valuenow",
      "0",
    );
    expect(
      screen.queryByText("Vault data is unavailable right now. Please try again later."),
    ).not.toBeInTheDocument();
  });

  it("shows an unavailable message instead of vault figures and keeps the dashboard", () => {
    mockDashboardData = dashboardData(false, 0);

    renderWithIntl(<AgentDashboardPage />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Vault data is unavailable right now. Please try again later.",
    );
    expect(screen.queryByRole("meter", { name: "Outstanding float" })).not.toBeInTheDocument();
    expect(screen.getByText("Total loans")).toBeInTheDocument();
    expect(screen.getByText("Recent transactions")).toBeInTheDocument();
    expect(screen.getByText("Collateral ratio")).toBeInTheDocument();
    expect(screen.getByText("200.00%")).toBeInTheDocument();
  });

  it("shows an em dash instead of zero for metrics that cannot be computed", () => {
    mockDashboardData = {
      ...dashboardData(false, 0),
      floatUtilization: { totalFloat: 0, allocated: 0, utilizationPct: 0 },
      collateralRatio: { totalCollateral: 0, totalDebt: 0, ratio: 0 },
    };

    renderWithIntl(<AgentDashboardPage />);

    // Float utilization and collateral ratio both have a zero denominator here,
    // so they must read as unavailable rather than a misleading 0.00%.
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("0.00%")).not.toBeInTheDocument();
  });
});
