import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { homedir } from "node:os";
import { loadEnv } from "vite";

const args = process.argv.slice(2);
const BASE = (
  args.find((a) => !a.startsWith("--")) || "http://localhost:4173"
).replace(/\/$/, "");
const env = {
  ...loadEnv("production", process.cwd(), "VITE_"),
  ...process.env,
};
const url = env.VITE_SUPABASE_URL,
  key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
assert.ok(
  url && key,
  "Set the public project settings for these read-only activation checks.",
);
const request = async (endpoint, method = "GET", body) => {
  const response = await fetch(url + endpoint, {
    method,
    headers: { apikey: key, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
};
let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log("  ✓ " + name);
}
console.log("\nAUB connected-project activation checks → " + BASE + "\n");
await check(
  "installed currency schema responds and registration is open",
  async () => {
    const { status, data } = await request(
      "/rest/v1/rpc/aub_health",
      "POST",
      {},
    );
    assert.equal(status, 200);
    assert.ok(data.schema_version >= 2);
    assert.equal(data.registration_open, true);
    assert.equal(data.cash_value, false);
  },
);
await check(
  "anonymous visitors cannot read customer profiles or call owner operations",
  async () => {
    for (const [endpoint, method, body] of [
      ["/rest/v1/aub_profiles?select=id&limit=1", "GET", undefined],
      ["/rest/v1/rpc/aub_admin_snapshot", "POST", {}],
    ]) {
      const result = await request(endpoint, method, body);
      assert.ok([401, 403].includes(result.status));
      assert.equal(result.data.code, "42501");
    }
  },
);
await check("email confirmation is still required", async () => {
  const result = await request("/auth/v1/settings");
  assert.equal(result.status, 200);
  assert.equal(result.data.mailer_autoconfirm, false);
});
const root = path.join(homedir(), ".cache/ms-playwright"),
  dir = fs
    .readdirSync(root)
    .find((d) => d.startsWith("chromium_headless_shell"));
const browser = await chromium.launch({
  executablePath: path.join(root, dir, "chrome-linux/headless_shell"),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
try {
  await check(
    "the actual connected sign-in form is available without prefilled credentials",
    async () => {
      await page.goto(BASE + "/login", { waitUntil: "networkidle" });
      await page.getByLabel("Email address", { exact: true }).waitFor();
      await page.getByLabel("AUB password", { exact: true }).waitFor();
      assert.equal(
        await page.getByLabel("AUB password", { exact: true }).inputValue(),
        "",
      );
      assert.equal(
        await page
          .getByRole("heading", {
            name: "Account access is being connected",
            exact: true,
          })
          .count(),
        0,
      );
    },
  );
  await check(
    "owner activation retains operator guidance without crowding customer login",
    async () => {
      await page.goto(BASE + "/owner-setup", { waitUntil: "networkidle" });
      await page
        .getByText("Operator email configuration", { exact: true })
        .click();
      await page
        .getByText("Email return URLs and dashboard invitations", {
          exact: true,
        })
        .click();
      const ref = new URL(url).hostname.split(".")[0];
      assert.ok(
        await page
          .locator(
            `a[href="https://supabase.com/dashboard/project/${ref}/auth/users"]`,
          )
          .count(),
      );
      assert.ok(
        (await page.locator("#setup").innerText()).includes(BASE + "/verify"),
      );
    },
  );
  await check(
    "customer registration is open with clear terms and verification",
    async () => {
      await page.goto(BASE + "/signup", { waitUntil: "networkidle" });
      await page.getByLabel("Full name", { exact: true }).waitFor();
      assert.equal(
        await page
          .getByRole("button", { name: "Create account", exact: true })
          .isDisabled(),
        true,
      );
    },
  );
  await check(
    "invitation and recovery pages do not collect a password without a verified session",
    async () => {
      for (const route of ["/auth/callback", "/reset-password"]) {
        await page.goto(BASE + route, { waitUntil: "networkidle" });
        await page
          .getByRole("heading", {
            name: "Open your AUB email link first",
            exact: true,
          })
          .waitFor();
        assert.equal(
          await page.locator('main input[type="password"]').count(),
          0,
        );
      }
    },
  );
  await check(
    "private owner route still requires an actual signed-in account",
    async () => {
      await page.goto(BASE + "/admin", { waitUntil: "networkidle" });
      await page.waitForURL(BASE + "/login");
      await page.getByLabel("Email address", { exact: true }).waitFor();
    },
  );
} finally {
  await browser.close();
}
console.log(
  `\n${passed} connected-project checks passed. No account, invitation or email was created/sent by this test.\n`,
);
