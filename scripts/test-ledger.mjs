import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { helpReply } from "../src/portal/lib/config.js";

// Isolated PostgreSQL test database. Auth identities/JWT claims below are test
// fixtures only; the production app uses Supabase's verified JWTs and users.
const db = new PGlite();
await db.exec(`
 CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
 CREATE SCHEMA auth;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,email text UNIQUE NOT NULL,email_confirmed_at timestamptz,raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
 CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
 GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;
`);
await db.exec(
  fs.readFileSync(
    new URL(
      "../supabase/migrations/202610140001_aub_accounts.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
const owner = randomUUID(),
  alice = randomUUID(),
  bob = randomUUID(),
  unverified = randomUUID();
async function principal(id, aal = "aal1", role = "authenticated") {
  await db.exec(`RESET ROLE; SET ROLE ${role};`);
  await db.query("SELECT set_config($1,$2,false)", [
    "request.jwt.claims",
    JSON.stringify(id ? { sub: id, aal } : {}),
  ]);
}
async function sql(text, args = []) {
  return (await db.query(text, args)).rows;
}
async function rejected(text, args, pattern) {
  await assert.rejects(() => db.query(text, args), pattern);
}
let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}
console.log("\nAUB PostgreSQL ledger and authorization tests\n");
await test("schema installs, registration is closed, anonymous private data is denied", async () => {
  await principal(null, "aal1", "anon");
  const h = (await sql("SELECT public.aub_health() AS value"))[0].value;
  assert.equal(h.registration_open, false);
  assert.equal(h.cash_value, false);
  await rejected("SELECT * FROM public.aub_profiles", [], /permission denied/);
  await rejected("SELECT public.aub_admin_snapshot()", [], /permission denied/);
});
await test("a confirmed owner gets the designated role; MFA is still required", async () => {
  await db.exec("RESET ROLE");
  await db.query(
    "INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES($1,'tlbutly@gmail.com',now(),$2)",
    [owner, JSON.stringify({ full_name: "AAUB owner", role: "customer" })],
  );
  await principal(owner);
  assert.equal(
    (await sql("SELECT role FROM public.aub_profiles"))[0].role,
    "owner",
  );
  await rejected(
    "SELECT public.aub_admin_snapshot()",
    [],
    /OWNER_MFA_REQUIRED/,
  );
  assert.equal((await sql("SELECT * FROM public.aub_wallets")).length, 0);
  await rejected(
    "SELECT public.aub_customer_snapshot()",
    [],
    /OWNER_MFA_REQUIRED/,
  );
});
await test("closed registration rejects new customers at the database trigger", async () => {
  await db.exec("RESET ROLE");
  await rejected(
    "INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,$2,$3)",
    [
      randomUUID(),
      "closed@example.com",
      JSON.stringify({ full_name: "Closed customer", terms_accepted: true }),
    ],
    /REGISTRATION_CLOSED/,
  );
});
await test("owner MFA can open registration; forged signup metadata cannot grant owner permissions", async () => {
  await principal(owner, "aal2");
  await db.query(
    "SELECT public.aub_save_settings(true,false,'Accounts are open')",
  );
  await db.exec("RESET ROLE");
  for (const [id, email, name, verified] of [
    [alice, "alice@example.com", "Alice Customer", true],
    [bob, "bob@example.com", "Bob Customer", true],
    [unverified, "unverified@example.com", "Unverified Customer", false],
  ]) {
    await db.query(
      "INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES($1,$2,CASE WHEN $3 THEN now() ELSE NULL END,$4)",
      [
        id,
        email,
        verified,
        JSON.stringify({
          full_name: name,
          terms_accepted: true,
          role: "owner",
          status: "approved",
          balance: 999999,
        }),
      ],
    );
  }
  await principal(alice);
  const rows = await sql("SELECT * FROM public.aub_profiles");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].role, "customer");
  assert.equal(rows[0].status, "pending");
  await rejected(
    "SELECT public.aub_admin_snapshot()",
    [],
    /OWNER_ACCESS_REQUIRED/,
  );
  await rejected(
    "UPDATE public.aub_profiles SET role='owner' WHERE id=$1",
    [alice],
    /permission denied/,
  );
  await rejected(
    "SELECT public.aub_issue_credits(100,$1,$2)",
    ["Fake issuance", randomUUID()],
    /OWNER_ACCESS_REQUIRED/,
  );
});
await test("pending users cannot transfer; unverified email cannot be approved", async () => {
  await principal(alice);
  await rejected(
    "SELECT public.aub_transfer($1,10,$2,$3)",
    ["AAUB-0000000000", "No approval", randomUUID()],
    /ACCOUNT_APPROVAL_REQUIRED/,
  );
  await principal(owner, "aal2");
  await rejected(
    "SELECT public.aub_decide_customer($1,$2,$3)",
    [unverified, "approved", "Reviewed owner request"],
    /CUSTOMER_EMAIL_NOT_VERIFIED/,
  );
  await db.query("SELECT public.aub_decide_customer($1,$2,$3)", [
    alice,
    "approved",
    "Verified email and account request reviewed",
  ]);
  await db.query("SELECT public.aub_decide_customer($1,$2,$3)", [
    bob,
    "approved",
    "Verified email and account request reviewed",
  ]);
});
let aliceWallet, bobWallet, treasury;
await test("treasury issuance and customer allocation create balanced entries", async () => {
  await principal(owner, "aal2");
  await db.query("SELECT public.aub_issue_credits(1000,$1,$2)", [
    "Initial internal credit inventory",
    randomUUID(),
  ]);
  await db.query("SELECT public.aub_allocate($1,300,$2,$3)", [
    alice,
    "Initial allocation to approved customer",
    randomUUID(),
  ]);
  const wallets = await sql("SELECT * FROM public.aub_wallets");
  aliceWallet = wallets.find((w) => w.owner_id === alice);
  bobWallet = wallets.find((w) => w.owner_id === bob);
  treasury = wallets.find((w) => w.kind === "treasury");
  assert.equal(Number(aliceWallet.balance), 300);
  assert.equal(Number(treasury.balance), 700);
  await db.exec("RESET ROLE");
  const sums = await sql(
    "SELECT transaction_id,sum(delta)::text AS total,count(*)::int AS count FROM public.aub_entries GROUP BY transaction_id",
  );
  for (const row of sums) {
    assert.equal(Number(row.total), 0);
    assert.equal(row.count, 2);
  }
});
await test("customer reads are isolated and direct balance writes are denied", async () => {
  await principal(alice);
  const wallets = await sql("SELECT * FROM public.aub_wallets");
  assert.equal(wallets.length, 1);
  assert.equal(wallets[0].owner_id, alice);
  assert.equal((await sql("SELECT * FROM public.aub_audit")).length, 0);
  await rejected(
    "UPDATE public.aub_wallets SET balance=99999 WHERE id=$1",
    [aliceWallet.id],
    /permission denied/,
  );
  await rejected(
    "SELECT aub_private.post($1,$2,100,$3,$4,$5)",
    [treasury.id, aliceWallet.id, "allocation", "Bypass", randomUUID()],
    /permission denied/,
  );
});
await test("an approved transfer posts once; retries do not double debit", async () => {
  await principal(alice);
  const key = randomUUID();
  const first = (
    await sql("SELECT public.aub_transfer($1,50,$2,$3) AS id", [
      bobWallet.account_number,
      "Approved customer transfer",
      key,
    ])
  )[0].id;
  const second = (
    await sql("SELECT public.aub_transfer($1,50,$2,$3) AS id", [
      bobWallet.account_number,
      "Approved customer transfer",
      key,
    ])
  )[0].id;
  assert.equal(first, second);
  assert.equal(
    Number((await sql("SELECT balance FROM public.aub_wallets"))[0].balance),
    250,
  );
  await principal(bob);
  assert.equal(
    Number((await sql("SELECT balance FROM public.aub_wallets"))[0].balance),
    50,
  );
});
await test("overdrafts and extra decimal places fail without altering balances", async () => {
  await principal(alice);
  await rejected(
    "SELECT public.aub_transfer($1,1000,$2,$3)",
    [bobWallet.account_number, "Attempted overdraft", randomUUID()],
    /INSUFFICIENT_CREDITS/,
  );
  await rejected(
    "SELECT public.aub_transfer($1,0.001,$2,$3)",
    [bobWallet.account_number, "Invalid precision", randomUUID()],
    /INVALID_TRANSFER/,
  );
  assert.equal(
    Number((await sql("SELECT balance FROM public.aub_wallets"))[0].balance),
    250,
  );
});
await test("credit request approval posts once and records an advance", async () => {
  await principal(alice);
  const request = (
    await sql("SELECT public.aub_submit_request($1,100,$2,$3) AS id", [
      "advance",
      "Internal credit advance request",
      randomUUID(),
    ])
  )[0].id;
  await principal(owner, "aal2");
  const first = (
    await sql("SELECT public.aub_decide_request($1,$2,$3) AS id", [
      request,
      "approved",
      "Internal credit request reviewed",
    ])
  )[0].id;
  const second = (
    await sql("SELECT public.aub_decide_request($1,$2,$3) AS id", [
      request,
      "approved",
      "Internal credit request reviewed",
    ])
  )[0].id;
  assert.equal(first, second);
  await principal(alice);
  const snap = (await sql("SELECT public.aub_customer_snapshot() AS value"))[0]
    .value;
  assert.equal(Number(snap.wallet.balance), 350);
  assert.equal(Number(snap.advances[0].outstanding), 100);
  const key = randomUUID(),
    advance = snap.advances[0].id;
  await db.query("SELECT public.aub_repay($1,25,$2)", [advance, key]);
  await db.query("SELECT public.aub_repay($1,25,$2)", [advance, key]);
  assert.equal(
    Number(
      (await sql("SELECT outstanding FROM public.aub_advances"))[0].outstanding,
    ),
    75,
  );
  assert.equal(
    Number((await sql("SELECT balance FROM public.aub_wallets"))[0].balance),
    325,
  );
});
await test("withdrawal returns credits to treasury rather than paying cash", async () => {
  await principal(alice);
  const request = (
    await sql("SELECT public.aub_submit_request($1,25,$2,$3) AS id", [
      "withdrawal",
      "Return unused internal credits",
      randomUUID(),
    ])
  )[0].id;
  await principal(owner, "aal2");
  await db.query("SELECT public.aub_decide_request($1,$2,$3)", [
    request,
    "approved",
    "Credit return reviewed",
  ]);
  await principal(alice);
  assert.equal(
    Number((await sql("SELECT balance FROM public.aub_wallets"))[0].balance),
    300,
  );
});
await test("suspension and maintenance are enforced on the server", async () => {
  await principal(owner, "aal2");
  await db.query("SELECT public.aub_decide_customer($1,$2,$3)", [
    alice,
    "suspended",
    "Temporary account review",
  ]);
  await principal(alice);
  await rejected(
    "SELECT public.aub_submit_request($1,10,$2,$3)",
    ["topup", "New request", randomUUID()],
    /ACCOUNT_APPROVAL_REQUIRED/,
  );
  await principal(owner, "aal2");
  await db.query("SELECT public.aub_decide_customer($1,$2,$3)", [
    alice,
    "approved",
    "Account access restored",
  ]);
  await db.query("SELECT public.aub_save_settings(true,true,'Maintenance')");
  await principal(alice);
  await rejected(
    "SELECT public.aub_transfer($1,1,$2,$3)",
    [bobWallet.account_number, "Maintenance test", randomUUID()],
    /MAINTENANCE_ACTIVE/,
  );
  await principal(owner, "aal2");
  await db.query("SELECT public.aub_save_settings(true,false,'')");
});
await test("support conversations are private and owner replies are recorded", async () => {
  await principal(alice);
  const ticket = (
    await sql("SELECT public.aub_create_ticket($1,$2) AS id", [
      "Account question",
      "Please help explain internal credits",
    ])
  )[0].id;
  await principal(bob);
  await rejected(
    "SELECT public.aub_ticket_messages($1)",
    [ticket],
    /TICKET_ACCESS_DENIED/,
  );
  await rejected(
    "SELECT public.aub_send_message($1,$2)",
    [ticket, "Another customer trying to reply"],
    /TICKET_ACCESS_DENIED/,
  );
  await principal(owner, "aal2");
  await db.query("SELECT public.aub_send_message($1,$2)", [
    ticket,
    "AAUB credits have no cash value. We can help with your account.",
  ]);
  await principal(alice);
  const messages = (
    await sql("SELECT public.aub_ticket_messages($1) AS value", [ticket])
  )[0].value;
  assert.equal(messages.length, 2);
  assert.equal(messages[1].author_role, "owner");
});
await test("posted entries, transactions and audit events reject edits", async () => {
  await db.exec("RESET ROLE");
  await rejected(
    "UPDATE public.aub_entries SET delta=1",
    [],
    /APPEND_ONLY_RECORD/,
  );
  await rejected(
    "UPDATE public.aub_transactions SET note='Altered'",
    [],
    /APPEND_ONLY_RECORD/,
  );
  await rejected("DELETE FROM public.aub_audit", [], /APPEND_ONLY_RECORD/);
  const sum = (
    await sql("SELECT sum(balance)::text AS sum FROM public.aub_wallets")
  )[0].sum;
  assert.equal(Number(sum), 0);
  const inconsistent = await sql(
    "SELECT w.id FROM public.aub_wallets w LEFT JOIN public.aub_entries e ON e.wallet_id=w.id GROUP BY w.id HAVING w.balance<>coalesce(sum(e.delta),0)",
  );
  assert.equal(inconsistent.length, 0);
});
await test("the support assistant distinguishes credits, cash and human escalation", () => {
  assert.match(helpReply("withdraw my credits"), /not a cash-out/);
  assert.match(helpReply("approval"), /cannot be granted/);
  assert.match(helpReply("1234567812345678"), /do not share/);
  // Money replies must never imply a real deposit or a convertible balance.
  for (const question of [
    "withdraw money",
    "how much money do I have",
    "what is my dollar balance",
    "can I convert my cedis to dollars",
  ]) {
    const reply = helpReply(question);
    assert.match(reply, /evaluation funds|not bank deposits|no automatic conversion/);
    assert.doesNotMatch(reply, /guaranteed|interest-bearing|insured deposit/i);
  }
  // GHS and USD are described as separate, never combined.
  const currency = helpReply("what about my dollar account");
  assert.match(currency, /separate Ghana cedi/);
  assert.match(currency, /never mixed/);
  // New AAUB services are covered by the assistant.
  const cardHelp = helpReply("how do virtual cards work");
  assert.match(cardHelp, /freez/i);
  assert.match(cardHelp, /biometric|authenticator/i);
  assert.match(cardHelp, /GHS|USD/i);
  const bioHelp = helpReply("can I use my fingerprint");
  assert.match(bioHelp, /WebAuthn|passkey/i);
  assert.match(bioHelp, /fingerprint|face|screen lock/i);
});
await db.close();
console.log(`\n${passed} PostgreSQL and support checks passed.\n`);
