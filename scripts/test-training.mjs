import assert from "node:assert/strict";
import {
  emptyTrainingBook,
  applyTrainingAction,
  available,
  assertTrainingBook,
  parseTestAmount,
} from "../src/portal/training/ledger.js";
import {
  groundReply,
  safeChatHref,
  sensitiveInput,
} from "../src/portal/robot/knowledge.js";
import { parseAubVerificationLink } from "../src/portal/lib/verification.js";

let book = emptyTrainingBook(),
  passed = 0;
const staff = { role: "staff" };
const run = (type, payload, actor = staff) => {
  book = applyTrainingAction(book, { type, payload }, actor);
  return book;
};
async function test(name, fn) {
  await fn();
  passed++;
  console.log("  ✓ " + name);
}
console.log("\nStaff evaluation and robot safety checks\n");
await test("test amounts use exact integer cents and reject invalid precision", () => {
  assert.equal(parseTestAmount("0.29"), 29);
  assert.equal(parseTestAmount("1000.01"), 100001);
  for (const value of ["-1", "0", "1e2", "1.001", "Infinity"])
    assert.throws(() => parseTestAmount(value));
});
await test("fictional accounts start pending and reject email/phone identifiers", () => {
  assert.throws(
    () => run("customer.create", { label: "real@example.com" }),
    /fictional/,
  );
  assert.throws(
    () => run("customer.create", { label: "+233539096310" }),
    /fictional/,
  );
  run("customer.create", { label: "Customer A" });
  assert.equal(book.customers[0].status, "pending");
  assert.equal(book.customers[0].balanceCents, 0);
});
const customer = () => book.customers[0];
const client = () => ({ role: "customer", customerId: customer().id });
await test("customers cannot approve their own practice account", () => {
  assert.throws(
    () =>
      run(
        "customer.decide",
        {
          customerId: customer().id,
          status: "approved",
          reason: "Attempt self approval",
        },
        client(),
      ),
    /staff evaluation/,
  );
  assert.throws(
    () =>
      run("deposit.record", {
        customerId: customer().id,
        amount: "100",
        receipt: "EVAL-RCPT-001",
        practiceReceipt: true,
      }),
    /approved first/,
  );
  run("customer.decide", {
    customerId: customer().id,
    status: "approved",
    reason: "Practice account reviewed",
  });
});
await test("a receipt stays pending and cannot be recorded twice", () => {
  run("deposit.record", {
    customerId: customer().id,
    amount: "1000.29",
    receipt: "EVAL-RCPT-001",
    practiceReceipt: true,
  });
  assert.equal(customer().balanceCents, 0);
  assert.equal(book.tillCents, 0);
  assert.throws(
    () =>
      run("deposit.record", {
        customerId: customer().id,
        amount: "1000.29",
        receipt: "EVAL-RCPT-001",
        practiceReceipt: true,
      }),
    /already recorded/,
  );
});
await test("receipt approval credits the till and customer once with balanced entries", () => {
  const id = book.deposits[0].id;
  run("deposit.approve", { id });
  run("deposit.approve", { id });
  assert.equal(customer().balanceCents, 100029);
  assert.equal(book.tillCents, 100029);
  assert.equal(book.entries.length, 2);
  assert.equal(
    book.entries.reduce((sum, e) => sum + e.deltaCents, 0),
    0,
  );
});
await test("withdrawal request reserves funds and prevents double-spending", () => {
  run(
    "withdrawal.request",
    { customerId: customer().id, amount: "800" },
    client(),
  );
  assert.equal(customer().balanceCents, 100029);
  assert.equal(customer().heldCents, 80000);
  assert.equal(available(customer()), 20029);
  assert.throws(
    () =>
      run(
        "withdrawal.request",
        { customerId: customer().id, amount: "201" },
        client(),
      ),
    /available test funds/,
  );
});
await test("approval is not payment and retains the hold", () => {
  const id = book.withdrawals[0].id;
  assert.throws(
    () =>
      run("withdrawal.settle", {
        id,
        method: "Practice cash counter",
        reference: "EVAL-PAY-001",
        practiceSettlement: true,
      }),
    /Approval is required/,
  );
  run("withdrawal.approve", { id, reason: "Practice withdrawal reviewed" });
  assert.equal(book.withdrawals[0].status, "approved");
  assert.equal(customer().heldCents, 80000);
  assert.equal(book.tillCents, 100029);
  assert.equal(book.entries.length, 2);
});
await test("rejection releases the hold without changing total funds", () => {
  run("withdrawal.reject", {
    id: book.withdrawals[0].id,
    reason: "Practice review declined",
  });
  assert.equal(customer().heldCents, 0);
  assert.equal(available(customer()), 100029);
  assert.equal(book.tillCents, 100029);
});
await test("a simulated payout requires a method, reference and explicit confirmation", () => {
  run(
    "withdrawal.request",
    { customerId: customer().id, amount: "400.29" },
    client(),
  );
  const id = book.withdrawals[0].id;
  run("withdrawal.approve", { id, reason: "Practice request approved" });
  assert.throws(
    () =>
      run("withdrawal.settle", {
        id,
        method: "Practice cash counter",
        reference: "EVAL-PAY-001",
      }),
    /simulated settlement/,
  );
  assert.throws(
    () =>
      run("withdrawal.settle", {
        id,
        method: "Not configured",
        reference: "EVAL-PAY-001",
        practiceSettlement: true,
      }),
    /practice payout method/,
  );
  run("withdrawal.settle", {
    id,
    method: "Practice cash counter",
    reference: "EVAL-PAY-001",
    practiceSettlement: true,
  });
  run("withdrawal.settle", {
    id,
    method: "Practice cash counter",
    reference: "EVAL-PAY-001",
    practiceSettlement: true,
  });
  assert.equal(customer().balanceCents, 60000);
  assert.equal(book.tillCents, 60000);
  assert.equal(customer().heldCents, 0);
  assert.equal(book.entries.length, 4);
});
await test("suspended customers cannot create withdrawal requests", () => {
  run("customer.decide", {
    customerId: customer().id,
    status: "suspended",
    reason: "Practice risk review",
  });
  assert.throws(
    () =>
      run(
        "withdrawal.request",
        { customerId: customer().id, amount: "1" },
        client(),
      ),
    /approved first/,
  );
  assert.equal(assertTrainingBook(book), true);
});
await test("evaluation data and recorded actions remain in their own namespace", () => {
  assert.ok(book.customers[0].number.startsWith("EVAL-"));
  assert.ok(book.entries.every((e) => e.transaction.startsWith("EVAL-")));
  assert.ok(book.audit.every((e) => e.id.startsWith("EVAL-")));
  assert.equal(book.customers[0].email, undefined);
});
await test("the robot refuses balance changes and protects sensitive input", () => {
  assert.match(groundReply("approve my account now").text, /cannot approve/);
  assert.match(
    groundReply("Why can I not log in as CEO?").text,
    /AAUB application account/,
  );
  assert.equal(sensitiveInput("password=my-secret"), true);
  assert.match(groundReply("password=my-secret").text, /will not send/);
  assert.match(
    groundReply("How do I record a cash deposit?").text,
    /test cash receipt/,
  );
  assert.match(
    groundReply("Explain withdrawal approval").text,
    /Approval is not the same as payment/,
  );
});
await test("connected robot guidance does not claim the database is missing or an owner is verified", () => {
  const reply = groundReply("Why can I not log in as CEO?", null, {
    connected: true,
    registration_open: false,
  });
  assert.match(reply.text, /database is connected/);
  assert.doesNotMatch(reply.text, /database has not been connected/);
  assert.match(reply.text, /actual confirmation email/);
  assert.match(reply.text, /does not create or verify an owner account/);
});
await test("model-rendered links cannot introduce arbitrary phishing or tracking URLs", () => {
  assert.equal(safeChatHref("javascript:alert(1)"), null);
  assert.equal(safeChatHref("https://evil.example/login"), null);
  assert.equal(safeChatHref("//evil.example"), null);
  assert.equal(safeChatHref("/training"), "/training");
  assert.ok(safeChatHref("https://wa.me/233539096310"));
  assert.equal(safeChatHref("https://wa.me/11111111111"), null);
});
await test("email proof is accepted only for this project and never fetched as an arbitrary URL", () => {
  const project = "https://example-project.supabase.co";
  const token = "unit-test-token-hash-not-a-real-credential";
  assert.deepEqual(
    parseAubVerificationLink(
      project + "/auth/v1/verify?token=" + token + "&type=signup",
      project,
    ),
    { token_hash: token, type: "signup" },
  );
  assert.throws(() =>
    parseAubVerificationLink(
      "https://attacker.example/auth/v1/verify?token=" + token + "&type=signup",
      project,
    ),
  );
  assert.throws(() =>
    parseAubVerificationLink(
      "http://example-project.supabase.co/auth/v1/verify?token=" +
        token +
        "&type=signup",
      project,
    ),
  );
  assert.throws(() =>
    parseAubVerificationLink(
      project + "/auth/v1/verify?token=short&type=signup",
      project,
    ),
  );
  assert.throws(() =>
    parseAubVerificationLink(
      project + "/auth/v1/verify?token=" + token + "&type=unsupported",
      project,
    ),
  );
});
console.log(`\n${passed} evaluation/robot checks passed.\n`);
