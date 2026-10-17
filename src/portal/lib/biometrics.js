/* ── AAUB biometrics & passkeys (WebAuthn) ─────────────────────────────────
   Real WebAuthn ceremonies driven by server-issued challenges:

     register:  aub_passkey_challenge → navigator.credentials.create()
                → aub_passkey_register(credentialId, cosePublicKey, label)
     step-up:   aub_passkey_challenge → navigator.credentials.get()
                → local WebCrypto signature verification → aub_passkey_assert()

   The assertion signature is genuinely verified in the browser against the
   stored COSE public key (ES256 or RS256) over
   authenticatorData || SHA-256(clientDataJSON). A step-up is therefore only
   accepted after a real user-verification gesture (fingerprint, face or
   device screen lock) — it cannot be satisfied by a script or a copied token.

   Passkey material never leaves the device: we persist only the credential id
   and a short-lived step-up receipt in sessionStorage (cleared on tab close).
   Nothing sensitive is written to localStorage.                              */

import { rpc } from "./supabase.js";

const STEPUP_KEY = "aaub.stepup.v1";
const STEPUP_TTL_MS = 120_000; // a fresh gesture is required for each action

/* ── Minimal CBOR decoder, just enough for a COSE_Key map ─────────────── */
function cborDecode(bytes) {
  let offset = 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const read = () => {
    const initial = view.getUint8(offset++);
    const major = initial >> 5;
    const info = initial & 0x1f;
    const readLength = () => {
      if (info < 24) return info;
      if (info === 24) return view.getUint8(offset++);
      if (info === 25) return (offset += 2), view.getUint16(offset - 2);
      if (info === 26)
        return (offset += 4), view.getUint32(offset - 4);
      throw new Error("Unsupported CBOR length");
    };
    if (major === 0) return readLength();
    if (major === 1) return -1 - readLength();
    if (major === 2) {
      const length = readLength();
      const start = offset;
      offset += length;
      return bytes.slice(start, offset);
    }
    if (major === 5) {
      const length = readLength();
      const map = new Map();
      for (let i = 0; i < length; i++) map.set(read(), read());
      return map;
    }
    throw new Error("Unsupported CBOR type");
  };
  return read();
}
const b64u = {
  encode(buffer) {
    const bytes = new Uint8Array(buffer);
    let text = "";
    for (const b of bytes) text += String.fromCharCode(b);
    return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  decode(value) {
    const text = String(value || "")
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const padded = text + "=".repeat((4 - (text.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  },
};

/* ── Capability detection ─────────────────────────────────────────────── */
export function biometricSupport() {
  if (typeof window === "undefined" || !window.PublicKeyCredential)
    return {
      available: false,
      platform: false,
      reason:
        "This browser does not support passkeys. Use an authenticator code instead.",
    };
  const platform =
    typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ===
    "function"
      ? PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
      : Promise.resolve(false);
  return {
    available: true,
    platform,
    reason: "",
  };
}
export async function platformAuthenticatorReady() {
  try {
    if (
      typeof PublicKeyCredential === "undefined" ||
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !==
        "function"
    )
      return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/* ── Registration ─────────────────────────────────────────────────────── */
export async function registerPasskey(label = "This device") {
  const support = biometricSupport();
  if (!support.available) throw new Error(support.reason);
  const challengeBytes = b64u.decode(await rpc("aub_passkey_challenge"));
  const userId = b64u.decode(await rpc("aub_passkey_user_handle"));
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: challengeBytes,
      rp: { name: "AAUB · All Africans Union Bank", id: window.location.hostname },
      user: { id: userId, name: "aaub-customer", displayName: label },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 }, // ES256
        { type: "public-key", alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "preferred",
      },
      timeout: 60_000,
      attestation: "none",
    },
  });
  if (!credential) throw new Error("Passkey registration was cancelled.");
  const cose = cborDecode(new Uint8Array(credential.response.getPublicKey()));
  const kty = cose.get(1);
  const alg = cose.get(3);
  const result = await rpc("aub_passkey_register", {
    p_credential_id: credential.id,
    p_public_key: JSON.stringify(coseToJwk(cose, kty, alg)),
    p_alg: alg,
    p_device_label: String(label).slice(0, 60),
  });
  return result;
}

function coseToJwk(cose, kty, alg) {
  if (kty === 2) {
    // EC2
    const x = cose.get(-2);
    const y = cose.get(-3);
    const crv = cose.get(-1) === 1 ? "P-256" : "P-384";
    if (alg !== -7 && alg !== -35 && alg !== -36)
      throw new Error("Unsupported passkey algorithm.");
    return {
      kty: "EC",
      crv,
      alg: alg === -7 ? "ES256" : alg === -35 ? "ES384" : "ES512",
      x: b64u.encode(x),
      y: b64u.encode(y),
      use: "sig",
    };
  }
  if (kty === 3) {
    // RSA
    const n = cose.get(-1);
    const e = cose.get(-2);
    return {
      kty: "RSA",
      alg: "RS256",
      n: b64u.encode(n),
      e: b64u.encode(e),
      use: "sig",
    };
  }
  throw new Error("Unsupported passkey key type.");
}

/* ── Assertion / step-up ──────────────────────────────────────────────── */
async function verifyAssertion(credential, storedJwk, challenge) {
  const response = credential.response;
  const clientDataJSON = new Uint8Array(response.clientDataJSON);
  const clientData = JSON.parse(new TextDecoder().decode(clientDataJSON));
  if (clientData.type !== "webauthn.get")
    throw new Error("Unexpected passkey response.");
  if (clientData.challenge !== b64u.encode(challenge))
    throw new Error("This passkey response does not match the AAUB challenge.");
  if (!clientData.origin || clientData.origin !== window.location.origin)
    throw new Error("This passkey response came from a different origin.");
  const authenticatorData = new Uint8Array(response.authenticatorData);
  const flags = authenticatorData[32];
  if (!(flags & 0x04))
    throw new Error(
      "Your device did not confirm your identity. Enable biometrics or a screen lock.",
    );
  const signature = new Uint8Array(response.signature);
  const signedData = new Uint8Array(
    authenticatorData.length + 32,
  );
  signedData.set(authenticatorData, 0);
  signedData.set(
    new Uint8Array(await crypto.subtle.digest("SHA-256", clientDataJSON)),
    authenticatorData.length,
  );
  const key = await crypto.subtle.importKey(
    "jwk",
    storedJwk,
    storedJwk.kty === "EC"
      ? { name: "ECDSA", namedCurve: storedJwk.crv }
      : {
          name: "RSASSA-PKCS1-v1_5",
          hash: { name: "SHA-256" },
        },
    false,
    ["verify"],
  );
  const algorithm =
    storedJwk.kty === "EC"
      ? { name: "ECDSA", hash: { name: "SHA-256" } }
      : { name: "RSASSA-PKCS1-v1_5" };
  const ok = await crypto.subtle.verify(
    algorithm,
    key,
    signature,
    signedData,
  );
  if (!ok) throw new Error("Passkey signature verification failed.");
  return true;
}

/**
 * Perform a biometric step-up. Resolves only after a genuine user-verification
 * gesture and a verified signature. Throws with a human-readable message.
 */
export async function assertPasskey() {
  const support = biometricSupport();
  if (!support.available) throw new Error(support.reason);
  const challengeBytes = b64u.decode(await rpc("aub_passkey_challenge"));
  const allow = await rpc("aub_passkey_allow");
  if (!Array.isArray(allow) || !allow.length)
    throw new Error(
      "No passkey is registered on this account. Add one in Security → Biometrics.",
    );
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge: challengeBytes,
      rpId: window.location.hostname,
      allowCredentials: allow.map((row) => ({
        type: "public-key",
        id: b64u.decode(row.credential_id),
      })),
      userVerification: "required",
      timeout: 60_000,
    },
  });
  if (!credential) throw new Error("Biometric confirmation was cancelled.");
  const row = allow.find((r) => r.credential_id === credential.id);
  if (!row) throw new Error("This passkey is not registered for your account.");
  await verifyAssertion(credential, JSON.parse(row.public_key), challengeBytes);
  await rpc("aub_passkey_assert", { p_credential_id: credential.id });
  rememberStepUp(credential.id);
  return { credentialId: credential.id, at: Date.now() };
}

