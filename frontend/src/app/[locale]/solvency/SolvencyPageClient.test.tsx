import { render, screen, waitFor } from "@testing-library/react";
import { SolvencyPageClient } from "./SolvencyPageClient";
import { useSSE } from "../../hooks/useSSE";

jest.mock("../../hooks/useSSE", () => ({
  useSSE: jest.fn(() => "connected"),
}));

describe("SolvencyPageClient", () => {
  const originalFetch = global.fetch;
  const responsePayload = {
    success: true,
    agents: [
      {
        agentPublicKey: "GDZST3XVCDTUJ76ZAV2HA72KYRF5KKDTDQH2CBLFGEXU5PZC3T7KRMHQ",
        collateral: 2,
        float: 2.5,
        maxAllowed: 2,
        holds: false,
      },
    ],
    totals: { collateral: 2, float: 2.5, maxAllowed: 2, holds: false },
  };

  beforeEach(() => {
    jest.mocked(useSSE).mockReturnValue("connected");
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => responsePayload,
    } as Response);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("shows public balances and flags a violated invariant without requiring a wallet", async () => {
    render(<SolvencyPageClient />);

    expect(await screen.findByRole("heading", { name: "Agent solvency" })).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(/SOLVENCY INVARIANT VIOLATED/);
    expect(screen.getAllByText("2.5 USDC").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("VIOLATED")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: /View GDZST3XVCDTUJ76ZAV2HA72KYRF5KKDTDQH2CBLFGEXU5PZC3T7KRMHQ on Stellar Explorer/,
      }),
    ).toHaveAttribute(
      "href",
      "https://stellar.expert/explorer/testnet/account/GDZST3XVCDTUJ76ZAV2HA72KYRF5KKDTDQH2CBLFGEXU5PZC3T7KRMHQ",
    );
    expect(screen.queryByRole("button", { name: /connect wallet/i })).not.toBeInTheDocument();
  });

  it("uses the unauthenticated public-solvency event topic", async () => {
    render(<SolvencyPageClient />);

    await waitFor(() => expect(useSSE).toHaveBeenCalled());
    const calls = jest.mocked(useSSE).mock.calls;
    expect(calls[calls.length - 1]?.[0]).toMatchObject({
      url: expect.stringContaining("/api/events/stream?topic=public-solvency"),
      onFallbackPoll: expect.any(Function),
    });
  });

  it("refreshes public data after a solvency event", async () => {
    const fetch = jest.mocked(global.fetch);
    render(<SolvencyPageClient />);
    await screen.findByText("VIOLATED");

    const calls = jest.mocked(useSSE).mock.calls;
    const streamOptions = calls[calls.length - 1]?.[0];
    await streamOptions?.onMessage({ type: "solvency_updated" });

    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
