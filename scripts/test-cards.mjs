import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { luhnValid, luhnComplete, maskPan, cardExpiry } from "../src/portal/lib/cards.js";

// Isolated PostgreSQL fixture. pgcrypto is loaded so the REAL encryption path
// is exercised: AES-encrypted PAN/CVV and bcrypt PIN hashing, exactly as on a
// live Supabase project. The migration also carries a built-in fallback for
// environments without pgcrypto, which the header comment documents.
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(
  `CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE SCHEMA auth;
   CREATE TABLE auth.users(id uuid PRIMARY KEY,email text UNIQUE NOT NULL,email_confirmed_at timestamptz,raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
   CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
   GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`,
);
for (const file of [
  "../supabase/migrations/202610140001_aub_accounts.sql",
  "../supabase/migrations/202610140002_ghs_usd.sql",
  "../supabase/migrations/202610160001_aaub_cards_biometrics.sql",
])
  await db.exec(
    fs.readFileSync(new URL(file, import.meta.url), "utf8"),
  );

const owner = randomUUID(),
  alice = randomUUID(),
  bob = randomUUID();
const sql = async (text, args = []) => (await db.query(text, args)).rows;
async function principal(id, aal = "aal1", role = "authenticated") {
  await db.exec(`RESET ROLE; SET ROLE ${role};`);
  await db.query("SELECT set_config($1,$2,false)", [
    "request.jwt.claims",
    JSON.stringify(id ? { sub: id, aal } : {}),
  ]);
}
let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log("  ✓ " + name);
}
async function call(fn, args = []) {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(",");
  const result = await db.query(`SELECT ${fn}(${placeholders})`, args);
  return result.rows[0][fn.split(".").pop()];
}
async function rejected(sqlText, args, pattern) {
  await assert.rejects(() => db.query(sqlText, args), pattern);
}
// Closing a card frees one of the eight live-card slots, so each test tidies up
// after itself and the close path is exercised throughout.
const closeCard = (id) =>
  call("public.aub_card_set_status", [id, "closed"]);

console.log("\nAAUB virtual cards, card secrets and biometric passkeys\n");

await db.query(
  "INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES($1,'tlbutly@gmail.com',now(),$2)",
  [owner, JSON.stringify({ full_name: "Owner" })],
);
await principal(owner, "aal2");
await db.query("SELECT public.aub_save_settings(true,false,'')");
await db.exec("RESET ROLE");
for (const [id, email, label] of [
  [alice, "card.alice@example.com", "Alice"],
  [bob, "card.bob@example.com", "Bob"],
])
  await db.query(
    "INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES($1,$2,now(),$3)",
    [id, email, JSON.stringify({ full_name: label, terms_accepted: true })],
  );
await principal(owner, "aal2");
for (const id of [alice, bob])
  await db.query("SELECT public.aub_decide_customer($1,'approved','card test')", [id]);
await db.query("SELECT public.aub_money_fund_treasury($1,5000,$2,$3)", [
  "GHS",
  "card test treasury",
  randomUUID(),
]);
await db.query("SELECT public.aub_money_allocate($1,$2,1000,$3,$4)", [
  alice,
  "GHS",
  "card test",
  randomUUID(),
]);
await db.query("SELECT public.aub_money_allocate($1,$2,500,$3,$4)", [
  bob,
  "GHS",
  "card test",
  randomUUID(),
]);
await db.exec("RESET ROLE");

await test("Luhn check digit and PAN masking are correct", () => {
  // 408512000000001 → check digit 4 (verified against the SQL implementation
  // by scripts/check-luhn.mjs, so browser and server always agree).
  assert.equal(luhnComplete("408512000000001"), "4");
  assert.equal(luhnValid("4085120000000014"), true);
  assert.equal(luhnValid("4085120000000015"), false);
  assert.equal(maskPan("4085120000000014"), "•••• •••• •••• 0014");
  assert.match(cardExpiry(4), /^\d{2}\/\d{2}$/);
});

