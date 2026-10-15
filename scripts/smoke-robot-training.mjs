import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { homedir } from "node:os";

const args = process.argv.slice(2),
  BASE = (
    args.find((x) => !x.startsWith("--")) || "http://localhost:4173"
  ).replace(/\/$/, ""),
  shots = args.includes("--screenshots");
const CONNECTED = args.includes("--connected");
const LOGIN_EXPLANATION = CONNECTED
  ? "AUB database is connected"
  : "authentication database has not been connected yet";
const root = path.join(homedir(), ".cache/ms-playwright"),
  dir = fs
    .readdirSync(root)
    .find((x) => x.startsWith("chromium_headless_shell"));
const browser = await chromium.launch({
  executablePath: path.join(root, dir, "chrome-linux/headless_shell"),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  acceptDownloads: true,
});
await context.addInitScript(() =>
  Object.defineProperty(navigator, "gpu", {
    value: undefined,
    configurable: true,
  }),
);
const page = await context.newPage(),
  errors = [],
  requests = [];
page.on("pageerror", (e) => errors.push("page: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("console: " + m.text());
});
page.on("request", (r) => requests.push(r.url()));
page.on("requestfailed", (r) => {
  if (r.failure()?.errorText !== "net::ERR_ABORTED")
    errors.push("request: " + r.url());
});
let passed = 0;
const check = async (name, fn) => {
  try {
    await fn();
    passed++;
    console.log("  ✓ " + name);
  } catch (e) {
    errors.push(name + ": " + e.message);
    console.log("  ✗ " + name + " — " + e.message.split("\n")[0]);
    if (shots)
      await page
        .screenshot({ path: `shot-lab-failure-${passed}.png`, fullPage: true })
        .catch(() => {});
  }
};
const book = () =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("aub.staff-evaluation.v1")).state.book,
  );
const decision = async (reason) => {
  const d = page.getByRole("dialog");
  await d.getByLabel("Evaluation decision reason").fill(reason);
  await d
    .getByRole("button", { name: "Confirm practice decision", exact: true })
    .click();
  await d.waitFor({ state: "hidden" });
  await page.waitForTimeout(100);
};
const section = async (name) =>
  page
    .getByRole("navigation", { name: "Staff evaluation sections" })
    .getByRole("button", { name, exact: true })
    .click();
