/** Agent-vault events that make the public solvency figures stale. */
export const PUBLIC_SOLVENCY_REFRESH_EVENTS: ReadonlySet<string> = new Set([
  'CollateralDeposited',
  'CollateralWithdrawn',
  'FloatMinted',
  'FloatBurned',
  'FloatTransferred',
  'VaultSettled',
]);