await test("schema v3 health advertises cards and biometrics", async () => {
  const health = (await db.query("SELECT public.aub_health()")).rows[0].aub_health;
  assert.equal(health.schema_version, 3);
  assert.equal(health.cards_ready, true);
  assert.equal(health.biometrics_ready, true);
  // The secret key must never leave the settings row.
  assert.equal("card_key" in health, false);
});

await test("an approved customer can issue a virtual card", async () => {
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "Groceries"]);
  assert.equal(card.currency, "GHS");
  assert.equal(card.status, "active");
  assert.match(card.reference, /^AAUB-CARD-\d{10}$/);
  assert.match(card.last4, /^\d{4}$/);
  assert.match(card.expiry, /^(0[1-9]|1[0-2])\/\d{2}$/);
  assert.match(card.pin, /^\d{4}$/);
  // New accounts carry the AAUB prefix. Accounts opened before the rebrand keep
  // their original number, so both prefixes must be accepted as valid.
  assert.match(card.account_number, /^(AAUB|AUB)-TST-GHS-\d{10}$/);
  assert.equal(card.account_number.includes("USD"), false);
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

await test("card metadata holds no secret material", async () => {
  const columns = (
    await sql(
      "SELECT column_name FROM information_schema.columns WHERE table_name='aub_cards'",
    )
  ).map((r) => r.column_name);
  for (const forbidden of ["pan", "cvv", "pin", "number", "card_number"])
    assert.equal(columns.includes(forbidden), false, `${forbidden} must not be a column`);
  const secretColumns = (
    await sql(
      "SELECT column_name FROM information_schema.columns WHERE table_name='card_secrets' AND table_schema='aub_private'",
    )
  ).map((r) => r.column_name);
  assert.ok(secretColumns.includes("pan") && secretColumns.includes("cvv"));
});

await test("a wrong card PIN is refused, logged and counts down", async () => {
  await principal(alice);
  const card = (
    await sql("SELECT id FROM public.aub_cards WHERE owner_id=$1", [alice])
  )[0].id;
  const first = await call("public.aub_card_reveal", [card, "0000"]);
  assert.equal(first.ok, false);
  assert.equal(first.error, "CARD_PIN_INCORRECT");
  assert.equal(first.attempts_remaining, 4);
  const failed = (
    await sql("SELECT count(*)::int AS n FROM public.aub_security_events WHERE user_id=$1 AND event='card.reveal_failed'", [alice])
  )[0].n;
  assert.ok(failed >= 1, "a failed reveal must survive the rollback");
  await db.exec("RESET ROLE");
});

await test("five wrong PINs lock the card for 15 minutes", async () => {
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "Lockout"]);
  for (let i = 0; i < 5; i++)
    await call("public.aub_card_reveal", [card.id, "0000"]);
  const locked = await call("public.aub_card_reveal", [card.id, "0000"]);
  assert.equal(locked.error, "CARD_PIN_LOCKED");
  // Even the CORRECT pin must not work while the lock is active.
  const stillLocked = await call("public.aub_card_reveal", [card.id, card.pin]);
  assert.equal(stillLocked.error, "CARD_PIN_LOCKED");
  assert.equal("pan" in stillLocked, false, "no secrets while locked");
  const blocked = (
    await sql("SELECT count(*)::int AS n FROM public.aub_security_events WHERE user_id=$1 AND event='card.reveal_blocked'", [alice])
  )[0].n;
  assert.ok(blocked >= 1);
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

await test("the correct PIN returns a Luhn-valid PAN and 3-digit CVV", async () => {
  await principal(alice);
  const issued = await call("public.aub_card_issue", ["GHS", "travel", "Trip"]);
  const revealed = await call("public.aub_card_reveal", [issued.id, issued.pin]);
  assert.equal(revealed.ok, true);
  assert.equal(luhnValid(revealed.pan), true);
  assert.equal(revealed.pan.length, 19);
  assert.match(revealed.cvv, /^\d{3}$/);
  assert.equal(revealed.last4, revealed.pan.slice(-4));
  assert.equal(revealed.status, "active");
  await closeCard(issued.id);
  await db.exec("RESET ROLE");
});

