// Cross-check: the SQL Luhn check digit and the browser implementation must
// agree, otherwise the client would reject a PAN the server just issued.
import { PGlite } from "@electric-sql/pglite";
import { luhnComplete, luhnValid } from "../src/portal/lib/cards.js";

const db = new PGlite();
await db.exec("CREATE SCHEMA aub_private;");
await db.exec(`
CREATE OR REPLACE FUNCTION aub_private.luhn_check_digit(p_base text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE digits text := regexp_replace(p_base, '[^0-9]', '', 'g'); i int; d int; total int := 0; double_it boolean := true;
BEGIN
  IF digits = '' THEN RAISE EXCEPTION 'CARD_NUMBER_INVALID'; END IF;
  FOR i IN reverse length(digits)..1 LOOP
    d := substr(digits, i, 1)::int;
    IF double_it THEN d := d*2; IF d>9 THEN d := d-9; END IF; END IF;
    total := total + d; double_it := NOT double_it;
  END LOOP;
  RETURN ((10 - (total % 10)) % 10)::text;
END; $$;`);

const samples = [
  "408512000000001",
  "408512000000002",
  "408512000000123",
  "5399230000000001",
  "4",
  "0000000000000000",
  "999999999999999",
];
let ok = true;
for (const base of samples) {
  const sqlDigit = (
    await db.query("SELECT aub_private.luhn_check_digit($1)", [base])
  ).rows[0].luhn_check_digit;
  const jsDigit = luhnComplete(base);
  const agree = sqlDigit === jsDigit;
  if (!agree) ok = false;
  console.log(
    `${agree ? "MATCH " : "DIFFER"}  base=${base.padEnd(18)} sql=${sqlDigit} js=${jsDigit}`,
  );
}
// A PAN the server issued must validate in the browser, and a tampered one must not.
const issued = "408512000000001" + luhnComplete("408512000000001");
const tampered = issued.slice(0, -1) + String((Number(issued.at(-1)) + 1) % 10);
console.log(
  `\nissued PAN ${issued} validates in browser: ${luhnValid(issued)}`,
);
console.log(`tampered PAN ${tampered} rejected: ${!luhnValid(tampered)}`);
if (!luhnValid(issued) || luhnValid(tampered)) ok = false;

await db.close();
console.log(
  ok
    ? "\nSQL and browser Luhn implementations agree on every sample.\n"
    : "\nLUHN MISMATCH — the client would reject server-issued cards.\n",
);
process.exit(ok ? 0 : 1);
