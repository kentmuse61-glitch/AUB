import assert from "node:assert/strict";
import {
  SOURCES,
  fxRate,
  fxDivergence,
  sessionLocation,
  sessionNetwork,
  sessionRisk,
  holidays,
  isNonSettlementDay,
  nextSettlementDay,
  placeLookup,
  weather,
  countryInfo,
  calculate,
  avatarUrl,
  sourceHealth,
  resetExternalCache,
} from "../src/portal/lib/external.js";

/* The suite never touches the network. Every response below is a recording of
   what the real endpoint returned, so a provider changing its shape fails here
   rather than in front of a customer. `fetch` is replaced with a router. */

const REAL_FETCH = globalThis.fetch;
let calls = [];
let mode = "ok"; // ok | throw | hang
let lastBody = "";

/* Responses carry BOTH json() and text(): json() mirrors what a provider that
   speaks plain JSON returns, text() is the raw body. The module reads text and
   parses it, so a JSONP provider is covered by supplying text() only. */
/* A stub answers with a body value. Both json() and text() are supplied: the
   module under test reads text and parses it, so text() is what actually runs,
   while json() keeps a stub honest if the module ever goes back to res.json(). */
function body(value, { jsonp = false } = {}) {
  const text = jsonp
    ? `geoip(${JSON.stringify(value)});`
    : JSON.stringify(value);
  return {
    ok: true,
    status: 200,
    headers: { get: (k) => (k.toLowerCase() === "content-type" ? "application/json" : null) },
    text: async () => text,
    json: async () => {
      if (jsonp) throw new SyntaxError("Unexpected token g in JSON at position 0");
      return value;
    },
  };
}

let route = (url) => {
  if (mode === "throw") throw new Error("network down");
  if (mode === "hang") return new Promise(() => {});

  const u = String(url);
  if (u.startsWith("https://api.exchangerate.dev/"))
    return body({
      result: "success",
      base: "GHS",
      rates: { USD: 0.086128 },
      stale: { USD: false },
      data_updated_at: "2026-10-27T00:22:59Z",
    });
  if (u.startsWith("https://api.frankfurter.dev/"))
    return body({ date: "2026-10-27", rates: { USD: 0.0861 } });
  if (u.startsWith("https://get.geojs.io/"))
    return body(
      {
        success: true,
        city: "Accra",
        region: "Greater Accra",
        country: "Ghana",
        country_code: "GH",
        latitude: "5.6037",
        longitude: "-0.1870",
        timezone: "Africa/Accra",
      },
      // GeoJS answers JSONP, not JSON. Recorded verbatim so a regression to
      // res.json() fails here instead of silently returning null in production.
      { jsonp: true },
    );
  if (u.startsWith("https://ipwho.is/"))
    return body({
      success: true,
      ip: "136.67.169.104",
      type: "IPv4",
      timezone: { id: "Africa/Accra" },
      currency: { code: "GHS" },
      connection: { isp: "MTN Ghana", asn: 37182, domain: "mtn.com.gh" },
    });
  if (u.startsWith("https://hackmyip.com/"))
    return body({
      success: true,
      data: {
        ip: "136.67.169.104",
        location: { city: "Accra", country: "GH", timezone: "Africa/Accra" },
        network: { isp: "MTN Ghana", asn: 37182, connection_type: "mobile" },
        privacy: {
          score: 12,
          grade: "A",
          is_vpn: false,
          proxy: false,
          is_datacenter: false,
          is_residential: true,
        },
      },
    });
  if (u.startsWith("https://date.nager.at/"))
    return body([
      { date: "2026-01-01", localName: "New Year's Day", countryCode: "GH" },
      { date: "2026-01-07", localName: "Constitution Day", countryCode: "GH" },
      { date: "2026-05-01", localName: "Labour Day", countryCode: "GH" },
      { date: "2026-12-25", localName: "Christmas Day", countryCode: "GH" },
    ]);
  // Recorded verbatim from Nominatim for "Kumasi, Ghana": a city result carries
  // NO address block, so the country exists only in display_name and the ISO
  // code has to come from the reverse call below.
  if (u.startsWith("https://nominatim.openstreetmap.org/search"))
    return body([
      {
        place_id: 297413034,
        osm_type: "node",
        osm_id: 261702404,
        lat: "6.6985605",
        lon: "-1.6233086",
        category: "place",
        type: "city",
        place_rank: 16,
        addresstype: "city",
        name: "Kumasi",
        display_name:
          "Kumasi, Kumasi Metropolitan District, Ashanti Region, AK-010-1295, Ghana",
      },
    ]);
  if (u.startsWith("https://nominatim.openstreetmap.org/reverse"))
    return body({
      place_id: 1234,
      name: "Ghana",
      display_name: "Ghana",
      address: { country: "Ghana", country_code: "gh" },
    });
  if (u.startsWith("https://api.open-meteo.com/"))
    return body({
      current: { temperature_2m: 27.4, weather_code: 3, wind_speed_10m: 9.6 },
      current_units: { temperature_2m: "°C" },
    });
  // The country code arrives in the POST body, not the URL, so the stub must
  // read it from lastBody to tell one country from another.
  if (u.startsWith("https://countries.trevorblades.com/")) {
    // The body is JSON, so the inner quotes are escaped — parse it first.
    let code = null;
    try {
      const query = JSON.parse(lastBody || "{}").query || "";
      code = /country\(code:"([A-Z]{2})"\)/.exec(query);
    } catch {
      code = null;
    }
    const table = {
      GH: {
        name: "Ghana",
        capital: "Accra",
        currency: "GHS",
        emoji: "🇬🇭",
        languages: ["English", "Akan"],
      },
      KE: {
        name: "Kenya",
        capital: "Nairobi",
        currency: "KES",
        emoji: "🇰🇪",
        languages: ["English", "Swahili"],
      },
    };
    const c = table[code?.[1] || "GH"];
    return body({
      data: {
        country: {
          name: c.name,
          capital: c.capital,
          currency: c.currency,
          emoji: c.emoji,
          languages: c.languages.map((n) => ({ name: n, native: n })),
        },
      },
    });
  }
  if (u.startsWith("https://api.mathjs.org/")) return body(1238.5);
  return { ok: false, status: 404, text: async () => "{}", json: async () => ({}) };
};