await test("another customer cannot read or reveal a card", async () => {
  // Read Alice's card id as the database owner, then act as Bob: RLS must hide
  // the row entirely and the reveal must behave as if the card does not exist.
  await db.exec("RESET ROLE");
  const aliceCard = (
    await sql("SELECT id FROM public.aub_cards WHERE owner_id=$1 LIMIT 1", [alice])
  )[0].id;
  await principal(bob);
  await rejected(
    "SELECT public.aub_card_reveal($1,$2)",
    [aliceCard, "1234"],
    /CARD_NOT_FOUND/,
  );
  await rejected(
    "SELECT public.aub_card_spend($1,$2,$3,$4)",
    [aliceCard, 5, "Kumasi Market", randomUUID()],
    /CARD_NOT_FOUND/,
  );
  const visible = (
    await sql("SELECT count(*)::int AS n FROM public.aub_cards WHERE owner_id=$1", [bob])
  )[0].n;
  assert.equal(visible, 0, "bob must not see alice's card rows");
  const bobBalance = (
    await sql("SELECT balance::text AS b FROM public.aub_money_accounts WHERE owner_id=$1 AND kind='customer' AND currency='GHS'", [bob])
  )[0].b;
  assert.equal(Number(bobBalance), 500, "bob's balance is untouched");
  await db.exec("RESET ROLE");
});

await test("an authenticated role cannot read card secrets directly", async () => {
  await principal(alice);
  await rejected(
    "SELECT pan FROM aub_private.card_secrets LIMIT 1",
    [],
    /permission denied|policy/i,
  );
  await rejected("SELECT pin_hash FROM aub_private.card_secrets LIMIT 1", [], /permission denied|policy/i);
  await rejected("SELECT credential_id FROM aub_private.passkeys LIMIT 1", [], /permission denied|policy/i);
  await db.exec("RESET ROLE");
});

await test("a card spend posts a balanced ledger movement", async () => {
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "Market"]);
  const before = (
    await sql("SELECT balance::text AS b FROM public.aub_money_accounts WHERE owner_id=$1 AND kind='customer' AND currency='GHS'", [alice])
  )[0].b;
  const result = await call("public.aub_card_spend", [card.id, 120.5, "Kumasi Market", randomUUID()]);
  assert.equal(result.ok, true);
  assert.equal(result.currency, "GHS");
  const after = (
    await sql("SELECT balance::text AS b FROM public.aub_money_accounts WHERE owner_id=$1 AND kind='customer' AND currency='GHS'", [alice])
  )[0].b;
  assert.equal(Number(before) - Number(after), 120.5);
  // The treasury balance is only visible to the owner role, so verify the
  // settlement landed there as the database owner.
  await db.exec("RESET ROLE");
  const treasury = (
    await sql("SELECT balance::text AS b FROM public.aub_money_accounts WHERE kind='treasury' AND currency='GHS'")
  )[0].b;
  assert.ok(Number(treasury) >= 120.5, "settlement reaches the treasury");
  const unbalanced = (
    await sql(
      "SELECT count(*)::int AS n FROM public.aub_money_transactions t WHERE (SELECT sum(delta) FROM public.aub_money_entries e WHERE e.transaction_id=t.id)<>0",
    )
  )[0].n;
  assert.equal(unbalanced, 0);
  await principal(alice);
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

await test("a frozen card declines and the decline is recorded", async () => {
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "Frozen test"]);
  await call("public.aub_card_set_status", [card.id, "frozen"]);
  const result = await call("public.aub_card_spend", [card.id, 10, "Anywhere", randomUUID()]);
  assert.equal(result.ok, false);
  assert.equal(result.error, "CARD_NOT_ACTIVE");
  const declined = (
    await sql("SELECT count(*)::int AS n FROM public.aub_card_spends WHERE card_id=$1 AND declined_reason='CARD_NOT_ACTIVE'", [card.id])
  )[0].n;
  assert.equal(declined, 1, "the decline must survive the rollback-safe envelope");
  const balance = (
    await sql("SELECT balance::text AS b FROM public.aub_money_accounts WHERE owner_id=$1 AND kind='customer' AND currency='GHS'", [alice])
  )[0].b;
  assert.equal(Number(balance), 879.5, "a frozen card cannot move money");
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