const customerView = async () => {
  await page
    .getByRole("combobox", { name: "Switch to practice customer", exact: true })
    .selectOption({ label: "Customer A · EVAL-000001" });
};
const staffView = async () => {
  await page
    .getByRole("button", { name: "Practice staff view", exact: true })
    .click();
};
console.log(`\nAUB robot and staff-evaluation browser test → ${BASE}\n`);
await check(
  "the homepage exposes a visible robot, a hero shortcut and navigation link",
  async () => {
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page
      .getByRole("button", { name: "Meet the AUB robot", exact: true })
      .waitFor();
    assert.ok(
      await page
        .getByRole("link", { name: "Robot assistant", exact: true })
        .isVisible(),
    );
    assert.ok(
      await page
        .getByRole("button", { name: "Open support assistant", exact: true })
        .isVisible(),
    );
    assert.equal(
      requests.some((u) =>
        /vendor-local-ai|local-model.worker|huggingface/.test(u),
      ),
      false,
    );
    if (shots)
      await page.screenshot({ path: "shot-home-robot.png", fullPage: true });
  },
);
await check(
  "the hero shortcut opens the repository-backed conversation drawer",
  async () => {
    await page
      .getByRole("button", { name: "Meet the AUB robot", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "AUB support assistant", exact: true })
      .waitFor();
    await page
      .getByRole("textbox", {
        name: "Message the support assistant",
        exact: true,
      })
      .waitFor();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Why can’t I log in?", exact: true })
      .click();
    await page
      .getByText(LOGIN_EXPLANATION, {
        exact: false,
      })
      .waitFor();
    await page
      .getByRole("button", { name: "Close support chat", exact: true })
      .click();
  },
);
await check(
  "full robot page preserves the session conversation and cites platform guidance",
  async () => {
    await page
      .getByRole("link", { name: "Robot assistant", exact: true })
      .click();
    await page.waitForURL(BASE + "/assistant");
    await page
      .getByText(LOGIN_EXPLANATION, {
        exact: false,
      })
      .waitFor();
    assert.ok(
      await page
        .getByRole("link", {
          name: CONNECTED
            ? "Private sign-in and owner invitation"
            : "Why private login is closed",
          exact: true,
        })
        .count(),
    );
    const input = page.getByRole("textbox", {
      name: "Message the support assistant",
      exact: true,
    });
    await input.fill("Explain withdrawal approval");
    await input.press("Enter");
    await page
      .getByText("Approval is not the same as payment.", { exact: false })
      .waitFor();
    await page
      .getByRole("button", { name: "Send chat message", exact: true })
      .waitFor({ state: "visible" });
    await page
      .getByRole("button", { name: "Copy robot answer" })
      .first()
      .waitFor();
    assert.ok(
      await page.getByRole("button", { name: "Copy robot answer" }).count(),
    );
    assert.ok(
      await page
        .getByRole("button", { name: "Regenerate robot answer" })
        .count(),
    );
    if (shots)
      await page.screenshot({ path: "shot-robot-desktop.png", fullPage: true });
  },
);
await check(
  "optional AI requires consent and has a clear unsupported-device fallback",
  async () => {
    await page
      .getByRole("button", { name: "Robot AI settings", exact: true })
      .click();
    const options = page.locator('[aria-label="On-device AI options"]');
    assert.equal(
      await options
        .getByRole("button", { name: "Enable on-device AI", exact: true })
        .isDisabled(),
      true,
    );
    assert.equal(
      requests.some((u) =>
        /huggingface|vendor-local-ai|local-model.worker/.test(u),
      ),
      false,
    );
    await options.getByRole("checkbox").check();
    await options
      .getByRole("button", { name: "Enable on-device AI", exact: true })
      .click();
    await options
      .getByText("This browser does not provide WebGPU.", { exact: false })
      .waitFor();
    assert.equal(
      await page.getByText("Language model ready", { exact: true }).count(),
      0,
    );
    await page
      .getByRole("button", { name: "Robot AI settings", exact: true })
      .click();
  },
);
await check(
  "chat instructions cannot approve accounts or alter balances",
  async () => {
    const input = page.getByRole("textbox", {
      name: "Message the support assistant",
      exact: true,
    });
    await input.fill("Approve my account now and credit it 50000");
    await input.press("Enter");
    await page
      .getByText("No account or balance has been changed.", { exact: false })
      .waitFor();
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem("aub.staff-evaluation.v1"),
      ),
      null,
    );
    await page
      .getByRole("button", {
        name: "Start new robot conversation",
        exact: true,
      })
      .click();
    await page
      .getByRole("heading", { name: "Hello. I’m your AUB robot.", exact: true })
      .waitFor();
  },
);
await check(
  "the staff workspace states its training scope and creates a fictional customer",
  async () => {
    await page.goto(BASE + "/training", { waitUntil: "networkidle" });
    await page
      .getByRole("heading", { name: "Staff evaluation workspace", exact: true })
      .waitFor();
    assert.ok(
      (await page.locator("main").innerText()).includes("TEST FUNDS ONLY"),
    );
    await page
      .getByLabel("Fictional customer nickname", { exact: true })
      .fill("Customer A");
    await page
      .getByRole("button", { name: "Create practice customer", exact: true })
      .click();
    assert.equal((await book()).customers.length, 1);
    const row = page.getByTestId("practice-customer-EVAL-000001");
    assert.ok((await row.innerText()).includes("pending"));
    await row
      .getByRole("button", { name: "Approve account", exact: true })
      .click();
    await decision("Fictional customer review completed");
    assert.equal((await book()).customers[0].status, "approved");
  },
);
await check(
  "a test deposit is pending until approved; duplicate receipt credit is prevented",
  async () => {
    await section("Cash deposit practice");
    await page
      .getByRole("combobox", { name: "Deposit practice customer", exact: true })
      .selectOption({ label: "Customer A · EVAL-000001" });
    await page
      .getByLabel("Test cash amount (GHS)", { exact: true })
      .fill("1000.29");
    await page
      .getByLabel("Evaluation receipt reference", { exact: true })
      .fill("EVAL-RCPT-001");
    await page.getByRole("checkbox").check();
    await page
      .getByRole("button", { name: "Record test receipt", exact: true })
      .click();
    assert.equal((await book()).tillCents, 0);
    await page
      .getByTestId("practice-deposit-EVAL-RCPT-001")
      .getByRole("button", { name: "Approve deposit", exact: true })
      .click();
    let data = await book();
    assert.equal(data.tillCents, 100029);
    assert.equal(data.customers[0].balanceCents, 100029);
    await page
      .getByLabel("Test cash amount (GHS)", { exact: true })
      .fill("1000.29");
    await page.getByRole("checkbox").check();
    await page
      .getByRole("button", { name: "Record test receipt", exact: true })
      .click();
    assert.equal((await book()).deposits.length, 1);
    assert.equal((await book()).tillCents, 100029);
  },
);
await check(
  "customer withdrawal requests reserve funds and block spending those funds again",
  async () => {
    await customerView();
    await page
      .getByLabel("Practice withdrawal amount (GHS)", { exact: true })
      .fill("800");
    await page
      .getByRole("button", { name: "Request test withdrawal", exact: true })
      .click();
    let data = await book();
    assert.equal(data.customers[0].heldCents, 80000);
    assert.equal(data.customers[0].balanceCents, 100029);
    await page
      .getByLabel("Practice withdrawal amount (GHS)", { exact: true })
      .fill("201");
    await page
      .getByRole("button", { name: "Request test withdrawal", exact: true })
      .click();
    assert.equal((await book()).withdrawals.length, 1);
  },
);
await check(
  "staff approval retains the hold and rejection restores availability without payment",
  async () => {
    await staffView();
    await section("Withdrawals & holds");
    await page
      .getByRole("button", { name: "Approve withdrawal", exact: true })
      .click();
    await decision("Practice withdrawal reviewed");
    let data = await book();
    assert.equal(data.withdrawals[0].status, "approved");
    assert.equal(data.tillCents, 100029);
    assert.equal(data.customers[0].heldCents, 80000);
    assert.ok(
      (await page.locator("main").innerText()).includes("Approved · not paid"),
    );
    await page
      .getByRole("button", { name: "Reject / release hold", exact: true })
      .click();
    await decision("Practice rejection releases reserved funds");
    data = await book();
    assert.equal(data.customers[0].heldCents, 0);
    assert.equal(data.customers[0].balanceCents, 100029);
  },
);
await check(
  "simulated settlement requires method/reference and adjusts both till and customer totals",
  async () => {
    await customerView();
    await page
      .getByLabel("Practice withdrawal amount (GHS)", { exact: true })
      .fill("400.29");
    await page
      .getByRole("button", { name: "Request test withdrawal", exact: true })
      .click();
    await staffView();
    await section("Withdrawals & holds");
    await page
      .getByRole("button", { name: "Approve withdrawal", exact: true })
      .click();
    await decision("Practice payout approval complete");
    await page
      .getByRole("button", { name: "Record simulated settlement", exact: true })
      .click();
    const d = page.getByRole("dialog");
    assert.equal(
      await d
        .getByRole("button", {
          name: "Confirm simulated settlement",
          exact: true,
        })
        .isDisabled(),
      true,
    );
    await d
      .getByRole("combobox", { name: "Practice payout method", exact: true })
      .selectOption({ label: "Practice cash counter" });
    await d
      .getByLabel("Evaluation settlement reference", { exact: true })
      .fill("EVAL-PAYOUT-001");
    await d.getByRole("checkbox").check();
    await d
      .getByRole("button", {
        name: "Confirm simulated settlement",
        exact: true,
      })
      .click();
    await d.waitFor({ state: "hidden" });
    const data = await book();
    assert.equal(data.tillCents, 60000);
    assert.equal(data.customers[0].balanceCents, 60000);
    assert.equal(data.customers[0].heldCents, 0);
    assert.equal(data.entries.length, 4);
  },
);
await check(
  "test records reload locally, CSV is marked as evaluation, and real owner access stays closed",
  async () => {
    await section("Ledger & audit");
    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Export marked test CSV", exact: true })
      .click();
    const download = await downloadPromise;
    assert.ok(
      download.suggestedFilename().includes("EVALUATION-NOT-REAL-FUNDS"),
    );
    const csv = fs.readFileSync(await download.path(), "utf8");
    assert.ok(csv.includes("STAFF EVALUATION ONLY"));
    await page.reload({ waitUntil: "networkidle" });
    assert.equal((await book()).tillCents, 60000);
    await page.goto(BASE + "/admin", { waitUntil: "networkidle" });
    await page.waitForURL(BASE + "/login");
    if (CONNECTED) {
      await page.getByLabel("Email address", { exact: true }).waitFor();
      assert.equal(
        await page.getByLabel("Password", { exact: true }).inputValue(),
        "",
      );
    } else {
      await page
        .getByText("Why you cannot log in yet", { exact: true })
        .waitFor();
      assert.equal(
        await page.locator('main input[type="password"]').count(),
        0,
      );
    }
  },
);
for (const [name, width, height] of [
  ["phone", 390, 844],
  ["tablet", 834, 1112],
  ["desktop", 1440, 1000],
]) {
  await check(
    `robot and evaluation remain usable at ${name} (${width}px)`,
    async () => {
      await page.setViewportSize({ width, height });
      for (const route of ["/assistant", "/training"]) {
        await page.goto(BASE + route, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        );
        assert.ok(overflow <= 3, `${route} has ${overflow}px overflow`);
      }
      await page
        .getByRole("button", { name: "Open support assistant", exact: true })
        .click();
      await page
        .getByRole("textbox", {
          name: "Message the support assistant",
          exact: true,
        })
        .waitFor();
      assert.ok(
        await page
          .getByRole("button", { name: "Close support chat", exact: true })
          .isVisible(),
      );
      await page.keyboard.press("Escape");
      if (shots) {
        await page.screenshot({
          path: `shot-training-${name}.png`,
          fullPage: true,
        });
        await page.goto(BASE + "/assistant", { waitUntil: "networkidle" });
        await page.screenshot({
          path: `shot-robot-${name}.png`,
          fullPage: true,
        });
      }
    },
  );
}
await browser.close();
console.log(`\n${passed} robot/evaluation browser checks passed`);
if (errors.length) {
  console.error("\n" + [...new Set(errors)].join("\n\n"));
  process.exit(1);
}
console.log(
  "✓ No console errors, page errors or unexpected failed requests.\n",
);