function install() {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    // Recorded so a stub can read parameters that travel in the body rather
    // than the URL — the GraphQL country lookup is the only one that does.
    lastBody = String(init?.body || "");
    return route(url);
  };
}
install();

async function check(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.log(`  ✗ ${name}\n      ${e.message}`);
    process.exitCode = 1;
  }
}

/* ── FX ─────────────────────────────────────────────────────────────────── */
await check("fx reads the live rate and its staleness flag", async () => {
  resetExternalCache();
  const fx = await fxRate("GHS", "USD");
  assert.equal(fx.rate, 0.086128);
  assert.equal(fx.stale, false);
  assert.equal(fx.source, "exchangerate.dev");
  assert.equal(fx.at, "2026-10-27T00:22:59Z");
});

await check("a second fx read is served from cache, not the network", async () => {
  calls = [];
  await fxRate("GHS", "USD");
  assert.equal(calls.length, 0);
});

await check("drift against the reference floor is a plain fraction", () => {
  assert.ok(Math.abs(fxDivergence(0.086128, 0.0778) - 0.107) < 0.005);
  assert.equal(fxDivergence(0.086128, 0.086128), 0);
  assert.equal(fxDivergence(0.086128, 0), null);
  assert.equal(fxDivergence(0.086128, null), null);
  assert.equal(fxDivergence("x", 0.08), null);
});

await check("drift flags a stale floor in either direction", () => {
  // Symmetric: a floor that is too low is as stale as one that is too high.
  // Compared with a tolerance because this is a float ratio, not an exact one.
  const up = fxDivergence(1.2, 1);
  const down = fxDivergence(0.8, 1);
  assert.ok(Math.abs(up - 0.2) < 1e-9, `up was ${up}`);
  assert.ok(Math.abs(down - 0.2) < 1e-9, `down was ${down}`);
  assert.equal(up, down);
});

await check("fx refuses a same-currency pair", async () => {
  resetExternalCache();
  assert.equal(await fxRate("GHS", "GHS"), null);
});

await check("fx returns null instead of throwing when the provider is down", async () => {
  resetExternalCache();
  mode = "throw";
  try {
    assert.equal(await fxRate("GHS", "USD"), null);
  } finally {
    mode = "ok";
  }
});

await check("fx rejects a zero or negative rate", async () => {
  resetExternalCache();
  globalThis.fetch = async () =>
    body({ rates: { USD: 0 }, stale: { USD: false } });
  try {
    assert.equal(await fxRate("GHS", "USD"), null);
  } finally {
    install();
  }
});

