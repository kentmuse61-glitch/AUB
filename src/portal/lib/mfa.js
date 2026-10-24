import { supabase } from "./supabase.js";

/* A second factor is what the server actually trusts. Supabase signs an `aal`
   claim into the access token, and it only reads `aal2` once a factor has been
   challenged and verified. Everything here exists to reach that state.

   Two paths are offered, in order of preference:
     \u2022 a platform passkey (Face ID / fingerprint) \u2014 handled in biometrics.js
     \u2022 an authenticator app code (Google Authenticator, 1Password, Authy)

   Either one is enough, because both end in a signed aal2 assertion. */

export async function listFactors() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  const all = data?.all || [];
  return {
    verified: all.filter((f) => f.status === "verified"),
    unverified: all.filter((f) => f.status !== "verified"),
  };
}

export async function hasSecondFactor() {
  const { verified } = await listFactors();
  return verified.length > 0;
}

/* The aal claim on the *current* access token. Read from the session rather
   than assumed, because verifying a factor is what refreshes the token. */
export async function currentAal() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) return null;
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return payload.aal || "aal1";
  } catch {
    return null;
  }
}

export async function currentAal2() {
  return (await currentAal()) === "aal2";
}

export async function startAuthenticator() {
  // Enrolling replaces any abandoned factor so the account cannot accumulate
  // half-finished rows; a completed enrollment is always a single verified one.
  const { unverified } = await listFactors();
  for (const factor of unverified) {
    await supabase.auth.mfa.unenroll({ factorId: factor.id }).catch(() => {});
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
  if (error) throw error;
  return {
    id: data.id,
    secret: data.totp.secret,
    qrCode: data.totp.qr_code,
    uri: data.totp.uri,
  };
}

/* Verifying is what upgrades the token to aal2. Returns true when the session
   really carries the claim afterwards, so callers never have to trust a
   silently-failing refresh. */
export async function confirmAuthenticator(factorId, code) {
  const { data: challenge, error: challengeError } =
    await supabase.auth.mfa.challenge({ factorId });
  if (challengeError) throw challengeError;
  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  });
  if (verifyError) throw verifyError;
  return currentAal2();
}

/* Used when a server call is refused with STEP_UP_REQUIRED and the customer
   already has an authenticator: re-verify, then let the caller retry. */
export async function stepUpWithAuthenticator() {
  const { verified } = await listFactors();
  const factor = verified[0];
  if (!factor) return { ok: false, reason: "not-enrolled" };
  return { ok: true, factorId: factor.id };
}

export function normaliseCode(value) {
  return String(value || "").replace(/\D/g, "").slice(0, 6);
}
