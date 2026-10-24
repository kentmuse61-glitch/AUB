import { createClient } from "@supabase/supabase-js";
import { readAuthReturnType } from "./verification.js";
// Capture only public flow metadata before the SDK clears its implicit return hash.
export const initialAuthReturnType = readAuthReturnType(
  typeof window === "undefined" ? "" : window.location.hash,
);
export const initialAuthReturnHadSession =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.hash.replace(/^#/, "")).has(
    "access_token",
  );

const url = import.meta.env.VITE_SUPABASE_URL?.trim() || "";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
function publicKey(value) {
  if (value.startsWith("sb_publishable_")) return true;
  if (value.startsWith("sb_secret_")) return false;
  try {
    return JSON.parse(atob(value.split(".")[1])).role === "anon";
  } catch {
    return false;
  }
}
export const backendConfigured =
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && publicKey(key);
export const projectDashboardUrl = backendConfigured
  ? `https://supabase.com/dashboard/project/${new URL(url).hostname.split(".")[0]}`
  : null;
const memory = new Map();
// Auth sessions never enter localStorage. Only a one-time PKCE verifier may
// survive same-tab auth navigation. Server-side RLS remains the trust boundary.
const storage = {
  getItem: (name) =>
    name.endsWith("-code-verifier")
      ? sessionStorage.getItem(name)
      : (memory.get(name) ?? null),
  setItem: (name, value) => {
    if (name.endsWith("-code-verifier")) sessionStorage.setItem(name, value);
    else memory.set(name, value);
  },
  removeItem: (name) => {
    memory.delete(name);
    if (name.endsWith("-code-verifier")) sessionStorage.removeItem(name);
  },
};
export const supabase = backendConfigured
  ? createClient(url, key, {
      auth: {
        persistSession: true,
        storage,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "implicit",
      },
      global: { headers: { "X-Client-Info": "aaub-account-platform" } },
    })
  : null;