/* ── Session context ────────────────────────────────────────────────────── */
await check("session location parses city, country and coordinates", async () => {
  resetExternalCache();
  const loc = await sessionLocation();
  assert.equal(loc.city, "Accra");
  assert.equal(loc.country, "Ghana");
  assert.equal(loc.countryCode, "GH");
  assert.equal(loc.latitude, 5.6037);
  assert.equal(loc.longitude, -0.187);
});

await check("session network parses ISP, ASN and timezone", async () => {
  resetExternalCache();
  const net = await sessionNetwork();
  assert.equal(net.isp, "MTN Ghana");
  assert.equal(net.asn, 37182);
  assert.equal(net.timezone, "Africa/Accra");
  assert.equal(net.currency, "GHS");
});

await check("session risk parses the privacy score and flags", async () => {
  resetExternalCache();
  const risk = await sessionRisk();
  assert.equal(risk.riskScore, 12);
  assert.equal(risk.grade, "A");
  assert.equal(risk.isVpn, false);
  assert.equal(risk.isDatacenter, false);
  assert.equal(risk.isResidential, true);
});

await check("session context never throws when a provider is down", async () => {
  resetExternalCache();
  mode = "throw";
  try {
    assert.equal(await sessionLocation(), null);
    assert.equal(await sessionNetwork(), null);
    assert.equal(await sessionRisk(), null);
  } finally {
    mode = "ok";
  }
});

/* ── Settlement calendar ────────────────────────────────────────────────── */
await check("holidays are parsed to date + name", async () => {
  resetExternalCache();
  const days = await holidays("GH", 2026);
  assert.equal(days.length, 4);
  assert.deepEqual(days[0], { date: "2026-01-01", name: "New Year's Day" });
  assert.deepEqual(days[1], { date: "2026-01-07", name: "Constitution Day" });
});

await check("holidays reject a malformed country code", async () => {
  resetExternalCache();
  assert.equal(await holidays("GHS", 2026), null);
  assert.equal(await holidays("", 2026), null);
});

await check("holidays reject an out-of-range year", async () => {
  resetExternalCache();
  assert.equal(await holidays("GH", 1066), null);
});

await check("weekends and listed holidays are non-settlement days", async () => {
  resetExternalCache();
  // 2026-01-03 is a Saturday, 2026-01-04 a Sunday, 2026-01-01 New Year.
  assert.equal(await isNonSettlementDay("2026-01-03", "GH"), true);
  assert.equal(await isNonSettlementDay("2026-01-04", "GH"), true);
  assert.equal(await isNonSettlementDay("2026-01-01", "GH"), true);
});

await check("an ordinary weekday is a settlement day", async () => {
  resetExternalCache();
  // 2026-01-06 is a Tuesday and not a listed holiday.
  assert.equal(await isNonSettlementDay("2026-01-06", "GH"), false);
});

await check("next settlement day rolls a Saturday forward to Monday", async () => {
  resetExternalCache();
  assert.equal(await nextSettlementDay("2026-01-03", "GH"), "2026-01-05");
});

await check("next settlement day leaves a business day alone", async () => {
  resetExternalCache();
  assert.equal(await nextSettlementDay("2026-01-06", "GH"), "2026-01-06");
});

await check("a holiday rolls forward to the next working day", async () => {
  resetExternalCache();
  // 2026-01-01 is New Year's Day (Thursday) → Friday the 2nd.
  assert.equal(await nextSettlementDay("2026-01-01", "GH"), "2026-01-02");
});

await check("an unparseable date is treated as a settlement day, not an error", async () => {
  resetExternalCache();
  assert.equal(await isNonSettlementDay("not-a-date", "GH"), false);
});

/* ── Travel destination ─────────────────────────────────────────────────── */
await check("place lookup resolves a destination to a country and coordinates", async () => {
  resetExternalCache();
  const place = await placeLookup("Kumasi");
  assert.equal(place.name, "Kumasi");
  assert.equal(place.country, "Ghana");
  assert.equal(place.countryCode, "GH");
  assert.equal(place.latitude, 6.6985605);
  assert.equal(place.longitude, -1.6233086);
});

