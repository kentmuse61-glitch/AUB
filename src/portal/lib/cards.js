import { CURRENCIES } from "./currency.js";

/* ── AAUB virtual cards ───────────────────────────────────────────────────
   Cards are issued inside AAUB and settle against a GHS or USD account.
   Full PAN,
   CVV and PIN are never returned to the browser by default: they live in the
   aub_private schema and are released only through a PIN-gated, biometric
   step-up, rate-limited RPC that writes an audit row.                     */

/** AAUB issuer BIN (internal range — not a live card-network BIN). */
export const CARD_BIN = "408512";
export const CARD_BIN_DISPLAY = "4085 12";

/**
 * Luhn check digit for a partial PAN, returned as a STRING so it concatenates
 * predictably and matches the server's `aub_private.luhn_check_digit` return
 * type exactly (a number here would silently break `===` comparisons and any
 * PAN the server issued could be rejected by this client).
 */
export function luhnComplete(partial) {
  const digits = String(partial).replace(/\D/g, "");
  let sum = 0;
  let double = true;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return String((10 - (sum % 10)) % 10);
}
export function luhnValid(pan) {
  const digits = String(pan).replace(/\D/g, "");
  if (digits.length < 12 || digits.length > 19) return false;
  return luhnComplete(digits.slice(0, -1)) === digits.at(-1);
}
/** Group a PAN into blocks of four for display. */
export function formatPan(pan) {
  const digits = String(pan || "").replace(/\D/g, "");
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}
export function maskPan(pan) {
  const digits = String(pan || "").replace(/\D/g, "");
  if (digits.length < 4) return "••••";
  return "•••• •••• •••• " + digits.slice(-4);
}
export function last4(pan) {
  return String(pan || "").replace(/\D/g, "").slice(-4);
}
/** MM/YY, three to five years out, always the last day of that month. */
export function cardExpiry(yearsFromNow = 4) {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear() + yearsFromNow;
  return `${String(month).padStart(2, "0")}/${String(year).slice(-2)}`;
}
export function expiryLabel(expiry) {
  const [mm, yy] = String(expiry || "").split("/");
  if (!mm || !yy) return "—";
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const index = Number(mm) - 1;
  return `${months[index] || mm} 20${yy}`;
}
export function isExpired(expiry) {
  const [mm, yy] = String(expiry || "").split("/");
  if (!mm || !yy) return false;
  const end = new Date(2000 + Number(yy), Number(mm), 0, 23, 59, 59);
  return end.getTime() < Date.now();
}
export function cardBrand(pan) {
  const digits = String(pan || "").replace(/\D/g, "");
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (digits.startsWith(CARD_BIN)) return "AAUB";
  return "AAUB";
}
export const CARD_TYPES = Object.freeze([
  {
    id: "standard",
    label: "Standard virtual",
    detail: "Online and in-app AAUB purchases",
  },
  {
    id: "travel",
    label: "Travel virtual",
    detail: "Foreign-currency friendly, single trip use",
  },
  {
    id: "subscription",
    label: "Subscription virtual",
    detail: "Recurring merchant, locked to one merchant",
  },
  {
    id: "burner",
    label: "Single-use burner",
    detail: "Closes automatically after one settlement",
  },
]);
/* The four card types aub_card_issue accepts. Each one changes real server
   behaviour, so the label must say what the type actually does rather than
   decorate it: a subscription card is pinned to one merchant and a burner
   closes itself after its first settlement. */
export function cardTypeLabel(type) {
  const found = CARD_TYPES.find((t) => t.id === type);
  return found ? found.label : "Virtual card";
}

export const CARD_STATUS_TONES = Object.freeze({
  active: "success",
  frozen: "warning",
  blocked: "destructive",
  expired: "muted",
  closed: "muted",
});
export function statusTone(status) {
  return CARD_STATUS_TONES[status] || "muted";
}
export function statusLabel(status) {
  return (
    {
      active: "Active",
      frozen: "Frozen",
      blocked: "Blocked",
      expired: "Expired",
      closed: "Closed",
    }[status] || status
  );
}
/** True when a card can authorise a new spend. */
export function canSpend(card) {
  return card?.status === "active" && !isExpired(card.expiry);
}
export function currencyMeta(code) {
  return CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
}
/** Card art: deterministic gradient from the last four digits. */
export function cardArt(last) {
  const n = Number(String(last || "0000").replace(/\D/g, "").slice(-4)) || 0;
  const hue = 200 + (n % 40);
  return {
    background: `linear-gradient(135deg, hsl(${hue} 62% 16%) 0%, hsl(${hue} 58% 9%) 55%, hsl(${hue} 45% 22%) 100%)`,
    accent: `hsl(${44} 72% 58%)`,
  };
}
/** Merchant descriptor for a card spend, e.g. "AAUB MARKET · KUMASI". */
export function merchantDescriptor(merchant) {
  const name = String(merchant || "AAUB MERCHANT")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .slice(0, 22);
  return `${name} · KUMASI`;
}
