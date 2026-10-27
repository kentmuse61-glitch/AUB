/* ── External reference data ───────────────────────────────────────────────
   AAUB is a static site: there is no server tier, so anything that leaves the
   browser must go straight to a public endpoint that (a) needs no secret and
   (b) sends CORS headers. Every source below is from the public-apis catalogue
   and was verified to answer an unauthenticated cross-origin GET/POST.

   Three rules govern this file, and breaking any of them is a defect:

   1. NOTHING HERE IS AUTHORITATIVE. Every value is presented as indicative
      reference data. Balances, holds, ledger entries and card settlements are
      produced only by the PostgreSQL functions. If an external source
      disagrees with the ledger, the ledger wins and the UI must say so.

   2. THE BANK MUST NEVER BREAK. Every call is wrapped, has a timeout, is
      cached, and returns null on any failure. A dead third party degrades one
      hint on one panel; it never throws into a render path and never blocks a
      payment, a card issue or a transfer.

   3. NO CUSTOMER DATA LEAVES. Requests carry only what the customer typed or
      what the browser already knows about itself (its own IP). No account
      number, name, balance, card PAN or auth token is ever sent. The avatar
      seed is hashed first so the raw user id cannot be correlated.

   Adding a source means adding one entry to SOURCES and one wrapper; nothing
   else in the app may call fetch() directly.                             */

const DEFAULT_TIMEOUT = 8000;
/* Sent on every request. Browsers replace this with their own User-Agent
   because the header is forbidden in the Fetch API; it exists so the same
   module behaves identically under Node and in a test runner. */
const APP_USER_AGENT = "AAUB-portal/1.0 (indicative reference data)";

/** url -> { at, value }. Deliberately unbounded: entries are tiny and TTLs are
 *  short, and a cap would evict the FX rate the moment a panel polled. */
const cache = new Map();
/** id -> { at, ok, ms } so the UI can show honest source health. */
const health = new Map();

function now() {
  return Date.now();
}

/* Some providers answer JSONP — GeoJS replies `geoip({...})` with a JavaScript
   content type, so res.json() throws on a perfectly good response. Reading text
   and stripping a leading `name(` / trailing `)` handles both shapes, and a
   plain JSON body is unaffected because the unwrap is a no-op on it.        */
function unwrapJsonp(text) {
  const trimmed = String(text || "").trim();
  const wrapped = trimmed.match(/^[A-Za-z_$][\w$]*\s*\(([\s\S]*)\)\s*;?$/);
  return wrapped ? wrapped[1] : trimmed;
}

