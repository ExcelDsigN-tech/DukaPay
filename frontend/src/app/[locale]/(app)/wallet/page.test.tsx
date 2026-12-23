import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import WalletPage from "./page";
import { useWalletStore } from "../../../stores/useWalletStore";
import { renderWithIntl } from "../../../../test-utils/intl";

const ADDRESS = "GDVMKX4VLMOV77IEK4UMFYZX6FXJFWKLGVEBMLPGIAFIKSCNL4DCUIFY";

function mockHorizon(amount: string) {
  global.fetch = jest.fn(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () =>
      url.includes("/payments")
        ? {
            _embedded: {
              records: [
                {
                  id: "1",
                  paging_token: "1",
                  type: "payment",
                  amount,
                  asset_type: "native",
                  from: "GSENDER",
                  to: ADDRESS,
                  transaction_hash: "abc",
                  created_at: "2026-12-01T00:00:00Z",
                },
              ],
            },
          }
        : { balances: [{ balance: amount, asset_type: "native" }] },
  })) as unknown as typeof fetch;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderWithIntl(
    <QueryClientProvider client={client}>
      <WalletPage />
    </QueryClientProvider>,
  );
}

describe("WalletPage amounts", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    useWalletStore
      .getState()
      .setConnected(ADDRESS, { chainId: 2, name: "TESTNET", isSupported: true });
  });

  afterEach(() => {
    useWalletStore.getState().disconnect();
    global.fetch = originalFetch;
  });

  it("shows every digit of a large balance and payment", async () => {
    mockHorizon("12345678901.1234567");
    renderPage();

    expect(await screen.findByText("12,345,678,901.1234567")).toBeInTheDocument();
    expect(await screen.findByText("+12,345,678,901.1234567 XLM")).toBeInTheDocument();
  });

  it("shows the raw string when Horizon returns an invalid amount", async () => {
    mockHorizon("not-a-number");
    renderPage();

    expect(await screen.findByText("not-a-number")).toBeInTheDocument();
    expect(await screen.findByText("+not-a-number XLM")).toBeInTheDocument();
  });
});
