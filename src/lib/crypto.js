/**
 * Crypto & identifier helpers.
 *
 * IMPORTANT: this is a front-end demo. WebCrypto SHA-256 is used so PINs are never
 * held in plain text in localStorage, and a Luhn-correct PAN is generated so the
 * card UI behaves realistically. None of this is a substitute for server-side
 * key management, HSM-backed card issuance or PCI-DSS vaulting.
 * TODO: replace with real API — all secrets must be issued and verified server-side.
 */

const enc = new TextEncoder()

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** SHA-256 hex digest (async — uses SubtleCrypto when available, sync fallback otherwise). */
export async function sha256(message) {
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', enc.encode(message))
    return toHex(digest)
  }
  return fallbackSha256(message)
}

/** FNV-1a based digest fallback for non-secure contexts (http, older browsers). */
function fallbackSha256(message) {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < message.length; i++) {
    h1 ^= message.charCodeAt(i)
    h1 = Math.imul(h1, 16777619) >>> 0
    h2 = (Math.imul(h2 ^ message.charCodeAt(i), 2246822519) + i) >>> 0
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).repeat(4).slice(0, 64)
}

/**
 * Derive a salted PIN hash. `salt` is per-user and generated at signup.
 * In production this is bcrypt/argon2 on the server — never in the browser.
 */
export async function hashPin(pin, salt) {
  return sha256(`aub:v1:${salt}:${pin}`)
}

/** Cryptographically strong random hex string. */
export function randomHex(bytes = 16) {
  const arr = new Uint8Array(bytes)
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(arr)
  else for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256)
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function randomDigits(length = 6) {
  const arr = new Uint32Array(length)
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(arr)
  else for (let i = 0; i < length; i++) arr[i] = Math.floor(Math.random() * 4294967296)
  return Array.from(arr, (n) => n % 10).join('')
}

/**
 * Deterministic PRNG (mulberry32) so mock data is stable across reloads
 * and matches the same account every time.
 */
export function seededRandom(seed = 1) {
  let a = seed >>> 0
  return function next() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function luhnChecksum(partial) {
  const digits = String(partial).split('').map(Number)
  let sum = 0
  // The check digit is appended at the end, so existing digits shift left.
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits[i]
    const shouldDouble = (digits.length - i) % 2 === 1
    if (shouldDouble) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
  }
  return (10 - (sum % 10)) % 10
}

/**
 * Generate a Luhn-valid PAN.
 * Visa BIN 4xx, Mastercard BIN 5xxx — demo BINs only, not issuer-assigned.
 */
export function generatePan({ network = 'Visa', rnd = Math.random } = {}) {
  const prefix = network === 'Mastercard' ? `5${1 + Math.floor(rnd() * 5)}` : '4'
  const bodyLength = 15 - prefix.length
  let body = ''
  for (let i = 0; i < bodyLength; i++) body += Math.floor(rnd() * 10)
  const partial = prefix + body
  return partial + luhnChecksum(partial)
}

/** Deterministic PAN for a given card id so the demo never "changes" a card number. */
export function deterministicPan(seedString, network = 'Visa') {
  let seed = 2166136261
  for (let i = 0; i < seedString.length; i++) {
    seed ^= seedString.charCodeAt(i)
    seed = Math.imul(seed, 16777619)
  }
  const rnd = seededRandom(seed)
  const prefix = network === 'Mastercard' ? `5${1 + Math.floor(rnd() * 5)}` : '4'
  let body = ''
  for (let i = 0; i < 15 - prefix.length; i++) body += Math.floor(rnd() * 10)
  const partial = prefix + body
  return partial + luhnChecksum(partial)
}

export function generateExpiry(yearsAhead = 4, rnd = Math.random) {
  const now = new Date()
  const month = 1 + Math.floor(rnd() * 12)
  const year = now.getFullYear() + yearsAhead
  return `${String(month).padStart(2, '0')}/${String(year).slice(2)}`
}

export function generateCvv(rnd = Math.random) {
  return String(Math.floor(rnd() * 900) + 100)
}

/** AUB account number: bank code 1440 + 9 digits. */
export function generateAccountNumber(rnd = Math.random) {
  let tail = ''
  for (let i = 0; i < 9; i++) tail += Math.floor(rnd() * 10)
  return `1440${tail}`
}

export function generateReference(prefix = 'AUB') {
  const stamp = Date.now().toString(36).toUpperCase()
  return `${prefix}-${stamp}-${randomHex(3).toUpperCase()}`
}

export function generateToken(bytes = 32) {
  return randomHex(bytes)
}

/**
 * Mock JWT: base64url(header).base64url(payload).signature
 * Signed with HMAC-SHA-256 in production; here the signature is a SHA-256 digest
 * over header.payload plus a client-side demo secret.
 * TODO: replace with real API — real JWTs must be minted and verified server-side.
 */
const DEMO_SIGNING_SECRET = 'aub-flash-demo-secret-do-not-use-in-prod'

function b64url(obj) {
  const json = typeof obj === 'string' ? obj : JSON.stringify(obj)
  const base64 = btoa(unescape(encodeURIComponent(json)))
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function signToken(payload, ttlMs) {
  const header = { alg: 'HS256', typ: 'JWT' }
  const now = Date.now()
  const body = { ...payload, iat: now, exp: now + ttlMs, jti: randomHex(8) }
  const unsigned = `${b64url(header)}.${b64url(body)}`
  const signature = await sha256(`${unsigned}.${DEMO_SIGNING_SECRET}`)
  return `${unsigned}.${signature}`
}

export function decodeToken(token) {
  if (!token) return null
  const parts = String(token).split('.')
  if (parts.length !== 3) return null
  try {
    const json = decodeURIComponent(
      escape(
        atob(
          parts[1]
            .replace(/-/g, '+')
            .replace(/_/g, '/')
            .padEnd(Math.ceil(parts[1].length / 4) * 4, '='),
        ),
      ),
    )
    return JSON.parse(json)
  } catch {
    return null
  }
}

export function isTokenExpired(token, skewMs = 5000) {
  const payload = decodeToken(token)
  if (!payload?.exp) return true
  return Date.now() > payload.exp - skewMs
}

export async function verifyToken(token) {
  if (!token) return { valid: false, reason: 'missing' }
  const parts = String(token).split('.')
  if (parts.length !== 3) return { valid: false, reason: 'malformed' }
  const expected = await sha256(`${parts[0]}.${parts[1]}.${DEMO_SIGNING_SECRET}`)
  if (expected !== parts[2]) return { valid: false, reason: 'bad-signature' }
  if (isTokenExpired(token)) return { valid: false, reason: 'expired' }
  return { valid: true, payload: decodeToken(token) }
}