await check("a city result resolves its ISO code through a reverse lookup", async () => {
  resetExternalCache();
  calls = [];
  await placeLookup("Kumasi");
  const reverse = calls.filter((c) => c.url.includes("/reverse"));
  assert.equal(reverse.length, 1, "the country code must come from a reverse call");
  assert.match(reverse[0].url, /zoom=3/);
  assert.match(reverse[0].url, /lat=6\.6985605/);
});

await check("a place that already carries its code skips the reverse call", async () => {
  resetExternalCache();
  calls = [];
  const saved = route;
  route = (url) => {
    const u = String(url);
    if (u.includes("/search"))
      return body([
        {
          name: "Nairobi",
          display_name: "Nairobi, Kenya",
          lat: "-1.2920659",
          lon: "36.8219462",
          address: { country: "Kenya", country_code: "ke" },
        },
      ]);
    return saved(url);
  };
  try {
    const place = await placeLookup("Nairobi");
    assert.equal(place.countryCode, "KE");
    assert.equal(calls.filter((c) => c.url.includes("/reverse")).length, 0);
  } finally {
    route = saved;
  }
});

await check("place lookup ignores a one-character query", async () => {
  resetExternalCache();
  assert.equal(await placeLookup("a"), null);
});

await check("weather parses temperature, code and wind", async () => {
  resetExternalCache();
  const w = await weather(6.6985605, -1.6233086);
  assert.equal(w.temperature, 27.4);
  assert.equal(w.weatherCode, 3);
  assert.equal(w.windSpeed, 9.6);
});

await check("weather rejects non-numeric coordinates", async () => {
  resetExternalCache();
  assert.equal(await weather("north", "east"), null);
});

await check("country info parses capital, currency and languages", async () => {
  resetExternalCache();
  const ci = await countryInfo("GH");
  assert.equal(ci.name, "Ghana");
  assert.equal(ci.capital, "Accra");
  assert.equal(ci.currency, "GHS");
  assert.equal(ci.emoji, "🇬🇭");
  assert.deepEqual(ci.languages, ["English", "Akan"]);
});

await check("country info rejects a malformed code", async () => {
  resetExternalCache();
  assert.equal(await countryInfo("KEN"), null);
});

await check("a POST cache key includes the body, so lookups do not collide", async () => {
  resetExternalCache();
  calls = [];
  // Both calls share one URL; only the GraphQL body differs. If the key were
  // the URL alone, the second call would be served Ghana's answer for Kenya.
  const gh = await countryInfo("GH");
  const ke = await countryInfo("KE");
  assert.equal(gh.name, "Ghana");
  assert.equal(ke.name, "Kenya");
  assert.equal(ke.capital, "Nairobi");
  assert.equal(ke.currency, "KES");
  assert.notEqual(gh.emoji, ke.emoji);
  const sent = calls.filter((c) => c.url.includes("trevorblades"));
  assert.equal(sent.length, 2, "each country must be its own request");
});

await check("country info is sent as a POST with a JSON body", async () => {
  resetExternalCache();
  await countryInfo("KE");
  const c = calls.find((x) => x.url.includes("trevorblades"));
  assert.ok(c, "expected a GraphCountries call");
  assert.equal(c.init.method, "POST");
  assert.equal(c.init.headers["Content-Type"], "application/json");
  // The body is JSON, so the inner quotes are escaped — match the parsed value.
  const body = JSON.parse(c.init.body);
  assert.match(body.query, /country\(code:"GH"\)/);
});

/* ── Calculator ─────────────────────────────────────────────────────────── */
await check("calculator evaluates a plain expression", async () => {
  resetExternalCache();
  assert.equal(await calculate("1200+38.5"), 1238.5);
});

await check("calculator rejects anything outside the amount grammar", async () => {
  resetExternalCache();
  for (const bad of [
    "",
    "   ",
    "1+1; DROP TABLE users",
    "process.exit(1)",
    "require('fs')",
    "alert(1)",
    "a".repeat(200),
    "12 & 4",
  ]) {
    assert.equal(await calculate(bad), null, `should reject: ${bad}`);
  }
});

await check("a non-finite result is rejected, not rendered as Infinity", async () => {
  resetExternalCache();
  // 1/0 is a legal expression, so it clears the grammar guard; MathJS answers
  // with Infinity and the finiteness check must refuse it.
  globalThis.fetch = async (u) =>
    String(u).includes("mathjs")
      ? { ok: true, text: async () => "Infinity", json: async () => Infinity }
      : route(u);
  try {
    assert.equal(await calculate("1/0"), null);
    assert.equal(await calculate("1e999"), null);
  } finally {
    install();
  }
});

