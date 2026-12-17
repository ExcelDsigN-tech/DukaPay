"use client";

import { useCallback, useEffect, useState } from "react";
import { useSSE } from "../../hooks/useSSE";
import { NEXT_PUBLIC_API_URL } from "../../lib/apiConfig";
import { getAccountUrl, truncateHash } from "../../utils/stellar";

interface SolvencyAgent {
  agentPublicKey: string;
  collateral: number;
  float: number;
  maxAllowed: number;
  holds: boolean;
}

interface SolvencyPayload {
  success: true;
  agents: SolvencyAgent[];
  totals: {
    collateral: number;
    float: number;
    maxAllowed: number;
    holds: boolean;
  };
}

interface SolvencyRefreshEvent {
  type?: string;
}

const amountFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 7 });

function formatUsdc(amount: number): string {
  return `${amountFormatter.format(amount)} USDC`;
}

export function SolvencyPageClient() {
  const [solvency, setSolvency] = useState<SolvencyPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`${NEXT_PUBLIC_API_URL}/api/agents/solvency`, {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(`Solvency request failed: ${response.status}`);
      }

      const payload = (await response.json()) as SolvencyPayload;
      if (!payload.success || !Array.isArray(payload.agents) || !payload.totals) {
        throw new Error("Solvency response is malformed");
      }

      setSolvency(payload);
      setError(null);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Unable to load solvency data",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const streamStatus = useSSE<SolvencyRefreshEvent>({
    url: `${NEXT_PUBLIC_API_URL}/api/events/stream?topic=public-solvency`,
    onMessage: (event) => {
      if (event.type === "init" || event.type === "solvency_updated") void refresh();
    },
    onFallbackPoll: refresh,
  });

  return (
    <main className="min-h-screen bg-canvas px-4 py-10 text-fg sm:px-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="space-y-3">
          <p className="text-sm font-medium uppercase tracking-wide text-fg-muted">
            Public network data
          </p>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-medium">Agent solvency</h1>
              <p className="mt-2 max-w-2xl text-sm text-fg-muted">
                Float and collateral balances with each agent vault&apos;s on-chain solvency result.
              </p>
            </div>
            <p className="text-xs text-fg-muted" role="status" aria-live="polite">
              {streamStatus === "connected"
                ? "Live updates connected"
                : streamStatus === "polling"
                  ? "Live stream unavailable; refreshing periodically"
                  : "Connecting to live updates"}
            </p>
          </div>
        </header>

        {error ? (
          <p
            className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        {!solvency && isLoading ? (
          <p
            className="rounded-xl border border-line bg-surface p-6 text-sm text-fg-muted"
            role="status"
          >
            Loading solvency data...
          </p>
        ) : null}

        {solvency ? (
          <>
            <section
              aria-labelledby="network-solvency-heading"
              className={`rounded-2xl border p-6 ${
                solvency.totals.holds
                  ? "border-ok/40 bg-ok/5"
                  : "border-danger bg-danger/10"
              }`}
            >
              <h2 id="network-solvency-heading" className="text-lg font-medium">
                Network-wide invariant
              </h2>
              <p
                className={`mt-2 font-semibold ${
                  solvency.totals.holds ? "text-ok" : "text-danger"
                }`}
                role={solvency.totals.holds ? "status" : "alert"}
              >
                {solvency.totals.holds
                  ? "All active agent vault invariants hold"
                  : "SOLVENCY INVARIANT VIOLATED - one or more active agent vaults exceed the allowed float"}
              </p>
              <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-fg-muted">Network float</dt>
                  <dd className="mt-1 font-medium tabular-nums">
                    {formatUsdc(solvency.totals.float)}
                  </dd>
                </div>
                <div>
                  <dt className="text-fg-muted">Network collateral</dt>
                  <dd className="mt-1 font-medium tabular-nums">
                    {formatUsdc(solvency.totals.collateral)}
                  </dd>
                </div>
                <div>
                  <dt className="text-fg-muted">Maximum allowed float</dt>
                  <dd className="mt-1 font-medium tabular-nums">
                    {formatUsdc(solvency.totals.maxAllowed)}
                  </dd>
                </div>
              </dl>
            </section>

            <section
              aria-labelledby="agent-solvency-heading"
              className="overflow-hidden rounded-2xl border border-line bg-surface"
            >
              <div className="border-b border-line p-5">
                <h2 id="agent-solvency-heading" className="text-lg font-medium">
                  Active agents
                </h2>
              </div>
              {solvency.agents.length === 0 ? (
                <p className="p-6 text-sm text-fg-muted">No active agents are currently listed.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead className="bg-subtle text-xs text-fg-muted">
                      <tr>
                        <th className="px-5 py-3 font-medium">Agent</th>
                        <th className="px-5 py-3 font-medium">Float</th>
                        <th className="px-5 py-3 font-medium">Collateral</th>
                        <th className="px-5 py-3 font-medium">Maximum allowed</th>
                        <th className="px-5 py-3 font-medium">Invariant</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {solvency.agents.map((agent) => (
                        <tr
                          key={agent.agentPublicKey}
                          className={agent.holds ? undefined : "bg-danger/5"}
                        >
                          <td className="px-5 py-4">
                            <a
                              href={getAccountUrl(agent.agentPublicKey)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-link underline-offset-4 hover:underline"
                              aria-label={`View ${agent.agentPublicKey} on Stellar Explorer`}
                            >
                              {truncateHash(agent.agentPublicKey)}
                              <span className="sr-only"> on Stellar Explorer</span>
                            </a>
                          </td>
                          <td className="px-5 py-4 tabular-nums">{formatUsdc(agent.float)}</td>
                          <td className="px-5 py-4 tabular-nums">{formatUsdc(agent.collateral)}</td>
                          <td className="px-5 py-4 tabular-nums">{formatUsdc(agent.maxAllowed)}</td>
                          <td className="px-5 py-4">
                            <span
                              className={
                                agent.holds ? "font-medium text-ok" : "font-bold text-danger"
                              }
                            >
                              {agent.holds ? "Holds" : "VIOLATED"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