const messages = {
  CUSTOMER_TRANSFER_LIMIT_EXCEEDED:
    "This customer request exceeds the per-transaction limit. Owner funding has a separate policy.",
  INVALID_CURRENCY: "Choose Ghana cedi (GHS) or US dollar (USD).",
  CURRENCY_MISMATCH_NO_FX:
    "These accounts use different currencies. No automatic conversion is connected.",
  INSUFFICIENT_AVAILABLE_FUNDS:
    "There are not enough available funds in this currency; held amounts cannot be spent.",
  IDEMPOTENCY_CONFLICT:
    "This request reference belongs to a different operation. Refresh and use a new request.",
  WITHDRAWAL_APPROVAL_REQUIRED:
    "Approve the withdrawal before recording a settlement.",
  TEST_SETTLEMENT_CONFIRMATION_REQUIRED:
    "Choose a settlement method and confirm the payout details.",
  CURRENCY_SETUP_REQUIRED:
    "The GHS/USD database upgrade must be applied before currency operations.",
  OWNER_ACCESS_REQUIRED: "Owner permission is required.",
  OWNER_MFA_REQUIRED:
    "Verify an authenticator code before opening owner controls.",
  VERIFIED_SIGN_IN_REQUIRED: "Verify your email and sign in to continue.",
  ACCOUNT_APPROVAL_REQUIRED:
    "Your account must be approved before this action.",
  REGISTRATION_CLOSED: "Registration is currently closed.",
  MAINTENANCE_ACTIVE: "Account operations are paused for maintenance.",
  INSUFFICIENT_CREDITS: "There are not enough available GHS/USD funds.",
  RECIPIENT_NOT_FOUND: "No approved account matches that AAUB account ID.",
  ACCOUNT_NOT_FOUND: "An approved credit account could not be found.",
  DECISION_REASON_REQUIRED: "A reason of at least five characters is required.",
  CUSTOMER_EMAIL_NOT_VERIFIED:
    "This customer has not verified their email yet.",
  TICKET_ACCESS_DENIED: "This support conversation is not accessible.",
  DAILY_REQUEST_LIMIT: "Today’s request limit has been reached.",
  INVALID_TRANSFER:
    "Enter a valid amount with at most two decimal places and a different recipient.",
  // ── Virtual cards ──────────────────────────────────────────────────────
  CARD_NOT_FOUND:
    "That card is not available on your account. Refresh and try again.",
  CARD_PIN_INCORRECT:
    "That card PIN is not correct. Five incorrect attempts lock the card for 15 minutes.",
  CARD_PIN_LOCKED:
    "Too many incorrect PIN attempts. Card details are locked for 15 minutes.",
  CARD_PIN_FORMAT: "A card PIN is exactly four digits.",
  CARD_LIMIT_REACHED:
    "You have reached the maximum of eight live cards on this account. Close a card first.",
  CARD_TYPE_INVALID: "Choose one of the AAUB virtual card types.",
  CARD_STATUS_INVALID: "Choose active, frozen, blocked or closed.",
  CARD_ALREADY_CLOSED: "A closed or expired card cannot be changed.",
  CARD_LIMIT_INVALID:
    "Enter a positive spending limit of at most 10,000,000 with two decimal places.",
  CARD_NOT_ACTIVE:
    "This card is frozen, blocked or closed. Reactivate it before spending.",
  CARD_EXPIRED: "This card has expired. Issue a replacement card.",
  CARD_ONLINE_DISABLED:
    "Online spending is switched off for this card. Enable it in card controls.",
  CARD_LIMIT_EXCEEDED:
    "This amount is above the per-transaction limit set for this card.",
  CARD_MONTHLY_LIMIT_EXCEEDED:
    "This would take the card past its monthly spending limit.",
  CARD_MERCHANT_LOCKED:
    "This card is locked to a single merchant and cannot be used here.",
  CARD_SECRETS_UNAVAILABLE:
    "Card details could not be read for this card. Contact support.",
  CARD_NUMBER_INVALID: "That card number could not be generated.",
  // ── Passkeys / biometrics ──────────────────────────────────────────────
  PASSKEY_INVALID: "That passkey could not be registered. Try again.",
  PASSKEY_ALG_UNSUPPORTED:
    "This authenticator uses an algorithm AAUB does not support.",
  PASSKEY_LIMIT_REACHED:
    "You have reached the maximum of ten passkeys on this account.",
  PASSKEY_NOT_FOUND:
    "That passkey is not registered on your account. Add one in Security → Biometrics.",
  // ── Step-up and ledger integrity ───────────────────────────────────
  STEP_UP_REQUIRED:
    "Confirm your authenticator code first. AAUB requires a second factor before a card PIN can be changed, because resetting it removes the only secret protecting the card.",
  TREASURY_UNAVAILABLE:
    "This currency has no treasury account configured, so card payments cannot settle. Contact AAUB support.",
};
export function friendlyError(error) {
  const text = error?.message || String(error);
  if (/email.*not confirmed/i.test(text))
    return "Verify the AAUB email before signing in. Use the link in your AAUB confirmation email; never send it to chat or support.";
  if (/invalid login credentials/i.test(text))
    return "Email or password not recognised. Please try again or reset your AAUB password.";
  if (
    /email address.*not authorized|email.*rate limit|rate.*email|over_email_send_rate_limit/i.test(
      text,
    )
  )
    return "We could not send the email right now. Please wait before trying again, or contact AAUB support.";
  if (/database error saving new user/i.test(text))
    return "We could not complete this account request. Please check your details or contact support.";
  const known = Object.entries(messages).find(([code]) => text.includes(code))?.[1];
  if (known) return known;
  // An unmapped message is raw driver or Supabase text, which can carry table
  // names, constraint names and SQL fragments. A customer cannot act on any of
  // that, so show something they can and keep the detail out of the page.
  if (typeof console !== "undefined") console.warn("Unmapped AAUB error:", text);
  return "That action could not be completed. Please try again, or contact AAUB support if it keeps happening.";
}
export async function rpc(name, args = {}) {
  if (!supabase)
    throw new Error(
      "Account services are not connected. Registration and sign-in are unavailable.",
    );
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(friendlyError(error));
  return data;
}
export async function health() {
  if (!supabase) return { connected: false, registration_open: false };
  try {
    const data = await rpc("aub_health");
    return {
      ...data,
      connected: Number(data?.schema_version) >= 1,
      currency_ready: Number(data?.schema_version) >= 2,
    };
  } catch {
    return { connected: false, registration_open: false };
  }
}