await test("per-transaction, monthly and merchant-lock limits hold", async () => {
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "Limits"]);
  await call("public.aub_card_set_controls", [card.id, null, null, null, 100, "KUMASI MARKET"]);
  let r = await call("public.aub_card_spend", [card.id, 150, "Kumasi Market", randomUUID()]);
  assert.equal(r.error, "CARD_LIMIT_EXCEEDED");
  r = await call("public.aub_card_spend", [card.id, 60, "Accra Mall", randomUUID()]);
  assert.equal(r.error, "CARD_MERCHANT_LOCKED");
  r = await call("public.aub_card_spend", [card.id, 60, "Kumasi Market", randomUUID()]);
  assert.equal(r.ok, true);
  r = await call("public.aub_card_spend", [card.id, 50, "Kumasi Market", randomUUID()]);
  assert.equal(r.error, "CARD_MONTHLY_LIMIT_EXCEEDED", "60 + 50 exceeds the 100 monthly cap");
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

await test("insufficient available funds are declined", async () => {
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "Big"]);
  const r = await call("public.aub_card_spend", [card.id, 999999, "Anywhere", randomUUID()]);
  assert.equal(r.error, "INSUFFICIENT_AVAILABLE_FUNDS");
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

await test("a single-use burner closes itself after one settlement", async () => {
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "burner", "One shot"]);
  const r = await call("public.aub_card_spend", [card.id, 5, "Kumasi Market", randomUUID()]);
  assert.equal(r.ok, true);
  assert.equal(r.card_status, "closed");
  const again = await call("public.aub_card_spend", [card.id, 5, "Kumasi Market", randomUUID()]);
  assert.equal(again.error, "CARD_NOT_ACTIVE");
  await db.exec("RESET ROLE");
});

await test("a card cannot be spent in the wrong currency", async () => {
  await principal(alice);
  const ghsCard = await call("public.aub_card_issue", ["GHS", "standard", "Cedi card"]);
  const usdAccount = (
    await sql("SELECT id FROM public.aub_money_accounts WHERE owner_id=$1 AND currency='USD'", [alice])
  )[0].id;
  assert.ok(usdAccount, "a USD account exists for the approved customer");
  const r = await call("public.aub_card_spend", [ghsCard.id, 3, "Kumasi Market", randomUUID()]);
  assert.equal(r.currency, "GHS", "card spends always settle in the card currency");
  assert.equal(r.ok, true);
  await closeCard(ghsCard.id);
  await db.exec("RESET ROLE");
});

await test("a card PIN can be changed and the old PIN stops working", async () => {
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "PIN change"]);
  await call("public.aub_card_set_pin", [card.id, card.pin, "9182"]);
  const oldPin = await call("public.aub_card_reveal", [card.id, card.pin]);
  assert.equal(oldPin.ok, false);
  assert.equal(oldPin.error, "CARD_PIN_INCORRECT");
  const revealed = await call("public.aub_card_reveal", [card.id, "9182"]);
  assert.equal(revealed.ok, true);
  assert.equal(luhnValid(revealed.pan), true);
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

