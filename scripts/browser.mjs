import fs from "node:fs";
import path from "node:path";
import { homedir } from "node:os";

/**
 * Resolve a Playwright Chromium executable across packaging layouts.
 *
 * Playwright moved the headless shell from `chrome-linux/headless_shell` to
 * `chrome-headless-shell-linux64/chrome-headless-shell`, and the full browser
 * from `chrome-linux/chrome` to `chrome-linux64/chrome`. Hard-coding either
 * path breaks the smoke suite on the next Playwright bump, so we probe every
 * known layout and fall back to a recursive search.
 */
const CANDIDATES = [
  ["chromium_headless_shell", "chrome-linux/headless_shell"],
  ["chromium_headless_shell", "chrome-headless-shell-linux64/chrome-headless-shell"],
  ["chromium", "chrome-linux/chrome"],
  ["chromium", "chrome-linux64/chrome"],
];

function search(root, prefix, relative) {
  if (!fs.existsSync(root)) return null;
  const exact = path.join(root, prefix, relative);
  if (fs.existsSync(exact)) return exact;
  for (const dir of fs.readdirSync(root).sort().reverse()) {
    if (!dir.startsWith(prefix.split("_")[0])) continue;
    const candidate = path.join(root, dir, relative);
    if (fs.existsSync(candidate)) return candidate;
    // Recursive fallback for future layout changes.
    const stack = [path.join(root, dir)];
    while (stack.length) {
      const current = stack.pop();
      let entries = [];
      try {
        entries = fs.readdirSync(current, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const next = path.join(current, entry.name);
        if (entry.isDirectory()) stack.push(next);
        else if (entry.name === path.basename(relative)) return next;
      }
    }
  }
  return null;
}

export function findChromium() {
  const root = path.join(homedir(), ".cache/ms-playwright");
  for (const [prefix, relative] of CANDIDATES) {
    const found = search(root, prefix, relative);
    if (found) return found;
  }
  throw new Error(
    "No Chromium build found under " +
      root +
      ". Run: npx playwright install chromium",
  );
}
