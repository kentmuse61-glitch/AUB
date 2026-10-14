export const BRAND = "AUB";
export const CREDIT_UNIT = "AUB credits";
export const SUPPORT_NUMBER = "233539096310";
export const SUPPORT_LABEL = "+233 53 909 6310";
export const WHATSAPP_URL = `https://wa.me/${SUPPORT_NUMBER}?text=${encodeURIComponent("Hello AUB support. I need help with my account.")}`;
export const credit = (value) =>
  `${Number(value || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} AUB credits`;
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
    return "AUB credits are non-redeemable internal accounting units with no cash value. They are not Ghana cedis, bank deposits or usable payment cards. Do not send real money to obtain them.";
  if (/withdraw|return/.test(value))
    return "A withdrawal means returning internal AUB credits to the platform treasury after owner approval. It is not a cash-out or a bank withdrawal.";
  if (/top.?up|deposit|fund/.test(value))
    return "An approved account can request an internal credit top-up. The owner reviews it and allocates available treasury credits. No card, Mobile Money or cash deposit is accepted by this system.";
  if (/transfer|send/.test(value))
    return "Once approved, you can transfer available AUB credits to another approved AUB account ID. The database checks the balance and posts both sides of the transfer together.";
  if (/credit|borrow|advance|loan/.test(value))
    return "You can request a non-cash credit advance. The owner makes the decision; approved advances are recorded with an outstanding AUB-credit balance. They are not real-money loans.";
  if (/admin|owner|pin|password|login|sign.?in|security/.test(value))
    return "Use your verified email and your own password. Owner access also requires an authenticator code. There is no shared admin PIN. Never share a password or verification code with support.";
  return "I am AUB’s automated help assistant. I can explain account approval, internal credits, transfers and credit returns. I cannot approve accounts or change balances. For a person, choose WhatsApp support or open a support ticket after sign-in.";
}