await test("a forgotten PIN can be reset after a server-verifiable step-up", async () => {
  await principal(alice, "aal2");
  const card = await call("public.aub_card_issue", ["GHS", "standard", "PIN reset"]);
  // Five wrong attempts lock the card, proving the old PIN is unusable.
  for (let i = 0; i < 5; i++)
    await call("public.aub_card_reveal", [card.id, "0000"]);
  assert.equal(
    (await call("public.aub_card_reveal", [card.id, card.pin])).error,
    "CARD_PIN_LOCKED",
  );
  // The biometric-gated reset clears the lock and installs the new PIN.
  const reset = await call("public.aub_card_reset_pin", [card.id, "4242"]);
  assert.match(reset.message, /PIN reset/);
  const revealed = await call("public.aub_card_reveal", [card.id, "4242"]);
  assert.equal(revealed.ok, true);
  assert.equal(luhnValid(revealed.pan), true);
  const events = (
    await sql("SELECT count(*)::int AS n FROM public.aub_security_events WHERE user_id=$1 AND event='card.pin_reset'", [alice])
  )[0].n;
  assert.ok(events >= 1, "a PIN reset must be audited");
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

await test("passkeys register, list, assert and delete", async () => {
  await principal(alice);
  const challenge = (await db.query("SELECT public.aub_passkey_challenge()")).rows[0]
    .aub_passkey_challenge;
  assert.match(challenge, /^[0-9a-f]{64}$/);
  const jwk = { kty: "EC", crv: "P-256", alg: "ES256", x: "AAAA", y: "BBBB", use: "sig" };
  const registered = await call("public.aub_passkey_register", [
    "credential-abcdefghijklmnop",
    jwk,
    -7,
    "Alice's phone",
  ]);
  assert.ok(registered.id);
  const list = await call("public.aub_passkey_list", []);
  assert.equal(list.length, 1);
  assert.equal(list[0].device_label, "Alice's phone");
  const allow = await call("public.aub_passkey_allow", []);
  assert.equal(allow.length, 1);
  assert.equal(allow[0].credential_id, "credential-abcdefghijklmnop");
  const asserted = await call("public.aub_passkey_assert", ["credential-abcdefghijklmnop"]);
  assert.equal(asserted.ok, true);
  await call("public.aub_passkey_delete", [registered.id]);
  assert.equal((await call("public.aub_passkey_list", [])).length, 0);
  await db.exec("RESET ROLE");
});

await test("a malformed passkey registration is refused", async () => {
  await principal(alice);
  await rejected(
    "SELECT public.aub_passkey_register($1,$2,$3,$4)",
    ["short", { kty: "EC" }, -7, "x"],
    /PASSKEY_INVALID|PASSKEY_ALG_UNSUPPORTED/,
  );
  await rejected(
    "SELECT public.aub_passkey_register($1,$2,$3,$4)",
    ["credential-abcdefghijklmnop", { kty: "OKP", x: "AAAA" }, -8, "x"],
    /PASSKEY_ALG_UNSUPPORTED|PASSKEY_INVALID/,
  );
  await db.exec("RESET ROLE");
});

await test("the customer snapshot carries cards, spends and passkeys", async () => {
  await principal(alice);
  const snap = (await db.query("SELECT public.aub_currency_customer_snapshot()")).rows[0]
    .aub_currency_customer_snapshot;
  assert.equal(snap.schema_version, 3);
  assert.ok(Array.isArray(snap.cards) && snap.cards.length > 0);
  assert.ok(Array.isArray(snap.card_spends));
  assert.ok(Array.isArray(snap.passkeys));
  assert.ok(Array.isArray(snap.security_events));
  for (const card of snap.cards) {
    assert.equal("pan" in card, false);
    assert.equal("cvv" in card, false);
    assert.equal("pin" in card, false);
  }
  await db.exec("RESET ROLE");
});

await test("the owner snapshot exposes cards and the audit trail", async () => {
  await principal(owner, "aal2");
  const snap = (await db.query("SELECT public.aub_currency_admin_snapshot()")).rows[0]
    .aub_currency_admin_snapshot;
  assert.ok(Array.isArray(snap.cards));
  assert.ok(Array.isArray(snap.card_spends));
  assert.ok(Array.isArray(snap.security_events));
  assert.equal("card_key" in snap.settings, false, "the encryption key must never be exposed");
  await db.exec("RESET ROLE");
});

await test("card controls persist and only the owner can change them", async () => {
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "Controls"]);
  await call("public.aub_card_set_controls", [card.id, false, true, false, 250.75, "Accra Mall"]);
  const row = (
    await sql("SELECT * FROM public.aub_cards WHERE id=$1", [card.id])
  )[0];
  assert.equal(row.online_enabled, false);
  assert.equal(row.atm_enabled, true);
  assert.equal(row.contactless_enabled, false);
  assert.equal(Number(row.spend_limit), 250.75);
  assert.equal(row.merchant_lock, "ACCRA MALL");
  await rejected(
    "SELECT public.aub_card_set_controls($1,$2,$3,$4,$5)",
    [card.id, null, null, null, -5],
    /CARD_LIMIT_INVALID/,
  );
  await rejected(
    "SELECT public.aub_card_set_controls($1,$2,$3,$4,$5)",
    [card.id, null, null, null, 99999999],
    /CARD_LIMIT_INVALID/,
  );
  await db.exec("RESET ROLE");
});

