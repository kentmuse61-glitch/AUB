import { useEffect, useState } from "react";
import { Calculator } from "lucide-react";
import { calculate } from "../lib/external.js";
import { money } from "../lib/currency.js";

/**
 * Arithmetic helper for an amount field.
 *
 * Customers routinely arrive at a figure by adding things up — "1200+38.5" —
 * and then have to do that sum in their head or in another app. This evaluates
 * the expression and hands the parent a plain number.
 *
 * It is deliberately a helper, not the amount field itself: the transfer,
 * deposit and advance forms all keep their own numeric input, so nothing about
 * how money is submitted changes. Only the evaluated figure is offered back,
 * and only when the customer presses Use.
 */
export default function AmountHelper({ currency, onUse, disabled }) {
  const [expr, setExpr] = useState("");
  const [state, setState] = useState({ for: null, value: null });

  useEffect(() => {
    const raw = expr.trim();
    if (!raw) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      calculate(raw).then((value) => {
        // Tagged with the expression it came from so a slow answer for an
        // earlier keystroke can never be shown against a later one.
        if (alive) setState({ for: raw, value });
      });
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [expr]);

  const raw = expr.trim();
  const value = state.for === raw ? state.value : null;
  const usable = typeof value === "number" && Number.isFinite(value) && value > 0;

  return (
    <div className="rounded-xl border border-border bg-card/50 p-3">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
          Work out an amount first (optional)
        </span>
        <input
          type="text"
          inputMode="text"
          autoComplete="off"
          value={expr}
          disabled={disabled}
          placeholder="e.g. 1200 + 38.50"
          onChange={(e) => setExpr(e.target.value)}
          className="num h-10 rounded-xl border border-border bg-card px-3 text-sm disabled:opacity-60"
        />
      </label>

      {raw ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          {value === null ? (
            <span className="text-muted-foreground">
              Only numbers and + − × ÷ ( ) can be worked out here.
            </span>
          ) : (
            <>
              <span className="num font-semibold text-foreground">
                = {money(value, currency)}
              </span>
              <button
                type="button"
                disabled={disabled || !usable}
                onClick={() => onUse?.(Number(value.toFixed(2)))}
                className="rounded-lg border border-border px-2 py-1 text-2xs font-semibold transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50"
              >
                Use this amount
              </button>
            </>
          )}
        </p>
      ) : null}

      <p className="mt-2 text-2xs leading-relaxed text-muted-foreground">
        The sum is worked out in your browser. Nothing is sent anywhere until you
        press Use, and the amount you confirm is still the one in the field above.
      </p>
    </div>
  );
}
