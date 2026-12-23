import {
  formatExactAmount,
  getAssetDecimals,
  getPrecisionError,
  hasInvalidPrecision,
  sanitizeAmountInput,
  toStroops,
} from "./amount";

describe("amount utils", () => {
  describe("getAssetDecimals", () => {
    it("returns known asset decimals", () => {
      expect(getAssetDecimals("XLM")).toBe(7);
      expect(getAssetDecimals("USDC")).toBe(7);
      expect(getAssetDecimals("EURC")).toBe(7);
      expect(getAssetDecimals("PHP")).toBe(7);
    });

    it("falls back for unknown assets", () => {
      expect(getAssetDecimals("UNKNOWN")).toBe(7);
    });
  });

  describe("toStroops", () => {
    it("converts whole and fractional amounts", () => {
      expect(toStroops("1", 7)?.toString()).toBe("10000000");
      expect(toStroops("1.5", 7)?.toString()).toBe("15000000");
      expect(toStroops("0.0000001", 7)?.toString()).toBe("1");
      expect(toStroops("12.34", 7)?.toString()).toBe("123400000");
    });

    it("returns null when precision exceeds decimals", () => {
      expect(toStroops("1.234", 2)).toBeNull();
      expect(toStroops("0.00000001", 7)).toBeNull();
    });
  });

  describe("formatExactAmount", () => {
    it("keeps every digit of amounts a float would misround", () => {
      expect(formatExactAmount("12345678901.1234567")).toBe("12,345,678,901.1234567");
      // Largest amount Stellar can hold (int64 max stroops).
      expect(formatExactAmount("922337203685.4775807")).toBe("922,337,203,685.4775807");
    });

    it("uses the locale's separators", () => {
      expect(formatExactAmount("12345678901.1234567", "es")).toBe("12.345.678.901,1234567");
    });

    it("drops trailing zeros and keeps the smallest unit", () => {
      expect(formatExactAmount("100.0000000")).toBe("100");
      expect(formatExactAmount("1234.5000000")).toBe("1,234.5");
      expect(formatExactAmount("0.0000001")).toBe("0.0000001");
    });

    it("falls back to the raw string for invalid input", () => {
      expect(formatExactAmount("not-a-number")).toBe("not-a-number");
      expect(formatExactAmount("")).toBe("");
    });
  });

  describe("hasInvalidPrecision / getPrecisionError", () => {
    it("treats values at the limit as valid", () => {
      expect(hasInvalidPrecision("1.1234567", 7)).toBe(false);
      expect(getPrecisionError("1.1234567", "USDC")).toBeNull();
    });

    it("flags values over the limit and returns error text", () => {
      expect(hasInvalidPrecision("1.12345678", 7)).toBe(true);
      expect(getPrecisionError("1.12345678", "USDC")).toBe(
        "USDC supports at most 7 decimal places.",
      );
    });
  });

  describe("sanitizeAmountInput", () => {
    it("strips non-numeric and collapses multiple dots", () => {
      expect(sanitizeAmountInput("$1,234.56")).toBe("1234.56");
      expect(sanitizeAmountInput("1.2.3")).toBe("1.23");
      expect(sanitizeAmountInput("..1..2..3..")).toBe(".123");
    });
  });
});