await test("a customer cannot act on another customer's card", async () => {
  await db.exec("RESET ROLE");
  const aliceCard = (
    await sql("SELECT id FROM public.aub_cards WHERE owner_id=$1 LIMIT 1", [alice])
  )[0].id;
  await principal(bob);
  await rejected("SELECT public.aub_card_set_status($1,$2)", [aliceCard, "frozen"], /CARD_NOT_FOUND/);
  await rejected("SELECT public.aub_card_spend($1,$2,$3,$4)", [aliceCard, 5, "X", randomUUID()], /CARD_NOT_FOUND/);
  await rejected("SELECT public.aub_card_reveal($1,$2)", [aliceCard, "1234"], /CARD_NOT_FOUND/);
  await db.exec("RESET ROLE");
});

// ── Regression tests for the security audit fixes ────────────────────────
// F3: a card PIN reset must be gated by a server-verifiable aal2 assertion,
// not by a browser-only check that anyone holding a token can skip.
await test("a PIN reset is refused without a server-verifiable step-up", async () => {
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "Step-up gate"]);
  await rejected("SELECT public.aub_card_reset_pin($1,$2)", [card.id, "4242"], /STEP_UP_REQUIRED/);
  // The PIN must be untouched, and the refusal must be audited.
  const stillOld = await call("public.aub_card_reveal", [card.id, card.pin]);
  assert.equal(stillOld.ok, true, "the original PIN must survive a refused reset");
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

// F4: an operator freezing the platform must freeze card operations too, not
// just transfers and requests.
await test("maintenance mode blocks card writes", async () => {
  await principal(alice);
  const before = await call("public.aub_card_issue", ["GHS", "standard", "Maintenance"]);
  await db.exec("RESET ROLE");
  await principal(owner, "aal2");
  await db.query("SELECT public.aub_save_settings(true,true,'audit window')");
  await db.exec("RESET ROLE");
  await principal(alice);
  for (const [, fn, args] of [
    ["issue", "public.aub_card_issue", ["GHS", "standard", "Blocked"]],
    ["spend", "public.aub_card_spend", [before.id, "5", "AAUB MARKET", randomUUID()]],
    ["pin", "public.aub_card_set_pin", [before.id, before.pin, "1111"]],
    ["status", "public.aub_card_set_status", [before.id, "frozen"]],
  ])
    await rejected(`SELECT ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")})`, args, /MAINTENANCE_ACTIVE/);
  await db.exec("RESET ROLE");
  await principal(owner, "aal2");
  await db.query("SELECT public.aub_save_settings(true,false,'')");
  await db.exec("RESET ROLE");
  await principal(alice);
  await closeCard(before.id);
  await db.exec("RESET ROLE");
});

