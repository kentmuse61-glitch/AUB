import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { findChromium } from "./browser.mjs";

const args = process.argv.slice(2);
const BASE = (
  args.find((arg) => !arg.startsWith("--")) || "http://localhost:4190"
).replace(/\/$/, "");
const shots = args.includes("--screenshots");
const CONNECTED = args.includes("--connected");
const browser = await chromium.launch({
  executablePath: findChromium(),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("requestfailed", (r) => {
  if (r.failure()?.errorText !== "net::ERR_ABORTED")
    errors.push(r.failure()?.errorText + " " + r.url());
});
let passed = 0;
async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log("  ✓ " + name);
  } catch (e) {
    errors.push(name + ": " + e.message);
    console.log("  ✗ " + name + " — " + e.message.split("\n")[0]);
  }
}
const publicRoutes = [
  "/",
  "/login",
  "/signup",
  "/owner-setup",
  "/support",
  "/privacy",
  "/terms",
  "/security",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  "/verify",
  "/assistant",
];
console.log(`\nAUB public launch-gate smoke → ${BASE}\n`);
await context.addInitScript(() => {
  localStorage.setItem(
    "aub.auth",
    JSON.stringify({
      state: {
        user: { id: "u-admin", email: "tlbutly@gmail.com", role: "owner" },
        status: "authenticated",
        accessToken: "untrusted",
      },
    }),
  );
  localStorage.setItem(
    "aub.bank",
    JSON.stringify({ state: { customers: [{ email: "old@example.com" }] } }),
  );
});
for (const route of publicRoutes) {
  await step(
    `${route} renders without retired wording or sample accounts`,
    async () => {
      await page.goto(BASE + route, { waitUntil: "networkidle" });
      await page.locator("h1").first().waitFor();
      const text = await page.locator("body").innerText();
      assert.equal(
        /\bdemo\b|\bflash\b|Kwame Mensah|sample profiles|2580/i.test(text),
        false,
      );
      assert.ok(text.includes("AAUB"));
      assert.ok(await page.locator("main img").count());
      if (route === "/") {
        await page.waitForFunction(
          () => document.querySelector("main img")?.naturalWidth > 0,
        );
        if (shots)
          await page.screenshot({
            path: "shot-aub-home-desktop.png",
            fullPage: true,
          });
      }
    },
  );
}
await step(
  "retired browser credentials and financial data are cleared",
  async () => {
    const keys = await page.evaluate(() =>
      ["aub.auth", "aub.admin", "aub.bank", "aub.user", "aub.tx"].map((k) =>
        localStorage.getItem(k),
      ),
    );
    assert.ok(keys.every((v) => v === null));
  },
);
await step(
  CONNECTED
    ? "connected sign-in and open registration use concise AAUB forms"
    : "unavailable account services do not collect credentials",
  async () => {
    if (CONNECTED) {
      await page.goto(BASE + "/login", { waitUntil: "networkidle" });
      await page.getByLabel("AAUB password", { exact: true }).waitFor();
      assert.equal(
        await page.getByLabel("Email address", { exact: true }).inputValue(),
        "",
      );
      assert.equal(
        await page
          .getByText("Secure account database connected.", { exact: false })
          .count(),
        0,
      );
      await page.goto(BASE + "/signup", { waitUntil: "networkidle" });
      await page.getByLabel("Full name", { exact: true }).waitFor();
      assert.equal(
        await page
          .getByRole("button", { name: "Create account", exact: true })
          .isDisabled(),
        true,
      );
      await page.goto(BASE + "/owner-setup", { waitUntil: "networkidle" });
      await page.getByLabel("Owner email", { exact: true }).waitFor();
      assert.equal(
        await page
          .getByRole("button", { name: "Create owner sign-in", exact: true })
          .isDisabled(),
        true,
      );
      assert.equal(
        await page
          .getByLabel("Create an AAUB password", { exact: true })
          .getAttribute("minlength"),
        "12",
      );
      await page.goto(BASE + "/auth/callback", { waitUntil: "networkidle" });
      await page
        .getByRole("heading", {
          name: "Open your AAUB email link first",
          exact: true,
        })
        .waitFor();
      assert.equal(
        await page.locator('main input[type="password"]').count(),
        0,
      );
    } else {
      await page.goto(BASE + "/login", { waitUntil: "networkidle" });
      await page
        .getByRole("heading", {
          name: "Account access is temporarily unavailable",
          exact: true,
        })
        .waitFor();
      assert.equal(await page.locator("main input").count(), 0);
    }
  },
);
await step(
  "every customer and owner route denies a forged old local session",
  async () => {
    for (const route of [
      "/dashboard",
      "/dashboard/transfer",
      "/dashboard/requests",
      "/dashboard/support",
      "/admin",
      "/admin/customers",
      "/admin/treasury",
      "/admin/credit",
      "/admin/ledger",
      "/admin/support",
      "/admin/security",
      "/admin/settings",
    ]) {
      await page.goto(BASE + route, { waitUntil: "networkidle" });
      await page.waitForURL(BASE + "/login");
      assert.equal(
        await page
          .getByRole("heading", { name: "Customer access review", exact: true })
          .count(),
        0,
      );
    }
  },
);
await step(
  "support links target the supplied WhatsApp Business number",
  async () => {
    await page.goto(BASE + "/support", { waitUntil: "networkidle" });
    const links = await page
      .locator('a[href^="https://wa.me/"]')
      .evaluateAll((items) => items.map((a) => a.href));
    assert.ok(links.length >= 2);
    for (const link of links)
      assert.equal(new URL(link).pathname, "/233539096310");
    assert.ok(
      (await page.locator("main").innerText()).includes("+233 53 909 6310"),
    );
  },
);
await step(
  "site assistant answers and distinguishes credit returns from cash",
  async () => {
    await page
      .getByRole("button", { name: "Open support assistant", exact: true })
      .click();
    const chat = page.getByRole("dialog", {
      name: "AAUB support assistant",
      exact: true,
    });
    await chat
      .getByRole("textbox", {
        name: "Message the support assistant",
        exact: true,
      })
      .fill("Explain withdrawal approval");
    await chat
      .getByRole("button", { name: "Send chat message", exact: true })
      .click();
    await chat
      .getByText("Approval is not the same as settlement.", { exact: false })
      .waitFor();
    await chat
      .getByRole("button", { name: "Send chat message", exact: true })
      .waitFor({ state: "visible" });
    assert.ok(
      (await chat.innerText()).includes("Held funds cannot be withdrawn a second time"),
    );
    await chat
      .getByRole("textbox", {
        name: "Message the support assistant",
        exact: true,
      })
      .fill("How do I register?");
    await chat
      .getByRole("button", { name: "Send chat message", exact: true })
      .click();
    await chat
      .getByText("verify their email", { exact: false })
      .waitFor();
    await chat
      .getByRole("button", { name: "Send chat message", exact: true })
      .waitFor({ state: "visible" });
    assert.ok((await chat.innerText()).includes("robot cannot grant approval"));
    await chat
      .getByRole("button", { name: "Close support chat", exact: true })
      .click();
  },
);
await step("theme can be changed without retaining customer data", async () => {
  const before = await page.evaluate(() =>
    document.documentElement.classList.contains("dark"),
  );
  await page
    .getByRole("button", { name: /Switch to (light|dark) mode/ })
    .click();
  assert.notEqual(
    await page.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    ),
    before,
  );
  await page
    .getByRole("button", { name: /Switch to (light|dark) mode/ })
    .click();
});
for (const [name, width, height] of [
  ["phone", 390, 844],
  ["tablet", 834, 1112],
  ["desktop", 1440, 1000],
]) {
  await step(
    `public pages and support assistant fit ${name} (${width}px)`,
    async () => {
      await page.setViewportSize({ width, height });
      for (const route of publicRoutes.slice(0, 7)) {
        await page.goto(BASE + route, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        );
        assert.ok(overflow <= 3, `${route} overflows ${overflow}px`);
      }
      await page
        .getByRole("button", { name: "Open support assistant", exact: true })
        .click();
      assert.ok(
        await page
          .getByRole("dialog", { name: "AAUB support assistant" })
          .isVisible(),
      );
      assert.ok(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
              document.documentElement.clientWidth <=
            3,
        ),
      );
      await page
        .getByRole("button", { name: "Close support chat", exact: true })
        .click();
      if (width < 768) {
        await page
          .getByRole("button", { name: "Open menu", exact: true })
          .click();
        await page
          .getByRole("navigation", { name: "Mobile public navigation" })
          .getByRole("link", { name: "Sign in", exact: true })
          .click();
        await page.waitForURL(BASE + "/login");
      }
      if (shots && width === 390) {
        await page.goto(BASE, { waitUntil: "networkidle" });
        await page.screenshot({
          path: "shot-aub-home-phone.png",
          fullPage: true,
        });
      }
    },
  );
}
await step(
  "unconnected external banking routes do not show fabricated products",
  async () => {
    for (const route of ["/mortgage", "/airtime", "/bills", "/invest"]) {
      await page.goto(BASE + route, { waitUntil: "networkidle" });
      await page
        .getByRole("heading", {
          name: "This service is not connected",
          exact: true,
        })
        .waitFor();
      assert.equal(await page.locator("input").count(), 0);
    }
  },
);
await step(
  "the virtual cards route is live but gated behind sign-in",
  async () => {
    // /cards is a real feature now, so it must resolve to the account route and
    // then bounce an anonymous visitor to sign-in — never render card data.
    await page.goto(BASE + "/cards", { waitUntil: "networkidle" });
    await page.waitForURL(BASE + "/login");
    const body = await page.locator("body").innerText();
    assert.equal(/Card controls|Issue a card|Valid thru/.test(body), false);
    await page.goto(BASE + "/dashboard/cards", { waitUntil: "networkidle" });
    await page.waitForURL(BASE + "/login");
  },
);
// The engagement routes are real features, so they must resolve to the account
// route and bounce an anonymous visitor to sign-in -- never render anyone's
// notifications, recipients, spending or statements.
for (const route of ["/dashboard/insights", "/dashboard/payments"]) {
  await step(`the ${route} route is live but gated behind sign-in`, async () => {
    await page.goto(BASE + route, { waitUntil: "networkidle" });
    await page.waitForURL(BASE + "/login");
    const body = await page.locator("body").innerText();
    for (const leaked of [
      "Notifications",
      "Saved recipients",
      "Standing orders",
      "Spending by category",
      "Opening",
      "Closing",
    ])
      assert.equal(
        body.includes(leaked),
        false,
        `${route} must not render ${leaked} to a signed-out visitor`,
      );
  });
}

await browser.close();
console.log(`\n${passed} public launch checks passed`);
if (errors.length) {
  console.error("\n" + [...new Set(errors)].join("\n\n"));
  process.exit(1);
}
console.log(
  "✓ No console errors, page errors or unexpected failed requests.\n",
);
