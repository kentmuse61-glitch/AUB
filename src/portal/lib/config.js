export const BRAND = "AUB";
export const CREDIT_UNIT = "GHS / USD";
export { CURRENCIES, money } from "./currency.js";
export const SUPPORT_NUMBER = "233539096310";
export const SUPPORT_LABEL = "+233 53 909 6310";
export const WHATSAPP_URL = `https://wa.me/${SUPPORT_NUMBER}?text=${encodeURIComponent("Hello AUB support. I need help with my account.")}`;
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

export function helpReply(text) {
  const value = text.toLowerCase();
  if (/\b\d{13,19}\b|GHA-\d|password\s*[:=]/i.test(text))
    return "For your security, do not share passwords, identity-document numbers or payment-card details in chat. Use the account portal for approved requests.";
  if (/approv|register|sign.?up|join|verify|verification/.test(value))
    return "Verify your email first. New accounts stay pending until the account owner reviews them. Approval cannot be granted by this assistant. If registration is closed, contact our WhatsApp support.";
  if (/money|cash|cedi|ghs|real|value|card|bank/.test(value))
    return "Balances are denominated in Ghana cedi (GHS, ₵) or US dollar (USD, $), in separate currency accounts. Current evaluation balances are test funds, not bank deposits or usable payment cards. No real-money collection or payout is connected.";
  if (/withdraw|return/.test(value))
    return "A withdrawal means returning test balances to the platform treasury after owner approval. It is not a cash-out or a bank withdrawal.";
  if (/top.?up|deposit|fund/.test(value))
    return "An approved account can request an currency-specific top-up. The owner reviews it and allocates available treasury credits. No card, Mobile Money or cash deposit is accepted by this system.";
  if (/transfer|send/.test(value))
    return "Once approved, you can transfer available GHS or USD test funds to another approved AUB account ID. The database checks the balance and posts both sides of the transfer together.";
  if (/credit|borrow|advance|loan/.test(value))
    return "You can request a non-cash credit advance. The owner makes the decision; approved advances are recorded with an outstanding currency-denominated test balance. They are not real-money loans.";
  if (/admin|owner|pin|password|login|sign.?in|security/.test(value))
    return "Use your verified email and your own password. Owner access also requires an authenticator code. There is no shared admin PIN. Never share a password or verification code with support.";
  return "I am AUB’s automated help assistant. I can explain account approval, GHS/USD accounts, transfers and withdrawal controls. I cannot approve accounts or change balances. For a person, choose WhatsApp support or open a support ticket after sign-in.";
}