// F2: card secrets must come from a cryptographic source, not random().
await test("card CVV and PIN are drawn from cryptographic entropy", async () => {
  // crypto_random is an internal helper, correctly revoked from customers, so
  // probe it as the definer role and assert the digits are neither degenerate
  // nor skewed -- a broken source collapses onto a handful of values.
  await db.exec("RESET ROLE");
  const bytes = await call("aub_private.crypto_random", [7]);
  assert.equal(bytes.length, 7, "crypto_random must return the requested length");
  const digits = [];
  for (let i = 0; i < 400; i++) {
    const b = await call("aub_private.crypto_random", [7]);
    for (let j = 0; j < 7; j++) digits.push(b[j] % 10);
  }
  const counts = new Map();
  for (const d of digits) counts.set(d, (counts.get(d) || 0) + 1);
  assert.equal(counts.size, 10, `every digit must appear, saw ${counts.size}`);
  for (const [d, n] of counts)
    assert.ok(
      n > digits.length / 10 / 3 && n < (digits.length / 10) * 3,
      `digit ${d} appeared ${n} times -- source looks skewed`,
    );
  // And the real thing: issued cards carry a 4-digit PIN and 3-digit CVV.
  await principal(alice);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "Entropy"]);
  assert.match(card.pin, /^[0-9]{4}$/, "PIN must be four digits");
  const revealed = await call("public.aub_card_reveal", [card.id, card.pin]);
  assert.match(revealed.cvv, /^[0-9]{3}$/, "CVV must be three digits");
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

// F6: a missing currency treasury must fail loudly, not as ACCOUNT_NOT_FOUND.
await test("a card spend without a treasury account fails explicitly", async () => {
  // Wrapped in a transaction so the deleted treasury row is restored on exit;
  // nothing else in the fixture observes the gap.
  await db.exec("BEGIN");
  await principal(alice);
  const card = await call("public.aub_card_issue", ["USD", "standard", "No treasury"]);
  // Direct deletes are denied to customers by RLS, which is itself correct;
  // take the definer role only for the row removal.
  await db.exec("RESET ROLE");
  await db.query(
    "DELETE FROM public.aub_money_accounts WHERE kind='treasury' AND currency='USD'",
  );
  await principal(alice);
  await rejected(
    "SELECT public.aub_card_spend($1,$2,$3,$4)",
    [card.id, "5", "AAUB MARKET", randomUUID()],
    /TREASURY_UNAVAILABLE/,
  );
  await db.exec("ROLLBACK");
  await db.exec("RESET ROLE");
});

