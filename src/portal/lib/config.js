export const BRAND = "AAUB";
export const BRAND_NAME = "All Africans Union Bank";
export const BRAND_SHORT = "All Africans Union Bank";
export const BRAND_TAGLINE = "One continent. One bank.";
export const CREDIT_UNIT = "GHS / USD";
export { CURRENCIES, money } from "./currency.js";
export { FX_RATES, FX_UPDATED, indicativeRate, convert } from "./currency.js";
export const SUPPORT_NUMBER = "233539096310";
export const SUPPORT_LABEL = "+233 53 909 6310";
export const WHATSAPP_URL = `https://wa.me/${SUPPORT_NUMBER}?text=${encodeURIComponent(
  "Hello AAUB support. I need help with my account.",
)}`;
// Compatibility export; a currency must be assigned, never guessed for old data.
export { money as credit } from "./currency.js";
export const date = (value) =>
  value
    ? new Date(value).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
export const isOwner = (profile) =>
  profile?.role === "owner" && profile?.status === "approved";
/** Schema version gates. v2 = GHS/USD ledger, v3 = virtual cards + biometrics. */
export const SCHEMA_CARDS = 3;
export const cardsReady = (health) =>
  Number(health?.schema_version) >= SCHEMA_CARDS;

export function helpReply(text) {
  const value = text.toLowerCase();
  if (/\b\d{13,19}\b|GHA-\d|password\s*[:=]/i.test(text))
    return "For your security, do not share passwords, identity-document numbers or payment-card details in chat. Use the account portal for approved requests.";
  if (/card|virtual|cvv|pan|freeze|pin|spend/i.test(value))
    return "AAUB issues virtual payment cards linked to a GHS or USD account. Card numbers, CVV and PIN stay in a private database schema and are only revealed after a PIN check plus a biometric or authenticator step. You can freeze a card instantly and set per-card spending limits. Card activity posts to the same double-entry ledger as transfers. No real card network is connected — cards are issued inside AAUB only.";
  if (/approv|register|sign.?up|join|verify|verification/.test(value))
    return "Verify your email first. New accounts stay pending until the account owner reviews them. Approval cannot be granted by this assistant. If registration is closed, contact our WhatsApp support.";
  if (/biometric|passkey|fingerprint|face|webauthn|touch|hello/i.test(value))
    return "AAUB supports passkey sign-in and biometric step-up using your device's fingerprint, face or screen lock (WebAuthn). Register a passkey in Security → Biometrics, then approve sensitive actions — such as revealing card details or a large transfer — with one touch. Passkeys never leave your device and cannot be phished.";
  if (/money|cash|cedi|ghs|usd|dollar|real|value|rate|exchange|convert/i.test(value))
    return "Balances are held in separate Ghana cedi (GHS, ₵) and US dollar (USD, $) accounts. Each card, transfer, deposit and withdrawal carries its own currency and the two are never mixed. An indicative rate is shown for information only — no automatic conversion happens. Current balances are evaluation funds, not bank deposits. No real-money collection or payout is connected.";
  if (/withdraw|return/.test(value))
    return "A withdrawal means returning test balances to the platform treasury after owner approval. It is not a cash-out or a bank withdrawal.";
  if (/top.?up|deposit|fund/i.test(value))
    return "An approved account can request an currency-specific top-up. The owner reviews it and allocates available treasury credits. No card, Mobile Money or cash deposit is accepted by this system.";
  if (/transfer|send/i.test(value))
    return "Once approved, you can transfer available GHS or USD funds to another approved AAUB account ID in the same currency. The database checks the balance and posts both sides of the transfer together. Large transfers can require a biometric confirmation.";
  if (/credit|borrow|advance|loan/i.test(value))
    return "You can request a non-cash credit advance. The owner makes the decision; approved advances are recorded with an outstanding currency-denominated balance. They are not real-money loans.";
  if (/admin|owner|pin|password|login|sign.?in|security/i.test(value))
    return "Use your verified email and your own password. Owner access also requires an authenticator code. There is no shared admin PIN. AAUB also supports passkey sign-in. Never share a password or verification code with support.";
  return "I am AAUB's automated help assistant. I can explain account approval, GHS/USD accounts, virtual cards, passkeys, biometrics and withdrawal controls. I cannot approve accounts or change balances. For a person, choose WhatsApp support or open a support ticket after sign-in.";
}
