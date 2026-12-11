import { describe, expect, it } from "vitest";
import { formatINR } from "../lib/currency";

describe("formatINR", () => {
  it("formats numbers and numeric strings in Indian Rupee notation", () => {
    expect(formatINR(1499)).toBe("₹1,499");
    expect(formatINR("1499.00")).toBe("₹1,499");
    expect(formatINR(150000)).toBe("₹1,50,000");
    expect(formatINR(0)).toBe("₹0");
  });

  it("falls back to ₹0 for non-finite inputs", () => {
    expect(formatINR("not-a-number")).toBe("₹0");
    expect(formatINR(Number.NaN)).toBe("₹0");
  });
});