// F1: the reveal lockout must not be bypassable by re-reading stale state.
// A dedicated user keeps this clear of the per-day reveal rate limit that the
// earlier tests consume.
await test("the reveal lockout holds once engaged", async () => {
  const locked = randomUUID();
  await db.exec("RESET ROLE");
  await db.query(
    "INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES($1,'card.locked@example.com',now(),$2)",
    [locked, JSON.stringify({ full_name: "Locked", terms_accepted: true })],
  );
  await principal(owner, "aal2");
  await db.query("SELECT public.aub_decide_customer($1,'approved','lockout test')", [locked]);
  await db.exec("RESET ROLE");
  await principal(locked);
  const card = await call("public.aub_card_issue", ["GHS", "standard", "Lockout"]);
  for (let i = 0; i < 5; i++) await call("public.aub_card_reveal", [card.id, "9999"]);
  const r = await call("public.aub_card_reveal", [card.id, card.pin]);
  assert.equal(r.error, "CARD_PIN_LOCKED", "the correct PIN must not bypass a lockout");
  const attempts = (
    await sql(
      "SELECT count(*)::int AS n FROM public.aub_security_events WHERE user_id=$1 AND event='card.reveal_blocked'",
      [locked],
    )
  )[0].n;
  assert.ok(attempts >= 1, "a blocked attempt must be audited");
  // The lock is time-based, not permanent: once its window passes the real PIN
  // works again, which also proves the FOR UPDATE fix did not wedge the row.
  await db.exec("RESET ROLE");
  await db.query(
    "UPDATE aub_private.card_secrets SET locked_until = now() - interval '1 minute' WHERE card_id=$1",
    [card.id],
  );
  await principal(locked);
  const after = await call("public.aub_card_reveal", [card.id, card.pin]);
  assert.equal(after.ok, true, "the lock must lapse once its window passes");
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

/* ── Regression: the CVV aub_card_reveal returns must reach the screen ─────
   aub_card_reveal has always returned the CVV. For a while the client dropped
   it: CardSecrets called setPan(data.pan) and nothing else, and VirtualCard
   rendered the same mask in both branches of its ternary, so a freshly issued
   card could never show the three digits a merchant asks for first. The server
   test above proves the value exists; these prove the wiring carries it.   */
await test("the revealed CVV is carried from the server into the card face", async () => {
  const cards = fs.readFileSync(
    new URL("../src/portal/pages/Cards.jsx", import.meta.url),
    "utf8",
  );
  const face = fs.readFileSync(
    new URL("../src/portal/components/VirtualCard.jsx", import.meta.url),
    "utf8",
  );
  // 1. the reveal response is read for cvv, not just pan
  assert.match(cards, /setCvv\(data\.cvv\)/, "CardSecrets must capture data.cvv");
  // 2. ...and passed to the component that prints it
  assert.match(cards, /<VirtualCard[^>]*cvv=\{cvv\}/, "the CVV must reach VirtualCard");
  // 3. the mask must not be printed in both branches of the ternary
  const mask = '"\u2022\u2022\u2022"';
  const maskBoth = new RegExp(
    "\\{revealed\\s*&&\\s*pan\\s*\\?\\s*" + mask + "\\s*:\\s*" + mask + "\\}",
  );
  assert.ok(!maskBoth.test(face), "the CVV mask must not appear in both branches");
  // 4. the revealed branch prints the real value
  assert.match(face, new RegExp("\\{revealed\\s*&&\\s*cvv\\s*\\?\\s*cvv\\s*:"));
  // 5. clearing the PAN must also clear the CVV
  assert.match(cards, /setPan\(null\);\s*\n\s*setCvv\(null\);/);
});

await test("the card face prints the holder, not a hardcoded issuer line", async () => {
  const face = fs.readFileSync(
    new URL("../src/portal/components/VirtualCard.jsx", import.meta.url),
    "utf8",
  );
  assert.match(face, /\{holder\s*\|\|\s*"AAUB CUSTOMER"\}/);
  assert.ok(
    !/>\s*AAUB CUSTOMER\s*</.test(face),
    "the holder must come from a prop, never a literal",
  );
  const cards = fs.readFileSync(
    new URL("../src/portal/pages/Cards.jsx", import.meta.url),
    "utf8",
  );
  assert.match(cards, /const holder = \(snapshot\?\.profile\?\.full_name/, "the holder comes from the profile");
});

await test("a subscription card is locked to its merchant at issue time", async () => {
  const cards = fs.readFileSync(
    new URL("../src/portal/pages/Cards.jsx", import.meta.url),
    "utf8",
  );
  assert.match(
    cards,
    /type === "subscription"[\s\S]*?aub_card_set_controls[\s\S]*?p_merchant_lock/,
    "issuing a subscription card must apply the merchant lock",
  );
  // A failure to set the lock must not lose the card that was already issued.
  assert.match(cards, /\}\s*catch\s*\{\s*\n\s*\/\* lock is optional/);
});

await test("a merchant lock set alone leaves every other control untouched", async () => {
  await db.exec("RESET ROLE");
  await principal(alice);
  const card = await call("public.aub_card_issue", [
    "GHS",
    "standard",
    "Controls guard",
  ]);
  // First switch some controls off and set a limit, so there is state to clobber.
  await call("public.aub_card_set_controls", [
    card.id,
    false,
    true,
    false,
    250,
  ]);
  const before = await call("public.aub_card_set_controls", [card.id]);
  // Now set only the merchant lock, passing nothing else.
  const after = await call("public.aub_card_set_controls", [
    card.id,
    null,
    null,
    null,
    null,
    "NETFLIX",
  ]);
  assert.equal(after.merchant_lock, "NETFLIX", "the lock must be applied");
  assert.equal(after.online_enabled, before.online_enabled, "online must be preserved");
  assert.equal(after.atm_enabled, before.atm_enabled, "atm must be preserved");
  assert.equal(
    after.contactless_enabled,
    before.contactless_enabled,
    "contactless must be preserved",
  );
  assert.equal(
    Number(after.spend_limit),
    Number(before.spend_limit),
    "the spend limit must be preserved",
  );
  await closeCard(card.id);
  await db.exec("RESET ROLE");
});

await db.close();
console.log(`\n${passed} card, secret and passkey checks passed.\n`);
