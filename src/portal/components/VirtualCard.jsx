import { Eye, EyeOff, Lock, Snowflake, Wifi } from "lucide-react";
import { cn } from "../../lib/utils.js";
import {
  cardArt,
  formatPan,
  maskPan,
  expiryLabel,
  cardBrand,
  statusLabel,
} from "../lib/cards.js";
import { currencyMeta, cardTypeLabel } from "../lib/cards.js";

/**
 * AAUB virtual card.
 *
 * The PAN is NEVER passed in as a prop by default: callers render the masked
 * form and only hand the full number to this component after a PIN + biometric
 * step-up has succeeded (see Cards.jsx → aub_card_reveal). `revealed` is a
 * deliberately short-lived local state, so the number disappears on reload.
 */
export default function VirtualCard({
  card,
  pan,
  cvv,
  revealed = false,
  holder,
  onReveal,
  onHide,
  className,
  compact = false,
}) {
  const art = cardArt(card?.last4);
  const currency = currencyMeta(card?.currency);
  const frozen = card?.status === "frozen";
  const blocked = card?.status === "blocked" || card?.status === "closed";
  const expired = card?.status === "expired";
  const inactive = frozen || blocked || expired;
  const display = revealed && pan ? formatPan(pan) : maskPan(card?.last4);

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl p-5 text-white shadow-soft transition-all",
        inactive && "opacity-90 saturate-50",
        className,
      )}
      style={{ background: art.background }}
    >
      {/* Security micro-texture: a card face must not be trivially screenshot-proof,
          so we print the status and currency directly onto the face. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.18]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgba(255,255,255,.5) 1px, transparent 0)",
          backgroundSize: "18px 18px",
        }}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[13px] font-bold tracking-tight"
            style={{ background: art.accent, color: "#0b2a4a" }}
          >
            AA
          </span>
          <span>
            <span className="block text-sm font-bold leading-none tracking-[.18em]">
              AAUB
            </span>
            <span className="mt-1 block text-[8px] font-semibold uppercase leading-none tracking-[.22em] text-white/55">
              All Africans Union Bank
            </span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white/12 px-2 py-1 text-[10px] font-bold tracking-wider">
            {card?.currency} · {currency.symbol}
          </span>
          <Wifi className="h-4 w-4 rotate-90 text-white/50" aria-hidden />
        </div>
      </div>

      {/* EMV-style chip */}
      <div className="relative mt-5 flex items-center gap-3">
        <span
          aria-hidden
          className="h-7 w-9 rounded-md"
          style={{
            background:
              "linear-gradient(135deg, #e6c66a 0%, #b8912f 45%, #f2dd9a 100%)",
          }}
        >
          <span className="block h-full w-full rounded-md border border-black/10 [background-image:linear-gradient(90deg,transparent_48%,rgba(0,0,0,.25)_48%,rgba(0,0,0,.25)_52%,transparent_52%),linear-gradient(0deg,transparent_44%,rgba(0,0,0,.22)_44%,rgba(0,0,0,.22)_56%,transparent_56%)]" />
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-[.2em] text-white/45">
          {cardBrand(pan || card?.last4)} · virtual
        </span>
      </div>

      <p
        className={cn(
          "num relative mt-4 font-mono tracking-[.14em]",
          compact ? "text-base" : "text-lg sm:text-xl",
        )}
      >
        {display}
      </p>

      <div className="relative mt-4 flex items-end justify-between gap-4">
        <div className="flex gap-6">
          <div>
            <p className="text-[8px] font-semibold uppercase tracking-[.2em] text-white/45">
              Valid thru
            </p>
            <p className="num mt-1 text-xs font-semibold">
              {card?.expiry || "—"}
            </p>
          </div>
          <div>
            <p className="text-[8px] font-semibold uppercase tracking-[.2em] text-white/45">
              CVV
            </p>
            <p className="num mt-1 text-xs font-semibold">
              {revealed && cvv ? cvv : "•••"}
            </p>
          </div>
          <div>
            <p className="text-[8px] font-semibold uppercase tracking-[.2em] text-white/45">
              Card holder
            </p>
            <p className="mt-1 max-w-[120px] truncate text-xs font-semibold">
              {holder || "AAUB CUSTOMER"}
            </p>
          </div>
        </div>

        {onReveal || onHide ? (
          <button
            type="button"
            onClick={revealed ? onHide : onReveal}
            disabled={inactive && !revealed}
            aria-label={revealed ? "Hide card number" : "Reveal card number"}
            className="flex items-center gap-1.5 rounded-xl bg-white/12 px-2.5 py-2 text-[10px] font-semibold backdrop-blur transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {revealed ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            {revealed ? "Hide" : "Reveal"}
          </button>
        ) : null}
      </div>

      {/* Status ribbon */}
      <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-white/12 pt-3">
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
          style={{
            background:
              card?.status === "active"
                ? "rgba(34,197,94,.22)"
                : frozen
                  ? "rgba(250,204,21,.22)"
                  : "rgba(248,113,113,.22)",
          }}
        >
          {statusLabel(card?.status)}
        </span>
        <span className="text-[10px] text-white/50">
          {cardTypeLabel(card?.card_type)} · {card?.label} · expires{" "}
          {expiryLabel(card?.expiry)}
        </span>
        {card?.merchant_lock ? (
          <span className="ml-auto flex items-center gap-1 text-[10px] text-white/50">
            <Lock className="h-3 w-3" />
            {card.merchant_lock}
          </span>
        ) : null}
      </div>

      {frozen ? (
        <div className="absolute right-4 top-1/2 -translate-y-1/2">
          <Snowflake className="h-10 w-10 text-white/25" aria-hidden />
        </div>
      ) : null}
    </div>
  );
}

/** Compact row used inside lists. */
export function CardRow({ card, spendTotal, onSelect, selected }) {
  const currency = currencyMeta(card?.currency);
  return (
    <button
      type="button"
      onClick={() => onSelect?.(card)}
      className={cn(
        "flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition",
        selected
          ? "border-gold-500/50 bg-gold-500/5"
          : "border-border hover:bg-secondary",
      )}
    >
      <span
        className="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold"
        style={{ background: cardArt(card?.last4).background, color: "#fff" }}
      >
        {card?.currency}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">
          {card?.label}
        </span>
        <span className="num mt-0.5 block text-2xs text-muted-foreground">
          •••• {card?.last4} · {currency.code} · exp{" "}
          {expiryLabel(card?.expiry)} ·{" "}
          {spendTotal ? `spent ${currency.symbol}${spendTotal}` : "unused"}
        </span>
        <span className="mt-1 block text-2xs text-muted-foreground">
          {cardTypeLabel(card?.card_type)}
        </span>
      </span>
      <span
        className={cn(
          "shrink-0 rounded-full px-2 py-0.5 text-2xs font-semibold",
          card?.status === "active"
            ? "bg-success/12 text-success"
            : "bg-warning/15 text-warning",
        )}
      >
        {statusLabel(card?.status)}
      </span>
    </button>
  );
}