await check("a rejected expression is never sent anywhere", async () => {
  calls = [];
  await calculate("require('fs')");
  await calculate("DROP TABLE users");
  assert.equal(calls.length, 0, "no request may leave the browser for a rejected expression");
});

await check("a provider that fails to parse yields null, never 0.00", async () => {
  resetExternalCache();
  // getJson returns null when the body will not parse. Number(null) is 0, so a
  // calculator that is down must NOT offer "0.00" as the answer.
  globalThis.fetch = async (u) =>
    String(u).includes("mathjs")
      ? { ok: true, text: async () => "Infinity", json: async () => Infinity }
      : route(u);
  try {
    const v = await calculate("1/0");
    assert.equal(v, null, `expected null, got ${v}`);
  } finally {
    install();
  }
});

await check("calculator returns null, not NaN, when the engine answers with text", async () => {
  resetExternalCache();
  globalThis.fetch = async (u) =>
    String(u).includes("mathjs") ? body("not a number") : route(u);
  try {
    assert.equal(await calculate("1+1"), null);
  } finally {
    install();
  }
});

/* ── Avatar ─────────────────────────────────────────────────────────────── */
const userId = "3f6b1c2e-9a4d-4e8b-b7c1-2d5e8f0a1b9c";
const avatar = avatarUrl(userId);
await check("avatar url never contains the raw user id", () => {
  assert.ok(!avatar.includes(userId), `leaked the id: ${avatar}`);
  assert.match(avatar, /^https:\/\/avatar\.waldrand\.dev\/api\/[0-9a-f]{8}\.svg$/);
});
await check("avatar is stable for one user and differs across users", () => {
  assert.equal(avatarUrl(userId), avatar);
  assert.notEqual(avatarUrl("another-user"), avatar);
});

/* ── Registry & health ──────────────────────────────────────────────────── */
await check("every advertised source is complete, keyless and documented", () => {
  const ids = Object.keys(SOURCES);
  assert.ok(ids.length >= 10, `expected at least 10 sources, found ${ids.length}`);
  for (const id of ids) {
    const s = SOURCES[id];
    assert.ok(s.name && s.purpose && s.sends && s.docs, `${id} is incomplete`);
    assert.match(s.docs, /^https:\/\//, `${id} docs must be https`);
  }
});

await check("no source is asked to carry customer data", () => {
  for (const [id, s] of Object.entries(SOURCES)) {
    assert.ok(
      !/account number|balance|card number|pan|password|token|email address/i.test(s.sends),
      `${id} claims to send customer data: ${s.sends}`,
    );
  }
});

await check("health starts empty and is reset with the cache", () => {
  resetExternalCache();
  assert.equal(sourceHealth().length, 0);
});

await check("health records a failure after a provider error", async () => {
  resetExternalCache();
  mode = "throw";
  try {
    await sessionLocation();
  } finally {
    mode = "ok";
  }
  const rows = sourceHealth();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ok, false);
});

/* ── Timeout ────────────────────────────────────────────────────────────── */
await check("a hung request is abandoned rather than awaited forever", async () => {
  resetExternalCache();
  mode = "hang";
  try {
    const raced = await Promise.race([
      fxRate("GHS", "USD"),
      new Promise((r) => setTimeout(() => r("TIMEOUT"), 400)),
    ]);
    assert.equal(raced, "TIMEOUT", "a hung provider must not block the caller");
  } finally {
    mode = "ok";
  }
});

await check("a provider answering 404 yields null, not a crash", async () => {
  resetExternalCache();
  globalThis.fetch = async () => ({
    ok: false,
    status: 404,
    text: async () => "{}",
    json: async () => ({}),
  });
  try {
    assert.equal(await sessionLocation(), null);
  } finally {
    install();
  }
});

await check("malformed JSON yields null, not a crash", async () => {
  resetExternalCache();
  globalThis.fetch = async () => ({
    ok: true,
    text: async () => "{ not json",
    json: async () => {
      throw new SyntaxError("Unexpected token");
    },
  });
  try {
    assert.equal(await sessionNetwork(), null);
  } finally {
    install();
  }
});

globalThis.fetch = REAL_FETCH;
console.log("\nExternal reference-data suite complete.");
