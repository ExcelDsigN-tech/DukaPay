import { formatDate } from "./RecentTransactionsDrawer";

jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("../../hooks/useApi", () => ({ useMyTransactions: () => ({}) }));

describe("RecentTransactionsDrawer formatDate", () => {
  it("formats a valid timestamp", () => {
    expect(formatDate("2026-11-27T10:00:00.000Z")).not.toBe("—");
  });

  it("returns a dash instead of throwing for a missing or invalid timestamp", () => {
    expect(formatDate(undefined)).toBe("—");
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not a date")).toBe("—");
  });
});
