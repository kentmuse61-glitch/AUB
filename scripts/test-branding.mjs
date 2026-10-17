import assert from "node:assert/strict";
import fs from "node:fs";
import {
  parseBrandedVerificationLink,
  parseAubVerificationLink,
  readAuthReturnType,
} from "../src/portal/lib/verification.js";
const app = "https://aub-bank.onrender.com",
  project = "https://example-project.supabase.co",
  token = "unit-test-hash-not-a-real-verification-credential";
let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("  ✓ " + name);
}
console.log("\nAUB branded authentication checks\n");
test("branded verification accepts a same-origin token-hash fragment", () => {
  assert.deepEqual(
    parseBrandedVerificationLink(
      `${app}/verify#token_hash=${token}&type=email`,
      app,
    ),
    { token_hash: token, type: "email" },
  );
});
test("foreign origins, embedded credentials, unsafe protocols and unrelated paths are rejected", () => {
  for (const link of [
    `https://evil.example/verify#token_hash=${token}&type=email`,
    `https://user:pass@aub-bank.onrender.com/verify#token_hash=${token}&type=email`,
    `http://aub-bank.onrender.com/verify#token_hash=${token}&type=email`,
    `${app}/support#token_hash=${token}&type=email`,
    "javascript:alert(1)",
  ])
    assert.throws(() => parseBrandedVerificationLink(link, app));
});
test("duplicate, missing and conflicting verification parameters are rejected", () => {
  for (const suffix of [
    `#token_hash=${token}&type=email&type=invite`,
    `#token_hash=${token}&token_hash=${token}&type=email`,
    `?token_hash=${token}&type=email#token_hash=${token}&type=email`,
    "#type=email",
    "#token_hash=123456&type=email",
    `#token_hash=${token}&type=admin`,
  ])
    assert.throws(() =>
      parseBrandedVerificationLink(app + "/verify" + suffix, app),
    );
});
test("legacy project links and new AAUB links share only validated proof fields", () => {
  assert.deepEqual(
    parseAubVerificationLink(
      project + `/auth/v1/verify?token=${token}&type=signup`,
      project,
    ),
    { token_hash: token, type: "signup" },
  );
  assert.deepEqual(
    parseAubVerificationLink(
      app + `/verify#token_hash=${token}&type=recovery`,
      project,
      app,
    ),
    { token_hash: token, type: "recovery" },
  );
  assert.throws(() =>
    parseAubVerificationLink(
      "https://evil.example/auth/v1/verify?token=" + token + "&type=signup",
      project,
      app,
    ),
  );
});
test("return-flow metadata is not proof of account verification", () => {
  assert.equal(
    readAuthReturnType("#type=signup&access_token=private-placeholder"),
    "signup",
  );
  assert.equal(readAuthReturnType("#type=owner"), null);
  assert.equal(readAuthReturnType("#type=email%3Cscript%3E"), null);
});
test("AAUB email templates use the branded HTTPS page and real provider token-hash placeholder", () => {
  const entries = JSON.parse(
    fs.readFileSync(
      new URL("../supabase/email-templates/subjects.json", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(entries.length, 4);
  for (const entry of entries) {
    const content = fs.readFileSync(
      new URL("../supabase/email-templates/" + entry.file, import.meta.url),
      "utf8",
    );
    assert.ok(
      content.includes(
        "https://aub-bank.onrender.com/verify#token_hash={{ .TokenHash }}&amp;type=" +
          entry.verification_type,
      ),
    );
    assert.equal(/<script\b|<iframe\b|<img\b/i.test(content), false);
    const link = `${app}/verify#token_hash=${token}&type=${entry.verification_type}`;
    assert.equal(
      parseBrandedVerificationLink(link, app).type,
      entry.verification_type,
    );
    assert.equal(/sb_secret_|github_pat_11|rnd_DFP0/.test(content), false);
  }
});
test("retired auth headlines and repetitive technical footer are absent", () => {
  const auth = fs.readFileSync(
    new URL("../src/portal/pages/Auth.jsx", import.meta.url),
    "utf8",
  );
  assert.equal(
    /Your records\.|A responsible|way to connect\.|Verified email\. Owner-reviewed|Owner operations require an additional|Sessions end after five minutes/.test(
      auth,
    ),
    false,
  );
});
console.log(`\n${passed} branded-auth tests passed.\n`);
