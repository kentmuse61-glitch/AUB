import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { homedir } from "node:os";
const args = process.argv.slice(2),
  BASE = (
    args.find((x) => !x.startsWith("--")) || "http://localhost:4210"
  ).replace(/\/$/, "");
const root = path.join(homedir(), ".cache/ms-playwright"),
  dir = fs
    .readdirSync(root)
    .find((x) => x.startsWith("chromium_headless_shell"));
const browser = await chromium.launch({
  executablePath: path.join(root, dir, "chrome-linux/headless_shell"),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const p = await browser.newPage({ viewport: { width: 1440, height: 1100 } }),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
let passed = 0;
const test = async (name, fn) => {
  await fn();
  passed++;
  console.log("  ✓ " + name);
};
const state = () =>
  p.evaluate(
    () => JSON.parse(localStorage.getItem("aub.staff-evaluation.v1")).state,
  );
const decision = async () => {
  const d = p.getByRole("dialog");
  await d
    .getByLabel("Evaluation decision reason")
    .fill("Currency evaluation review complete");
  await d
    .getByRole("button", { name: "Confirm practice decision", exact: true })
    .click();
  await d.waitFor({ state: "hidden" });
};
try {
  await test("public pages use cedi/dollar denominations, not the retired unit name", async () => {
    for (const route of [
      "/",
      "/login",
      "/owner-setup",
      "/signup",
      "/support",
      "/terms",
      "/privacy",
      "/security",
      "/assistant",
      "/training",
    ]) {
      await p.goto(BASE + route, { waitUntil: "networkidle" });
      assert.equal(
        /AUB credits|AUB-credit/i.test(await p.locator("body").innerText()),
        false,
      );
    }
  });
  await test("staff currency picker has GHS/₵ and USD/$ accounts", async () => {
    const picker = p.getByRole("combobox", {
      name: "Practice account currency",
      exact: true,
    });
    assert.equal(await picker.inputValue(), "GHS");
    assert.ok((await picker.innerText()).includes("Ghana cedi"));
    assert.ok((await picker.innerText()).includes("US dollar"));
    await p
      .getByLabel("Fictional customer nickname", { exact: true })
      .fill("Customer A");
    await p
      .getByRole("button", { name: "Create practice customer", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Approve account", exact: true })
      .click();
    await decision();
    const s = await state();
    assert.equal(s.books.GHS.customers[0].id, s.books.USD.customers[0].id);
    assert.equal(s.books.USD.customers[0].balanceCents, 0);
  });
  await test("GHS deposit does not create dollars", async () => {
    await p
      .getByRole("navigation", { name: "Staff evaluation sections" })
      .getByRole("button", { name: "Cash deposit practice", exact: true })
      .click();
    await p
      .getByRole("combobox", { name: "Deposit practice customer", exact: true })
      .selectOption({ label: "Customer A · EVAL-000001" });
    await p.getByLabel("Test cash amount (GHS)", { exact: true }).fill("100");
    await p
      .getByLabel("Evaluation receipt reference", { exact: true })
      .fill("EVAL-GHS-001");
    await p.getByRole("checkbox").check();
    await p
      .getByRole("button", { name: "Record test receipt", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Approve deposit", exact: true })
      .click();
    const s = await state();
    assert.equal(s.books.GHS.tillCents, 10000);
    assert.equal(s.books.USD.tillCents, 0);
  });
  await test("USD deposit and symbol remain in the dollar account", async () => {
    await p
      .getByRole("combobox", { name: "Practice account currency", exact: true })
      .selectOption("USD");
    await p.getByLabel("Test cash amount (USD)", { exact: true }).fill("50");
    await p
      .getByLabel("Evaluation receipt reference", { exact: true })
      .fill("EVAL-USD-001");
    await p.getByRole("checkbox").check();
    await p
      .getByRole("button", { name: "Record test receipt", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Approve deposit", exact: true })
      .click();
    const s = await state();
    assert.equal(s.books.USD.tillCents, 5000);
    assert.equal(s.books.GHS.tillCents, 10000);
    assert.ok((await p.locator("main").innerText()).includes("USD $50.00"));
  });
  await test("USD withdrawal hold cannot reserve or spend GHS", async () => {
    await p
      .getByRole("combobox", {
        name: "Switch to practice customer",
        exact: true,
      })
      .selectOption({ label: "Customer A · EVAL-000001" });
    await p
      .getByLabel("Practice withdrawal amount (USD)", { exact: true })
      .fill("20");
    await p
      .getByRole("button", { name: "Request test withdrawal", exact: true })
      .click();
    const s = await state();
    assert.equal(s.books.USD.customers[0].heldCents, 2000);
    assert.equal(s.books.GHS.customers[0].heldCents, 0);
    assert.ok((await p.locator("main").innerText()).includes("USD $30.00"));
    await p
      .getByRole("combobox", { name: "Practice account currency", exact: true })
      .selectOption("GHS");
    assert.ok((await p.locator("main").innerText()).includes("GHS ₵100.00"));
  });
  for (const width of [390, 834, 1440])
    await test(`currency controls and symbols fit ${width}px`, async () => {
      await p.setViewportSize({ width, height: 1000 });
      for (const code of ["GHS", "USD"]) {
        await p
          .getByRole("combobox", {
            name: "Practice account currency",
            exact: true,
          })
          .selectOption(code);
        assert.ok(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth -
                document.documentElement.clientWidth <=
              3,
          ),
        );
      }
    });
} finally {
  await browser.close();
}
assert.equal(errors.length, 0, errors.join("\n"));
console.log(`\n${passed} currency browser checks passed.\n`);
