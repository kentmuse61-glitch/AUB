import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { money } from "../src/portal/lib/currency.js";
import {
  applyTrainingAction,
  emptyTrainingBook,
  available,
  assertTrainingBook,
} from "../src/portal/training/ledger.js";

const db = new PGlite();
await db.exec(
  `CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY,email text UNIQUE NOT NULL,email_confirmed_at timestamptz,raw_user_meta_data jsonb DEFAULT '{}'::jsonb);CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`,
);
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
  bob = randomUUID();
const sql = async (text, args = []) => (await db.query(text, args)).rows;
async function session(id, aal = "aal1", role = "authenticated") {
  await db.exec(`RESET ROLE;SET ROLE ${role}`);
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
console.log("\nGHS/USD currency isolation and legacy preservation checks\n");
await db.query(
  "INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES($1,'tlbutly@gmail.com',now(),$2)",
  [owner, JSON.stringify({ full_name: "Owner" })],
);
await session(owner, "aal2");
await db.query("SELECT public.aub_save_settings(true,false,'')");
await db.exec("RESET ROLE");
for (const [id, email, label] of [
  [alice, "currency.alice@example.com", "Alice"],
  [bob, "currency.bob@example.com", "Bob"],
])
  await db.query(
    "INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES($1,$2,now(),$3)",
    [id, email, JSON.stringify({ full_name: label, terms_accepted: true })],
  );
await session(owner, "aal2");
for (const id of [alice, bob])
  await db.query("SELECT public.aub_decide_customer($1,$2,$3)", [
    id,
    "approved",
    "Verified test account reviewed",
  ]);
await db.query("SELECT public.aub_issue_credits(100,$1,$2)", [
  "Original unit record",
  randomUUID(),
]);
await db.query("SELECT public.aub_allocate($1,100,$2,$3)", [
  alice,
  "Original unit allocation",
  randomUUID(),
]);
await db.exec("RESET ROLE");
const old = await sql(
  "SELECT id,balance::text AS balance FROM public.aub_wallets ORDER BY id",
);
await db.exec(
  fs.readFileSync(
    new URL("../supabase/migrations/202610140002_ghs_usd.sql", import.meta.url),
    "utf8",
  ),
);
await test("upgrade is additive: original unit balances stay unchanged and currency accounts start zero", async () => {
  assert.deepEqual(
    await sql(
      "SELECT id,balance::text AS balance FROM public.aub_wallets ORDER BY id",
    ),
    old,
  );
  const rows = await sql("SELECT * FROM public.aub_money_accounts");
  assert.equal(rows.length, 8);
  assert.ok(rows.every((r) => Number(r.balance) === 0));
  assert.ok(rows.every((r) => ["GHS", "USD"].includes(r.currency)));
});
await test("public health identifies GHS/USD evaluation currencies but cannot expose account data", async () => {
  await session(null, "aal1", "anon");
  const data = (await sql("SELECT public.aub_health() AS value"))[0].value;
  assert.equal(data.schema_version, 2);
  assert.deepEqual(data.currencies, ["GHS", "USD"]);
  assert.equal(data.cash_value, false);
  await assert.rejects(
    () => db.query("SELECT * FROM public.aub_money_accounts"),
    /permission denied/,
  );
  await assert.rejects(
    () => db.query("SELECT public.aub_currency_admin_snapshot()"),
    /permission denied/,
  );
});
await test("new owner operations require MFA and customers cannot fund treasury", async () => {
  await session(owner);
  await assert.rejects(
    () => db.query("SELECT public.aub_currency_admin_snapshot()"),
    /OWNER_MFA_REQUIRED/,
  );
  await session(alice);
  await assert.rejects(
    () =>
      db.query("SELECT public.aub_money_fund_treasury($1,10,$2,$3)", [
        "GHS",
        "No permission",
        randomUUID(),
      ]),
    /OWNER_ACCESS_REQUIRED/,
  );
});
const mintKey = randomUUID();
await test("GHS and USD treasuries are funded independently without automatic conversion", async () => {
  await session(owner, "aal2");
  await db.query("SELECT public.aub_money_fund_treasury($1,1000,$2,$3)", [
    "GHS",
    "GHS test treasury",
    mintKey,
  ]);
  await db.query("SELECT public.aub_money_fund_treasury($1,200,$2,$3)", [
    "USD",
    "USD test treasury",
    randomUUID(),
  ]);
  await db.query("SELECT public.aub_money_allocate($1,$2,300,$3,$4)", [
    alice,
    "GHS",
    "GHS test allocation",
    randomUUID(),
  ]);
  await db.query("SELECT public.aub_money_allocate($1,$2,50,$3,$4)", [
    alice,
    "USD",
    "USD test allocation",
    randomUUID(),
  ]);
  const accounts = await sql(
    "SELECT currency,balance FROM public.aub_money_accounts WHERE owner_id=$1 AND kind='customer'",
    [alice],
  );
  assert.equal(Number(accounts.find((a) => a.currency === "GHS").balance), 300);
  assert.equal(Number(accounts.find((a) => a.currency === "USD").balance), 50);
  await assert.rejects(
    () =>
      db.query("SELECT public.aub_money_fund_treasury($1,1000,$2,$3)", [
        "USD",
        "Changed currency",
        mintKey,
      ]),
    /IDEMPOTENCY_CONFLICT/,
  );
});
let bobAccounts;
await test("customer isolation and direct write protection apply to both currencies", async () => {
  await session(owner, "aal2");
  bobAccounts = await sql(
    "SELECT * FROM public.aub_money_accounts WHERE owner_id=$1 AND kind='customer'",
    [bob],
  );
  await session(alice);
  const rows = await sql("SELECT * FROM public.aub_money_accounts");
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.owner_id === alice));
  await assert.rejects(
    () => db.query("UPDATE public.aub_money_accounts SET balance=500"),
    /permission denied/,
  );
});
await test("same-currency transfers post once; cross-currency transfers are rejected by the server", async () => {
  await session(alice);
  const g = bobAccounts.find((a) => a.currency === "GHS"),
    u = bobAccounts.find((a) => a.currency === "USD"),
    key = randomUUID();
  const a = (
    await sql("SELECT public.aub_money_transfer($1,$2,20,$3,$4) AS id", [
      g.account_number,
      "GHS",
      "GHS transfer",
      key,
    ])
  )[0].id;
  const b = (
    await sql("SELECT public.aub_money_transfer($1,$2,20,$3,$4) AS id", [
      g.account_number,
      "GHS",
      "GHS transfer",
      key,
    ])
  )[0].id;
  assert.equal(a, b);
  await db.query("SELECT public.aub_money_transfer($1,$2,5,$3,$4)", [
    u.account_number,
    "USD",
    "USD transfer",
    randomUUID(),
  ]);
  await assert.rejects(
    () =>
      db.query("SELECT public.aub_money_transfer($1,$2,1,$3,$4)", [
        u.account_number,
        "GHS",
        "No FX",
        randomUUID(),
      ]),
    /CURRENCY_MISMATCH_NO_FX/,
  );
  await assert.rejects(
    () =>
      db.query("SELECT public.aub_money_transfer($1,$2,1,$3,$4)", [
        u.account_number,
        "EUR",
        "Unsupported",
        randomUUID(),
      ]),
    /INVALID_CURRENCY/,
  );
});
let ghsRequest;
await test("withdrawal holds are currency-specific and block spending reserved funds", async () => {
  await session(alice);
  ghsRequest = (
    await sql("SELECT public.aub_money_request($1,$2,150,$3,$4) AS id", [
      "withdrawal",
      "GHS",
      "GHS request",
      randomUUID(),
    ])
  )[0].id;
  const rows = await sql(
    "SELECT currency,balance,held FROM public.aub_money_accounts",
  );
  assert.equal(Number(rows.find((a) => a.currency === "GHS").held), 150);
  assert.equal(Number(rows.find((a) => a.currency === "USD").held), 0);
  await assert.rejects(
    () =>
      db.query("SELECT public.aub_money_transfer($1,$2,140,$3,$4)", [
        bobAccounts.find((a) => a.currency === "GHS").account_number,
        "GHS",
        "Held funds",
        randomUUID(),
      ]),
    /INSUFFICIENT_AVAILABLE_FUNDS/,
  );
});
await test("approval is not settlement and decline releases the correct hold", async () => {
  await session(owner, "aal2");
  await db.query("SELECT public.aub_money_decide_request($1,$2,$3)", [
    ghsRequest,
    "approved",
    "GHS review complete",
  ]);
  let r = (
    await sql("SELECT * FROM public.aub_money_requests WHERE id=$1", [
      ghsRequest,
    ])
  )[0];
  assert.equal(r.transaction_id, null);
  assert.equal(r.status, "approved");
  await db.query("SELECT public.aub_money_decide_request($1,$2,$3)", [
    ghsRequest,
    "declined",
    "Hold released after review",
  ]);
  await session(alice);
  assert.equal(
    Number(
      (
        await sql(
          "SELECT held FROM public.aub_money_accounts WHERE currency='GHS'",
        )
      )[0].held,
    ),
    0,
  );
});
await test("USD test settlement requires confirmation and does not alter the GHS balance", async () => {
  await session(alice);
  const id = (
    await sql("SELECT public.aub_money_request($1,$2,10,$3,$4) AS id", [
      "withdrawal",
      "USD",
      "USD evaluation return",
      randomUUID(),
    ])
  )[0].id;
  await session(owner, "aal2");
  await db.query("SELECT public.aub_money_decide_request($1,$2,$3)", [
    id,
    "approved",
    "USD review complete",
  ]);
  await assert.rejects(
    () =>
      db.query("SELECT public.aub_money_settle($1,$2,$3,false)", [
        id,
        "Evaluation cash counter",
        "EVAL-USD-001",
      ]),
    /TEST_SETTLEMENT_CONFIRMATION_REQUIRED/,
  );
  const tx = (
    await sql("SELECT public.aub_money_settle($1,$2,$3,true) AS id", [
      id,
      "Evaluation cash counter",
      "EVAL-USD-001",
    ])
  )[0].id;
  assert.equal(
    (
      await sql("SELECT public.aub_money_settle($1,$2,$3,true) AS id", [
        id,
        "Evaluation cash counter",
        "EVAL-USD-001",
      ])
    )[0].id,
    tx,
  );
  await session(alice);
  const rows = await sql(
    "SELECT currency,balance,held FROM public.aub_money_accounts",
  );
  assert.equal(Number(rows.find((a) => a.currency === "USD").balance), 35);
  assert.equal(Number(rows.find((a) => a.currency === "GHS").balance), 280);
});
await test("advances and repayments remain in their original currency and retry once", async () => {
  await session(alice);
  const request = (
    await sql("SELECT public.aub_money_request($1,$2,40,$3,$4) AS id", [
      "advance",
      "USD",
      "USD advance",
      randomUUID(),
    ])
  )[0].id;
  await session(owner, "aal2");
  await db.query("SELECT public.aub_money_decide_request($1,$2,$3)", [
    request,
    "approved",
    "USD advance reviewed",
  ]);
  await session(alice);
  const advance = (await sql("SELECT * FROM public.aub_money_advances"))[0],
    key = randomUUID();
  await db.query("SELECT public.aub_money_repay($1,15,$2)", [advance.id, key]);
  await db.query("SELECT public.aub_money_repay($1,15,$2)", [advance.id, key]);
  assert.equal(
    Number(
      (await sql("SELECT outstanding FROM public.aub_money_advances"))[0]
        .outstanding,
    ),
    25,
  );
});
await test("all new postings balance by currency and ledger records remain append-only", async () => {
  await db.exec("RESET ROLE");
  const totals = await sql(
    "SELECT currency,sum(balance)::text AS total FROM public.aub_money_accounts GROUP BY currency",
  );
  assert.ok(totals.every((r) => Number(r.total) === 0));
  const bad = await sql(
    "SELECT t.id FROM public.aub_money_transactions t JOIN public.aub_money_entries e ON e.transaction_id=t.id JOIN public.aub_money_accounts a ON a.id=e.account_id GROUP BY t.id HAVING sum(e.delta)<>0 OR count(*)<>2 OR bool_or(a.currency<>t.currency)",
  );
  assert.equal(bad.length, 0);
  await assert.rejects(
    () => db.query("UPDATE public.aub_money_entries SET delta=1"),
    /APPEND_ONLY_RECORD/,
  );
  assert.deepEqual(
    await sql(
      "SELECT id,balance::text AS balance FROM public.aub_wallets ORDER BY id",
    ),
    old,
  );
});
await test("owner test funding has no configured ceiling and snapshots preserve large exact decimals", async () => {
  await session(owner, "aal2");
  const amount = "9007199254740993123456789.01";
  await db.query("SELECT public.aub_money_fund_treasury($1,$2,$3,$4)", [
    "USD",
    amount,
    "Large exact owner evaluation funding",
    randomUUID(),
  ]);
  const data = (
    await sql("SELECT public.aub_currency_admin_snapshot() AS value")
  )[0].value;
  const usd = data.wallets.find(
    (w) => w.kind === "treasury" && w.currency === "USD",
  );
  const stored = (
    await sql(
      "SELECT balance::text AS value FROM public.aub_money_accounts WHERE kind='treasury' AND currency='USD'",
    )
  )[0].value;
  assert.equal(typeof usd.balance, "string");
  assert.equal(usd.balance, stored);
  assert.equal(
    money(amount, "USD"),
    "USD $9,007,199,254,740,993,123,456,789.01",
  );
  await assert.rejects(
    () =>
      db.query("SELECT public.aub_money_fund_treasury($1,$2,$3,$4)", [
        "USD",
        "Infinity",
        "Invalid infinite amount",
        randomUUID(),
      ]),
    /INVALID_TRANSFER/,
  );
  await assert.rejects(
    () =>
      db.query("SELECT public.aub_money_fund_treasury($1,$2,$3,$4)", [
        "USD",
        "NaN",
        "Invalid non-number",
        randomUUID(),
      ]),
    /INVALID_TRANSFER/,
  );
});
await test("formatting shows the requested symbols without guessing an unassigned unit", () => {
  assert.equal(money("125.5", "GHS"), "GHS ₵125.50");
  assert.equal(money("125.5", "USD"), "USD $125.50");
  assert.equal(money(500), "Currency not assigned");
  assert.throws(() => money(5, "EUR"));
});
await test("practice GHS and USD books isolate balances and withdrawal holds", () => {
  const staff = { role: "staff" },
    id = randomUUID();
  let g = emptyTrainingBook("GHS"),
    u = emptyTrainingBook("USD");
  for (const currency of ["GHS", "USD"]) {
    let b = currency === "GHS" ? g : u;
    b = applyTrainingAction(
      b,
      {
        type: "customer.create",
        payload: { id, label: "Customer A", currency },
      },
      staff,
    );
    b = applyTrainingAction(
      b,
      {
        type: "customer.decide",
        payload: {
          customerId: id,
          status: "approved",
          reason: "Practice approved",
          currency,
        },
      },
      staff,
    );
    if (currency === "GHS") g = b;
    else u = b;
  }
  g = applyTrainingAction(
    g,
    {
      type: "deposit.record",
      payload: {
        customerId: id,
        amount: "100",
        receipt: "EVAL-GHS-001",
        practiceReceipt: true,
        currency: "GHS",
      },
    },
    staff,
  );
  g = applyTrainingAction(
    g,
    {
      type: "deposit.approve",
      payload: { id: g.deposits[0].id, currency: "GHS" },
    },
    staff,
  );
  u = applyTrainingAction(
    u,
    {
      type: "deposit.record",
      payload: {
        customerId: id,
        amount: "25",
        receipt: "EVAL-USD-001",
        practiceReceipt: true,
        currency: "USD",
      },
    },
    staff,
  );
  u = applyTrainingAction(
    u,
    {
      type: "deposit.approve",
      payload: { id: u.deposits[0].id, currency: "USD" },
    },
    staff,
  );
  u = applyTrainingAction(
    u,
    {
      type: "withdrawal.request",
      payload: { customerId: id, amount: "10", currency: "USD" },
    },
    { role: "customer", customerId: id },
  );
  assert.equal(g.customers[0].balanceCents, 10000);
  assert.equal(g.customers[0].heldCents, 0);
  assert.equal(available(u.customers[0]), 1500);
  assert.equal(assertTrainingBook(g), true);
  assert.equal(assertTrainingBook(u), true);
  assert.throws(
    () =>
      applyTrainingAction(
        g,
        {
          type: "deposit.approve",
          payload: { id: g.deposits[0].id, currency: "USD" },
        },
        staff,
      ),
    /Currency mismatch/,
  );
});
await test("the authenticated project registration script opens signup without weakening owner MFA or data permissions", async () => {
  await db.exec("RESET ROLE");
  await db.exec(
    fs.readFileSync(
      new URL("../OPEN_CUSTOMER_REGISTRATION.sql", import.meta.url),
      "utf8",
    ),
  );
  await session(null, "aal1", "anon");
  assert.equal(
    (await sql("SELECT public.aub_health() AS value"))[0].value
      .registration_open,
    true,
  );
  await assert.rejects(
    () => db.query("SELECT * FROM public.aub_profiles"),
    /permission denied/,
  );
  await session(owner);
  await assert.rejects(
    () => db.query("SELECT public.aub_currency_admin_snapshot()"),
    /OWNER_MFA_REQUIRED/,
  );
});
await db.close();
console.log(`\n${passed} GHS/USD checks passed.\n`);
