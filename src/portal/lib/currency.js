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

/* ── Indicative FX (information only, never a transaction) ────────────────
   AAUB keeps GHS and USD in strictly separate accounts: no balance, hold,
   deposit, transfer, card or advance is ever converted. These rates exist
   only so a customer can see what a foreign-currency amount is "about" worth
   when comparing the two sides of their account. The pair is defined as
   1 USD = X GHS. Nothing in the ledger reads this table.                  */
export const FX_RATES = Object.freeze({
  USD_GHS: 12.85,
});
export const FX_UPDATED = "2026-10-16";
export function indicativeRate(from, to) {
  if (!from || !to || from === to) return null;
  requireCurrency(from);
  requireCurrency(to);
  if (from === "USD" && to === "GHS") return FX_RATES.USD_GHS;
  if (from === "GHS" && to === "USD") return 1 / FX_RATES.USD_GHS;
  return null;
}
/** Information-only preview. Returns null when no pair is defined. */
export function convert(amount, from, to) {
  const rate = indicativeRate(from, to);
  if (rate === null) return null;
  const value = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(value)) return null;
  return value * rate;
}