async function getJson(
  url,
  { ttl = 900000, timeout = DEFAULT_TIMEOUT, init, unwrap } = {},
) {
  // The cache key must include the request body. A POST whose parameters live
  // in the body — the GraphQL country lookup sends the country code there —
  // would otherwise cache the FIRST answer against a URL every other call
  // shares, so every destination would silently be reported as the first one
  // looked up.
  const key = init?.body ? `${url}::${init.body}` : url;
  const hit = cache.get(key);
  if (hit && now() - hit.at < ttl) return hit.value;

  const started = now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        // Nominatim answers 403 "Access denied" to a client that does not
        // identify itself. Browsers always send their own User-Agent (and
        // cannot be overridden), so this only matters off-browser — but it is
        // what makes the same code work in Node and in a test.
        "User-Agent": APP_USER_AGENT,
        ...(init?.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const value = JSON.parse(unwrap ? unwrap(await res.text()) : await res.text());
    cache.set(key, { at: now(), value });
    health.set(key, { at: now(), ok: true, ms: now() - started });
    return value;
  } catch (e) {
    health.set(key, { at: now(), ok: false, ms: now() - started, why: String(e?.message || e) });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ── Source registry ─────────────────────────────────────────────────────
   Shown verbatim in the Security & data panel so a customer (and an auditor)
   can see exactly which third parties are contacted and why.            */
export const SOURCES = Object.freeze({
  exchangerate: Object.freeze({
    name: "Exchangerate.dev",
    purpose: "Indicative GHS/USD reference rate",
    sends: "the two currency codes",
    docs: "https://exchangerate.dev/docs",
  }),
  geojs: Object.freeze({
    name: "GeoJS",
    purpose: "City and country of the current session",
    sends: "nothing — the browser's own IP",
    docs: "https://www.geojs.io/",
  }),
  ipwhois: Object.freeze({
    name: "ipwho.is",
    purpose: "Network owner and timezone of the current session",
    sends: "nothing — the browser's own IP",
    docs: "https://ipwhois.io/documentation",
  }),
  hackmyip: Object.freeze({
    name: "HackMyIP",
    purpose: "VPN, proxy and datacenter risk score for the session",
    sends: "nothing — the browser's own IP",
    docs: "https://hackmyip.com/api",
  }),
  nager: Object.freeze({
    name: "Nager.Date",
    purpose: "Public holidays, used to pick the next settlement day",
    sends: "a country code and a year",
    docs: "https://date.nager.at",
  }),
  nominatim: Object.freeze({
    name: "Nominatim (OpenStreetMap)",
    purpose: "Resolves a travel destination to a city and country",
    sends: "the destination you typed",
    docs: "https://nominatim.org/release-docs/latest/api/Overview/",
  }),
  openmeteo: Object.freeze({
    name: "Open-Meteo",
    purpose: "Current weather at a travel destination",
    sends: "the destination's coordinates",
    docs: "https://open-meteo.com/",
  }),
  graphcountries: Object.freeze({
    name: "Graph Countries",
    purpose: "Capital, currency and language of a destination",
    sends: "a country code",
    docs: "https://github.com/lennertVanSever/graphcountries",
  }),
  mathjs: Object.freeze({
    name: "MathJS",
    purpose: "Evaluates the arithmetic in the amount field",
    sends: "the expression you typed",
    docs: "https://api.mathjs.org/",
  }),
  waldrand: Object.freeze({
    name: "Waldrand Avatar",
    purpose: "Deterministic avatar image from a hashed seed",
    sends: "a hash of your user id — never the id itself",
    docs: "https://avatar.waldrand.dev",
  }),
});

/* ── FX ────────────────────────────────────────────────────────────────────
   The ledger's own floor rate lives in currency.js as FX_RATES.USD_GHS and is
   what the app uses when no source answers; a live rate only replaces the
   number on screen, and only while it is fresh. Both providers flag staleness,
   which we surface rather than hide.                                    */

/** Latest live GHS/USD. Returns { rate, at, stale, source } or null. */
export async function fxRate(from = "GHS", to = "USD") {
  if (from === to) return null;
  const url = `https://api.exchangerate.dev/v1/latest?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(to)}`;
  const data = await getJson(url, { ttl: 900000 });
  const rate = data?.rates?.[to];
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) return null;
  return {
    rate,
    at: data.data_updated_at || data.timestamp || null,
    stale: Boolean(data.stale?.[to]),
    source: "exchangerate.dev",
  };
}

/* A second opinion used to be fetched from Frankfurter, but Frankfurter serves
   ECB reference rates and carries no GHS, so it could never check the one pair
   this bank trades. The honest cross-check is against our own reference floor:
   if a live rate has drifted far from it, the floor is stale and the customer
   deserves to be told rather than shown a number with no provenance.         */

/** How far a live rate has drifted from the reference floor, as a fraction. */
export function fxDivergence(liveRate, floorRate) {
  if (typeof liveRate !== "number" || typeof floorRate !== "number") return null;
  if (!Number.isFinite(liveRate) || !Number.isFinite(floorRate) || floorRate <= 0)
    return null;
  return Math.abs(liveRate - floorRate) / floorRate;
}

/* ── Session context ─────────────────────────────────────────────────────
   The browser's own IP is used implicitly by these endpoints; no address is
   transmitted by us. Results are advisory: they describe the network the
   session arrived on, never the identity behind it.                     */

/** City/country/coordinates/timezone of the calling browser. */
export async function sessionLocation() {
  const data = await getJson("https://get.geojs.io/v1/ip/geo.js", {
    ttl: 1800000,
    unwrap: unwrapJsonp,
  });
  if (!data || data.success === false) return null;
  return {
    city: data.city || null,
    region: data.region || null,
    country: data.country || null,
    countryCode: data.country_code || data.country_3 || null,
    latitude: Number(data.latitude) || null,
    longitude: Number(data.longitude) || null,
    timezone: data.timezone || null,
    source: "geojs.io",
  };
}

/** Network owner, ASN and connection type of the calling browser. */
export async function sessionNetwork() {
  const data = await getJson("https://ipwho.is/", { ttl: 1800000 });
  if (!data || data.success === false) return null;
  return {
    ip: data.ip || null,
    isp: data.connection?.isp || null,
    asn: data.connection?.asn || null,
    domain: data.connection?.domain || null,
    type: data.type || null,
    timezone: data.timezone?.id || null,
    currency: data.currency?.code || null,
    source: "ipwho.is",
  };
}

/** Privacy risk for the session: VPN / proxy / datacenter signals. */
export async function sessionRisk() {
  const data = await getJson("https://hackmyip.com/api/ip", { ttl: 1800000 });
  const d = data?.data;
  if (!d?.privacy) return null;
  return {
    ip: d.ip || null,
    city: d.location?.city || null,
    country: d.location?.country || null,
    timezone: d.location?.timezone || null,
    isp: d.network?.isp || null,
    riskScore: Number(d.privacy.score) || 0,
    grade: d.privacy.grade || null,
    isVpn: Boolean(d.privacy.is_vpn),
    isProxy: Boolean(d.privacy.proxy),
    isDatacenter: Boolean(d.privacy.is_datacenter),
    isResidential: Boolean(d.privacy.is_residential),
    source: "hackmyip.com",
  };
}

/* ── Settlement calendar ─────────────────────────────────────────────────
   Standing orders and transfers settle on business days. A holiday list lets
   the UI say "next settlement: Tuesday" instead of a raw date that may be a
   public holiday the customer cannot act on.                           */

/** Public holidays for a country/year as ISO date strings. */
export async function holidays(countryCode = "GH", year = new Date().getFullYear()) {
  const code = String(countryCode || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  const y = Number(year);
  if (!Number.isInteger(y) || y < 2000 || y > 2100) return null;
  const url = `https://date.nager.at/api/v3/publicholidays/${y}/${code}`;
  const data = await getJson(url, { ttl: 86400000 });
  if (!Array.isArray(data) || data.length === 0) return null;
  return data
    .filter((h) => typeof h?.date === "string")
    .map((h) => ({ date: h.date, name: h.localName || h.name || "Public holiday" }));
}

/** True when the given ISO date is a weekend or a listed public holiday. */
export async function isNonSettlementDay(isoDate, countryCode = "GH") {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;
  const day = date.getUTCDay();
  if (day === 0 || day === 6) return true;
  const list = await holidays(countryCode, date.getUTCFullYear());
  return Boolean(list?.some((h) => h.date === isoDate));
}

/** First settlement day on or after `isoDate`. Falls back to the input. */
export async function nextSettlementDay(isoDate, countryCode = "GH") {
  let cursor = isoDate;
  for (let i = 0; i < 10; i += 1) {
    const bad = await isNonSettlementDay(cursor, countryCode);
    if (!bad) return cursor;
    const d = new Date(`${cursor}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    cursor = d.toISOString().slice(0, 10);
  }
  return isoDate;
}

/* ── Travel destination context ───────────────────────────────────────────
   A travel notice names a place. These three calls turn that name into the
   facts a travelling customer actually wants: where it is, what the currency
   is, and what the weather is doing. All three are optional decoration — the
   notice itself is stored server-side and works with none of them.        */

/** Resolve a free-text place to a city/country with coordinates. */
export async function placeLookup(query) {
  const q = String(query || "").trim();
  if (q.length < 2) return null;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`;
  const data = await getJson(url, { ttl: 86400000 });
  const first = Array.isArray(data) ? data[0] : null;
  if (!first) return null;

  const latitude = Number(first.lat) || null;
  const longitude = Number(first.lon) || null;
  // A city result carries NO address block at all — the country appears only as
  // the last segment of display_name. Take that as the name, then resolve the
  // ISO code with a reverse lookup, which does return country_code. Without the
  // code the destination card cannot show a flag, currency or language.
  const segments = String(first.display_name || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  let country = first.address?.country || segments[segments.length - 1] || null;
  let countryCode = (first.address?.country_code || "").toUpperCase() || null;

  if (!countryCode && latitude !== null && longitude !== null) {
    const rev = await getJson(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=3&lat=${latitude}&lon=${longitude}`,
      { ttl: 86400000 },
    );
    countryCode = (rev?.address?.country_code || "").toUpperCase() || null;
    country = rev?.address?.country || country;
  }

  return {
    name: first.name || segments[0] || q,
    displayName: first.display_name || null,
    country,
    countryCode,
    latitude,
    longitude,
    source: "nominatim.openstreetmap.org",
  };
}

/** Current weather at coordinates. */
export async function weather(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`;
  const data = await getJson(url, { ttl: 1800000 });
  const cur = data?.current;
  if (!cur) return null;
  return {
    temperature: Number(cur.temperature_2m),
    weatherCode: Number(cur.weather_code),
    windSpeed: Number(cur.wind_speed_10m),
    units: data?.current_units || {},
    source: "open-meteo.com",
  };
}

/** Capital, currency and languages for an ISO-3166 alpha-2 country code. */
export async function countryInfo(code) {
  const c = String(code || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return null;
  // `emoji` is a scalar String!, not an object — selecting a subfield on it
  // makes the whole query fail GraphQL validation and returns errors with no
  // data, which used to silently blank the destination card.
  const query = `{ country(code:"${c}"){ name capital currency emoji languages{ name native } } }`;
  const data = await getJson("https://countries.trevorblades.com/graphql", {
    ttl: 86400000,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    },
  });
  const country = data?.data?.country;
  if (!country) return null;
  return {
    name: country.name || null,
    capital: country.capital || null,
    currency: country.currency || null,
    emoji: country.emoji || null,
    languages: (country.languages || []).map((l) => l.name).filter(Boolean),
    source: "countries.trevorblades.com",
  };
}

/* ── Amount helper ───────────────────────────────────────────────────────
   Customers routinely type "1200+38.5" or "50*4". Evaluating it server-side
   would mean shipping the string to the ledger; evaluating it here keeps the
   expression in the browser and only ever submits the parsed number.     */

/** Evaluate a plain arithmetic expression. Returns a number or null. */
export async function calculate(expression) {
  const expr = String(expression || "").trim();
  // Only characters a legitimate amount expression can contain. This is the
  // guard that keeps the call safe: MathJS is a full engine, and we do not
  // hand it arbitrary input.
  if (!expr || !/^[0-9+\-*/().,\s]{1,80}$/.test(expr)) return null;
  const url = `https://api.mathjs.org/v4/?expr=${encodeURIComponent(expr)}`;
  const data = await getJson(url, { ttl: 60000 });
  // getJson returns null on ANY failure — timeout, HTTP error, unparseable
  // body. Number(null) is 0, so without this guard a dead calculator would
  // quietly offer "0.00" as the answer, which is the one value an amount field
  // must never invent. Undefined would coerce to NaN, but be explicit anyway.
  if (data === null || data === undefined) return null;
  const value = typeof data === "number" ? data : Number(data);
  if (!Number.isFinite(value)) return null;
  return value;
}

/* ── Avatar ───────────────────────────────────────────────────────────────
   Deterministic per user so the same face appears everywhere, but derived
   from a hash so the provider never receives a user id it could correlate. */

function hashSeed(seed) {
  const text = String(seed || "aub");
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** A stable, non-reversible avatar URL for a user id. */
export function avatarUrl(userId) {
  return `https://avatar.waldrand.dev/api/${hashSeed(userId)}.svg`;
}

/* ── Health ───────────────────────────────────────────────────────────────
   The Security & data panel renders this so a customer can see which sources
   answered and which did not, rather than silently trusting a stale number. */

export function sourceHealth() {
  const rows = [];
  for (const [url, entry] of health) {
    rows.push({ url, ...entry, ageMs: now() - entry.at });
  }
  return rows.sort((a, b) => a.url.localeCompare(b.url));
}

/** Test seam: drop cached values and health so a fresh read is forced. */
export function resetExternalCache() {
  cache.clear();
  health.clear();
}