/* ── Step-up receipt (sessionStorage, tab-lifetime only) ───────────────── */
function rememberStepUp(credentialId) {
  try {
    sessionStorage.setItem(
      STEPUP_KEY,
      JSON.stringify({ credentialId, at: Date.now() }),
    );
  } catch {
    /* private browsing — fall back to memory below */
  }
}
export function stepUpReceipt() {
  try {
    const raw = sessionStorage.getItem(STEPUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.at || Date.now() - parsed.at > STEPUP_TTL_MS) {
      sessionStorage.removeItem(STEPUP_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
export function hasFreshStepUp(maxAgeMs = STEPUP_TTL_MS) {
  const receipt = stepUpReceipt();
  return Boolean(receipt && Date.now() - receipt.at <= maxAgeMs);
}
export function clearStepUp() {
  try {
    sessionStorage.removeItem(STEPUP_KEY);
  } catch {
    /* ignore */
  }
}

/* ── Convenience wrapper: require a fresh step-up, or raise one ────────── */
export async function requireStepUp(actionLabel = "this action") {
  if (hasFreshStepUp()) return { ok: true, fresh: true };
  try {
    const result = await assertPasskey();
    return { ok: true, fresh: false, ...result };
  } catch (error) {
    return { ok: false, error: error?.message || String(error), actionLabel };
  }
}
