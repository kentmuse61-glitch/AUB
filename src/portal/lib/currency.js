export const CURRENCIES = Object.freeze([
  { code: "GHS", name: "Ghana cedi", symbol: "₵" },
  { code: "USD", name: "US dollar", symbol: "$" },
]);
export function requireCurrency(code) {
  const currency = CURRENCIES.find((c) => c.code === code);
  if (!currency)
    throw new Error("Choose GHS or USD. Currency conversion is not connected.");
  return currency;
}
// Large server amounts must be passed as exact decimal strings. No floating-point conversion.
export function money(value, code) {
  if (!code) return "Currency not assigned";
  const c = requireCurrency(code);
  let raw;
  if (typeof value === "number") {
    if (
      !Number.isFinite(value) ||
      Math.abs(value) > Number.MAX_SAFE_INTEGER / 100
    )
      return "Exact amount unavailable";
    raw = value.toFixed(2);
  } else raw = String(value ?? "0").trim();
  const match = raw.match(/^(-?)([0-9]+)(?:\.([0-9]+))?$/);
  if (
    !match ||
    (match[3] && match[3].length > 2 && /[1-9]/.test(match[3].slice(2)))
  )
    return "Amount unavailable";
  const whole = BigInt(match[2]).toString();
  const cents = (match[3] || "").slice(0, 2).padEnd(2, "0");
  const sign = match[1] && (whole !== "0" || cents !== "00") ? "-" : "";
  const groups = whole.replace(/\B(?=([0-9]{3})+(?![0-9]))/g, ",");
  return `${c.code} ${sign}${c.symbol}${groups}.${cents}`;
}
