import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { findChromium } from "./browser.mjs";
const args = process.argv.slice(2),
  BASE = (
    args.find((x) => !x.startsWith("--")) || "http://localhost:4210"
  ).replace(/\/$/, "");
const browser = await chromium.launch({
  executablePath: findChromium(),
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
  console.log("  \u2713 " + name);
};
const BANNED =
  /AAUB credits|AAUB-credit|evaluation funds|test funds|test balance|test receipt|simulated settlement|fictional customer|no cash value|not live banking/i;
try {
  await test("public pages use cedi/dollar denominations and carry no test framing", async () => {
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
    ]) {
      await p.goto(BASE + route, { waitUntil: "networkidle" });
      const body = await p.locator("body").innerText();
      assert.equal(BANNED.test(body), false, `${route} still carries test framing`);
      assert.equal(
        /AAUB|All Africans Union Bank/.test(body),
        true,
        `${route} is missing the AAUB brand`,
      );
    }
  });
  await test("the homepage names both currency accounts and their symbols", async () => {
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    const main = await p.locator("main").innerText();
    assert.ok(main.includes("Ghana cedi"));
    assert.ok(main.includes("US dollar"));
    assert.ok(main.includes("\u20b5"));
    assert.ok(main.includes("$"));
    assert.ok(/separate currency accounts/i.test(main));
  });
  await test("terms describe separate currency accounts without conversion", async () => {
    await p.goto(BASE + "/terms", { waitUntil: "networkidle" });
    const main = await p.locator("main").innerText();
    assert.ok(/never combined/i.test(main));
    assert.ok(/automatically converted/i.test(main));
  });
  await test("the robot assistant answers currency questions in both currencies", async () => {
    await p.goto(BASE + "/assistant", { waitUntil: "networkidle" });
    await p.getByRole("textbox").first().fill("how do cedis and dollars work?");
    await p.getByRole("button", { name: /send|ask/i }).first().click();
    await p.waitForTimeout(600);
    const main = await p.locator("main").innerText();
    assert.ok(/Ghana cedi/i.test(main));
    assert.ok(/US dollar/i.test(main));
  });
  for (const width of [390, 834, 1440])
    await test(`currency copy and controls fit ${width}px`, async () => {
      await p.setViewportSize({ width, height: 1000 });
      for (const route of ["/", "/terms", "/assistant"]) {
        await p.goto(BASE + route, { waitUntil: "networkidle" });
        assert.ok(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth -
                document.documentElement.clientWidth <=
              3,
          ),
          `${route} overflows at ${width}px`,
        );
      }
    });
} finally {
  await browser.close();
}
assert.equal(errors.length, 0, errors.join("\n"));
console.log(`\n${passed} currency browser checks passed.\n`);
