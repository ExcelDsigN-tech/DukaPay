"use client";

import { Button } from "../ui/Button";
import type { LoanWizardData } from "./LoanApplicationWizard";

interface StepCollateralNFTProps {
  data: LoanWizardData;
  onChange: (updates: Partial<LoanWizardData>) => void;
  onNext: () => void;
  onBack: () => void;
}

export function StepCollateralNFT({ data, onChange, onNext, onBack }: StepCollateralNFTProps) {
  const nftContractId =
    process.env.NEXT_PUBLIC_NFT_CONTRACT_ID ??
    process.env.NEXT_PUBLIC_MANAGER_CONTRACT_ID ??
    "Not configured";

  return (
    <section className="space-y-6 rounded-2xl border border-line bg-surface p-6">
      <div>
        <h2 className="text-sm font-medium text-fg">Collateral</h2>
        <p className="mt-1 text-sm text-fg-muted">
          Your RemittanceNFT backs this loan. It carries your credit score, currently{" "}
          <span className="tabular-nums text-fg">{data.creditScore}</span>.
        </p>
      </div>

      <ul className="space-y-2 text-sm text-fg">
        <li>Repaying on time updates your score on the NFT.</li>
        <li>
          If the loan is not repaid by the due date, the NFT can be seized and your score reduced.
        </li>
      </ul>

      {nftContractId !== "Not configured" && (
        <p className="text-xs text-fg-muted">
          NFT contract{" "}
          <a
            href={`https://stellar.expert/explorer/testnet/contract/${nftContractId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-link hover:underline"
          >
            {nftContractId.slice(0, 8)}…{nftContractId.slice(-6)}
          </a>
        </p>
      )}

      <label className="flex cursor-pointer items-start gap-3 text-sm text-fg">
        <input
          type="checkbox"
          checked={data.collateralConfirmed}
          onChange={(e) => onChange({ collateralConfirmed: e.target.checked })}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-line accent-[var(--color-primary)]"
          aria-required="true"
        />
        I understand my RemittanceNFT is collateral for this loan and can be seized if I default.
      </label>

      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack} className="w-full">
          Back
        </Button>
        <Button onClick={onNext} disabled={!data.collateralConfirmed} className="w-full">
          Continue to signature
        </Button>
      </div>
    </section>
  );
}
