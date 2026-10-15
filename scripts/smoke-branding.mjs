import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { homedir } from "node:os";
import { loadEnv } from "vite";
const args = process.argv.slice(2),
  BASE = (
    args.find((a) => !a.startsWith("--")) || "http://localhost:4220"
  ).replace(/\/$/, ""),
  shots = args.includes("--screenshots");
const env = loadEnv("production", process.cwd(), "VITE_"),
  project = env.VITE_SUPABASE_URL;
assert.ok(
  project,
  "Public project URL is required for these isolated network interceptions.",
);
const root = path.join(homedir(), ".cache/ms-playwright"),
  dir = fs
    .readdirSync(root)
    .find((d) => d.startsWith("chromium_headless_shell"));
const browser = await chromium.launch({
  executablePath: path.join(root, dir, "chrome-linux/headless_shell"),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  }),
  page = await context.newPage(),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log("  ✓ " + name);
}
const routes = [
  "/",
  "/login",
  "/signup",
  "/owner-setup",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  "/verify",
  "/support",
  "/privacy",
  "/terms",
  "/security",
  "/assistant",
  "/training",
];
console.log(
  "\nAUB copy, responsive and branded-verification audit → " + BASE + "\n",
);
try {
  await check(
    "public pages render and the quoted unwanted auth copy is removed",
    async () => {
      for (const route of routes) {
        await page.goto(BASE + route, { waitUntil: "networkidle" });
        await page.locator("h1").first().waitFor();
        const body = await page.locator("body").innerText();
        assert.equal(
          /Your records\.|A responsible\s+way to connect|Verified email\. Owner-reviewed access|Owner operations require an additional authenticator check|Sessions end after five minutes/.test(
            body,
          ),
          false,
        );
        assert.ok(await page.locator("main img").count());
      }
    },
  );
  await check(
    "login is concise and setup instructions do not crowd the customer form",
    async () => {
      await page.goto(BASE + "/login", { waitUntil: "networkidle" });
      await page.getByLabel("Email address", { exact: true }).waitFor();
      await page.getByLabel("AUB password", { exact: true }).waitFor();
      assert.equal(
        await page
          .getByText("Secure account database connected.", { exact: false })
          .count(),
        0,
      );
      assert.equal(
        await page
          .getByRole("heading", { name: "First owner sign-in?", exact: true })
          .count(),
        0,
      );
      if (shots)
        await page.screenshot({
          path: "shot-clean-auth-desktop.png",
          fullPage: true,
        });
    },
  );
  await check(
    "registration stays open, requires a strong password and keeps clear terms",
    async () => {
      await page.goto(BASE + "/signup", { waitUntil: "networkidle" });
      await page.getByLabel("Full name", { exact: true }).waitFor();
      assert.equal(
        await page
          .getByLabel("Create an AUB password", { exact: true })
          .getAttribute("minlength"),
        "12",
      );
      assert.equal(
        await page
          .getByRole("button", { name: "Create account", exact: true })
          .isDisabled(),
        true,
      );
      assert.ok(
        (await page.locator("main").innerText()).includes(
          "Evaluation accounts use test funds",
        ),
      );
    },
  );
  await check(
    "a direct verification visit never falsely claims an email is confirmed",
    async () => {
      await page.goto(BASE + "/verify", { waitUntil: "networkidle" });
      await page
        .getByRole("heading", { name: "Confirm your email", exact: true })
        .waitFor();
      assert.equal(
        await page
          .getByRole("heading", { name: "Email confirmed", exact: true })
          .count(),
        0,
      );
    },
  );
  await check(
    "type-only legacy callback metadata does not prove verification",
    async () => {
      await page.goto(BASE + "/auth/callback#type=email", {
        waitUntil: "networkidle",
      });
      await page
        .getByText("Open your AUB email link first", { exact: true })
        .waitFor();
      assert.equal(
        await page
          .getByRole("heading", { name: "Email confirmed", exact: true })
          .count(),
        0,
      );
    },
  );
  await check(
    "branded fragment is removed from the visible URL and waits for an explicit confirmation",
    async () => {
      const fixture = "isolated-ui-test-hash-not-a-real-verification-token";
      let calls = 0;
      await page.route(project + "/auth/v1/verify*", async (route) => {
        calls++;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: "{}",
        });
      });
      const urls = [];
      const listener = (r) => urls.push(r.url());
      page.on("request", listener);
      await page.goto(BASE + "/verify#token_hash=" + fixture + "&type=email", {
        waitUntil: "networkidle",
      });
      await page
        .getByRole("button", { name: "Confirm my email", exact: true })
        .waitFor();
      assert.equal(new URL(page.url()).hash, "");
      assert.equal(calls, 0);
      assert.equal(
        urls.some((u) => u.includes(fixture)),
        false,
      );
      await page
        .getByRole("button", { name: "Confirm my email", exact: true })
        .evaluate((b) => {
          b.click();
          b.click();
        });
      await page.getByRole("alert").waitFor();
      assert.equal(calls, 1);
      assert.equal(
        await page
          .getByRole("heading", { name: "Email confirmed", exact: true })
          .count(),
        0,
      );
      page.off("request", listener);
      await page.unroute(project + "/auth/v1/verify*");
    },
  );
  for (const [name, width, height] of [
    ["phone", 390, 844],
    ["tablet", 834, 1112],
    ["desktop", 1440, 1000],
  ])
    await check(
      `auth and verification pages fit ${name} (${width}px)`,
      async () => {
        await page.setViewportSize({ width, height });
        for (const route of [
          "/login",
          "/signup",
          "/owner-setup",
          "/forgot-password",
          "/verify",
        ]) {
          await page.goto(BASE + route, { waitUntil: "networkidle" });
          assert.ok(
            await page.evaluate(
              () =>
                document.documentElement.scrollWidth -
                  document.documentElement.clientWidth <=
                3,
            ),
            route,
          );
        }
        if (shots) {
          await page.goto(BASE + "/login", { waitUntil: "networkidle" });
          await page.screenshot({
            path: `shot-clean-auth-${name}.png`,
            fullPage: true,
          });
        }
      },
    );
} finally {
  await browser.close();
}
assert.equal(errors.length, 0, errors.join("\n"));
console.log(
  `\n${passed} branding/browser checks passed. No live verification token, user signup or email send was used.\n`,
);
