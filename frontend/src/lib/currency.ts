const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** Format a numeric or string amount into Indian Rupee currency (e.g. "₹1,499"). */
export function formatINR(amount: number | string): string {
  const numeric = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(numeric)) return "₹0";
  return inrFormatter.format(numeric);
}
