import { CURRENCIES } from "../lib/currency.js";

export default function CurrencySelect({
  value,
  onChange,
  label = "Account currency",
}) {
  return (
    <label className="block text-xs font-semibold text-muted-foreground">
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 h-10 w-full min-w-[180px] rounded-xl border border-input bg-card px-3 text-sm font-semibold text-foreground"
      >
        {CURRENCIES.map((c) => (
          <option key={c.code} value={c.code}>
            {c.symbol} {c.name} · {c.code}
          </option>
        ))}
      </select>
    </label>
  );
}
