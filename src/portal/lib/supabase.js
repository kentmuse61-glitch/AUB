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
      global: { headers: { "X-Client-Info": "aub-account-platform" } },
    })
  : null;

const messages = {
  CUSTOMER_TRANSFER_LIMIT_EXCEEDED:
    "This customer request exceeds the per-transaction limit. Owner test funding has a separate policy.",
  INVALID_CURRENCY: "Choose Ghana cedi (GHS) or US dollar (USD).",
  CURRENCY_MISMATCH_NO_FX:
    "These accounts use different currencies. No automatic conversion is connected.",
  INSUFFICIENT_AVAILABLE_FUNDS:
    "There are not enough available funds in this currency; held amounts cannot be spent.",
  IDEMPOTENCY_CONFLICT:
    "This request reference belongs to a different operation. Refresh and use a new request.",
  WITHDRAWAL_APPROVAL_REQUIRED:
    "Approve the withdrawal before recording an evaluation settlement.",
  TEST_SETTLEMENT_CONFIRMATION_REQUIRED:
    "Choose an evaluation method and confirm that no real payout occurs.",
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
  INSUFFICIENT_CREDITS: "There are not enough available GHS/USD test balances.",
  RECIPIENT_NOT_FOUND: "No approved account matches that AUB account ID.",
  ACCOUNT_NOT_FOUND: "An approved credit account could not be found.",
  DECISION_REASON_REQUIRED: "A reason of at least five characters is required.",
  CUSTOMER_EMAIL_NOT_VERIFIED:
    "This customer has not verified their email yet.",
  TICKET_ACCESS_DENIED: "This support conversation is not accessible.",
  DAILY_REQUEST_LIMIT: "Today’s request limit has been reached.",
  INVALID_TRANSFER:
    "Enter a valid amount with at most two decimal places and a different recipient.",
};
export function friendlyError(error) {
  const text = error?.message || String(error);
  if (/email.*not confirmed/i.test(text))
    return "Verify the AUB email before signing in. Use the link in your AUB confirmation email; never send it to chat or support.";
  if (/invalid login credentials/i.test(text))
    return "Email or password not recognised. Please try again or reset your AUB password.";
  if (
    /email address.*not authorized|email.*rate limit|rate.*email|over_email_send_rate_limit/i.test(
      text,
    )
  )
    return "We could not send the email right now. Please wait before trying again, or contact AUB support.";
  if (/database error saving new user/i.test(text))
    return "We could not complete this account request. Please check your details or contact support.";
  return (
    Object.entries(messages).find(([code]) => text.includes(code))?.[1] || text
  );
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
