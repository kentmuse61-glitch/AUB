import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CreditCard,
  Fingerprint,
  Lock,
  LockOpen,
  Plus,
  ShieldCheck,
  Snowflake,
  Trash2,
  Unlock,
} from "lucide-react";
import { useAction, useCapabilities, useSnapshot } from "../lib/usePortal.js";
import { rpc, friendlyError } from "../lib/supabase.js";
import { money, CURRENCIES, indicativeRate } from "../lib/currency.js";
import { date, FX_UPDATED } from "../lib/config.js";
import { panel } from "../components/Common.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { KeyRound, Plane, PlaneLanding, X } from "lucide-react";
import VirtualCard, { CardRow } from "../components/VirtualCard.jsx";
import BiometricGate from "../components/BiometricGate.jsx";
import { confirmAuthenticator, listFactors, normaliseCode } from "../lib/mfa.js";
import {
  CARD_TYPES,
  canSpend,
  statusLabel,
  statusTone,
  merchantDescriptor,
} from "../lib/cards.js";
import {
  requireStepUp,
  hasFreshStepUp,
  clearStepUp,
} from "../lib/biometrics.js";
import { useHaptics } from "../../hooks/useHaptics.js";
import { useLiveRate } from "../../hooks/useExternal.js";
import { placeLookup, weather, countryInfo, fxDivergence } from "../lib/external.js";

export default function Cards({ snapshot }) {
  const capabilities = useCapabilities();
  const cards = snapshot?.cards || [];
  const spends = snapshot?.card_spends || [];
  const wallets = snapshot?.wallets || [];
  const [currency, setCurrency] = useState("GHS");
  const [selectedId, setSelectedId] = useState(null);
  const [issuing, setIssuing] = useState(false);
  const [freshPin, setFreshPin] = useState(null);

  const scoped = useMemo(
    () => cards.filter((c) => c.currency === currency),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cards.length, cards.map((c) => c.id).join(), currency],
  );
  const selected =
    scoped.find((c) => c.id === selectedId) || scoped[0] || null;
  const wallet = wallets.find((w) => w.currency === currency);
  const cardSpends = useMemo(
    () =>
      spends
        .filter((s) => selected && s.card_id === selected.id)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spends.length, spends.map((s) => s.id).join(), selected?.id],
  );
  const other = CURRENCIES.find((c) => c.code !== currency);
  // The static FX_RATES floor is what the app has always shown. A live rate
  // only replaces the number on screen while it is fresh; when no source
  // answers, `rate` falls straight back to the floor and nothing changes.
  const liveRate = useLiveRate(currency, other?.code);
  // Our own reference floor is the number this page has always shown. If a live
  // rate has drifted a long way from it, the floor is the stale one and saying
  // so is more useful than quietly replacing it.
  const drift = liveRate && rate ? fxDivergence(liveRate.rate, rate) : null;
  const rate = indicativeRate(currency, other?.code);
  // The card face prints the holder's name, which the server stores in the
  // profile. A blank name falls back to the issuer line in VirtualCard.
  const holder = (snapshot?.profile?.full_name || "").trim();

  if (!capabilities?.cardsReady)
    return (
      <div className={panel}>
        <ShieldCheck className="h-6 w-6 text-gold-600" />
        <h2 className="mt-3 text-base font-semibold">
          Virtual cards need the AAUB v3 upgrade
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Apply{" "}
          <code className="break-all text-xs">
            supabase/migrations/202610160001_aaub_cards_biometrics.sql
          </code>{" "}
          in your Supabase SQL editor. Balances, transfers and requests keep
          working in the meantime.
        </p>
      </div>
    );

  if (snapshot?.profile?.status !== "approved")
    return (
      <div className={panel}>
        <ShieldCheck className="h-6 w-6 text-gold-600" />
        <h2 className="mt-3 text-base font-semibold">
          Your account is awaiting owner review
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Virtual cards open once your account is approved.
        </p>
      </div>
    );

  return (
    <div className="space-y-5">
      {/* ── Dual-currency switcher ─────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-border bg-card p-1">
          {CURRENCIES.map((c) => {
            const w = wallets.find((x) => x.currency === c.code);
            return (
              <button
                key={c.code}
                onClick={() => {
                  setCurrency(c.code);
                  setSelectedId(null);
                }}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  currency === c.code
                    ? "bg-navy-800 text-white"
                    : "text-muted-foreground hover:bg-secondary"
                }`}
              >
                {c.code} · {c.symbol}
                <span className="num ml-2 hidden font-normal opacity-70 sm:inline">
                  {w ? money(w.available, c.code) : "—"}
                </span>
              </button>
            );
          })}
        </div>
        <Button size="sm" onClick={() => setIssuing((v) => !v)}>
          <Plus className="h-3.5 w-3.5" />
          Issue a card
        </Button>
      </div>

      {/* Indicative FX — explicitly informational, never applied to a balance. */}
      {other && rate ? (
        <div className="rounded-xl border border-border bg-card px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
          <p>
            Your {currency} account holds{" "}
            <strong className="text-foreground">
              {money(wallet?.available, currency)}
            </strong>
            . For comparison only, that is about{" "}
            <strong className="text-foreground">
              {other.code}{" "}
              {(Number(wallet?.available || 0) * (liveRate ? liveRate.rate : rate)).toFixed(2)}
            </strong>{" "}
            at an indicative rate. Balances are never converted or combined.
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="num">
              1 {currency} = {(liveRate ? liveRate.rate : rate).toFixed(6)} {other.code}
            </span>
            {liveRate ? (
              <>
                <span aria-hidden>·</span>
                <span>
                  live from {liveRate.source}
                  {liveRate.at ? `, ${liveRate.at.slice(0, 10)}` : ""}
                </span>
                {liveRate.stale ? (
                  <span className="text-warning">(provider flags this rate as stale)</span>
                ) : null}
                {drift !== null && drift > 0.15 ? (
                  <span className="text-warning">
                    (our reference rate of {rate.toFixed(4)} looks out of date —
                    the live figure is {(drift * 100).toFixed(0)}% away)
                  </span>
                ) : null}
              </>
            ) : (
              <>
                <span aria-hidden>·</span>
                <span>
                  reference rate{FX_UPDATED ? ` as of ${FX_UPDATED}` : ""}, no live
                  source reachable
                </span>
              </>
            )}
          </p>
        </div>
      ) : null}

      {issuing ? (
        <IssueCard
          currency={currency}
          onDone={(pin) => {
            setIssuing(false);
            setFreshPin(pin);
          }}
          onCancel={() => setIssuing(false)}
        />
      ) : null}

      {freshPin ? (
        <div className="rounded-2xl border border-gold-500/40 bg-gold-500/8 p-5">
          <h3 className="text-base font-semibold">Save your card PIN now</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Your new card is active. The PIN is shown{" "}
            <strong className="text-foreground">only once</strong> — AAUB stores
            only a one-way hash and cannot read it back. If you lose it you can
            reset it later with a biometric confirmation.
          </p>
          <p className="num mt-4 text-3xl font-bold tracking-[.5em]">
            {freshPin}
          </p>
          <Button
            className="mt-4"
            size="sm"
            variant="outline"
            onClick={() => setFreshPin(null)}
          >
            I have saved it
          </Button>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {selected ? (
            <>
              <VirtualCard card={selected} holder={holder} />
              <CardControls card={selected} />
              <CardSpend card={selected} />
              <CardSecrets card={selected} capabilities={capabilities} holder={holder} />
            </>
          ) : (
            <div className={panel}>
              <CreditCard className="h-6 w-6 text-muted-foreground" />
              <h3 className="mt-3 text-base font-semibold">
                No {currency} cards yet
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Issue a virtual card linked to your {currency} account. Cards
                spend only inside AAUB — no card network is connected.
              </p>
              <Button className="mt-4" size="sm" onClick={() => setIssuing(true)}>
                <Plus className="h-3.5 w-3.5" />
                Issue your first {currency} card
              </Button>
            </div>
          )}

          {selected ? (
            <section className={panel}>
              <h3 className="text-base font-semibold">Card activity</h3>
              <div className="mt-4 space-y-2">
                {cardSpends.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {s.merchant}
                      </p>
                      <p className="mt-1 text-2xs text-muted-foreground">
                        {date(s.created_at)} ·{" "}
                        {s.declined_reason
                          ? s.declined_reason.replaceAll("_", " ").toLowerCase()
                          : "settled to your AAUB ledger"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p
                        className={`num text-sm font-semibold ${
                          s.declined_reason ? "text-muted-foreground line-through" : ""
                        }`}
                      >
                        {money(s.amount, s.currency)}
                      </p>
                      <Badge
                        size="sm"
                        tone={s.declined_reason ? "destructive" : "success"}
                      >
                        {s.declined_reason ? "Declined" : "Settled"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
              {!cardSpends.length ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  No activity on this card yet.
                </p>
              ) : null}
            </section>
          ) : null}
        </div>

        <aside className="space-y-4">
          <section className={panel}>
            <h3 className="text-sm font-semibold">
              {currency} cards · {scoped.length}
            </h3>
            <div className="mt-3 space-y-2">
              {scoped.map((card) => {
                const total = spends
                  .filter(
                    (s) =>
                      s.card_id === card.id &&
                      !s.declined_reason &&
                      String(s.created_at).slice(0, 7) ===
                        new Date().toISOString().slice(0, 7),
                  )
                  .reduce((n, s) => n + Number(s.amount), 0);
                return (
                  <CardRow
                    key={card.id}
                    card={card}
                    spendTotal={total ? total.toFixed(2) : null}
                    selected={selected?.id === card.id}
                    onSelect={(c) => setSelectedId(c.id)}
                  />
                );
              })}
            </div>
            {!scoped.length ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Nothing issued in {currency} yet.
              </p>
            ) : null}
            <p className="mt-4 text-[10px] leading-relaxed text-muted-foreground">
              Up to eight live cards per currency account. Card numbers, CVV and
              PIN are held in a private database schema and released only after a
              PIN check and a biometric confirmation.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

/* ── Issue ─────────────────────────────────────────────────────────────── */
function IssueCard({ currency, onDone, onCancel }) {
  const { execute, busy } = useAction();
  const haptic = useHaptics();
  const [type, setType] = useState("standard");
  const [label, setLabel] = useState("");
  const [merchant, setMerchant] = useState("");
  const meta = CARD_TYPES.find((t) => t.id === type);

  return (
    <form
      className={panel}
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await execute(
          "aub_card_issue",
          { p_currency: currency, p_type: type, p_label: label || meta.label },
          "Virtual card issued",
        );
        if (r.ok) {
          haptic("success");
          // A subscription card is sold as "locked to one merchant", but
          // aub_card_issue does not know which merchant — the lock is a
          // control, so apply it straight away through the controls RPC. A
          // failure here must not lose the card: the customer can still set
          // the lock by hand from Card controls.
          const lock = merchant.trim();
          if (type === "subscription" && lock) {
            try {
              await rpc("aub_card_set_controls", {
                p_card: r.data.id,
                p_merchant_lock: lock,
              });
            } catch {
              /* lock is optional; the card itself is already issued */
            }
          }
          onDone(r.data.pin);
        } else haptic("error");
      }}
    >
      <h3 className="text-base font-semibold">Issue a {currency} virtual card</h3>
      <p className="mt-2 text-xs text-muted-foreground">
        The card settles against your {currency} account. No card network,
        issuer processor or real-world acquirer is connected.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {CARD_TYPES.map((t) => (
          <button
            type="button"
            key={t.id}
            onClick={() => {
              setType(t.id);
              if (!label) setLabel(t.label);
            }}
            className={`rounded-xl border p-3 text-left transition ${
              type === t.id
                ? "border-gold-500/50 bg-gold-500/5"
                : "border-border hover:bg-secondary"
            }`}
          >
            <p className="text-sm font-semibold">{t.label}</p>
            <p className="mt-1 text-2xs text-muted-foreground">{t.detail}</p>
          </button>
        ))}
      </div>
      <div className="mt-4">
        <Input
          label="Card name"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={meta?.label}
          maxLength={60}
        />
      </div>

      {type === "subscription" ? (
        <div className="mt-4">
          <Input
            label="Merchant to lock to"
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
            placeholder="e.g. NETFLIX"
            maxLength={60}
          />
          <p className="mt-2 text-2xs text-muted-foreground">
            This card will decline anywhere except that merchant. Leave it blank
            and you can add the lock later under Card controls.
          </p>
        </div>
      ) : null}

      {type === "travel" ? (
        <p className="mt-4 text-2xs text-muted-foreground">
          After issuing, add a travel notice from the card so a merchant lock or
          an unfamiliar location does not decline it abroad.
        </p>
      ) : null}
      <div className="mt-4 flex gap-2">
        <Button type="submit" loading={busy}>
          Issue card
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/* ── Controls ──────────────────────────────────────────────────────────── */
function CardControls({ card }) {
  const { execute, busy } = useAction();
  const haptic = useHaptics();
  const [limit, setLimit] = useState(
    card.spend_limit ? String(card.spend_limit) : "",
  );
  const [merchant, setMerchant] = useState(card.merchant_lock || "");
  const locked = card.status === "closed" || card.status === "expired";

  const toggle = (patch, message) => {
    haptic("tap");
    return execute("aub_card_set_controls", { p_card: card.id, ...patch }, message);
  };

  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold">Card controls</h3>
        <Badge tone={statusTone(card.status)}>{statusLabel(card.status)}</Badge>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        A frozen card declines immediately and can be reactivated at any time.
        Every change is written to your security log.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {card.status === "active" ? (
          <Button
            size="sm"
            variant="outline"
            disabled={locked || busy}
            onClick={() => {
              haptic("heavy");
              execute(
                "aub_card_set_status",
                { p_card: card.id, p_status: "frozen" },
                "Card frozen",
              );
            }}
          >
            <Snowflake className="h-3.5 w-3.5" />
            Freeze
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={locked || busy}
            onClick={() => {
              haptic("success");
              execute(
                "aub_card_set_status",
                { p_card: card.id, p_status: "active" },
                "Card reactivated",
              );
            }}
          >
            <Unlock className="h-3.5 w-3.5" />
            Reactivate
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          disabled={locked || busy}
          onClick={() =>
            execute(
              "aub_card_set_status",
              { p_card: card.id, p_status: "blocked" },
              "Card blocked",
            )
          }
        >
          <Lock className="h-3.5 w-3.5" />
          Block
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={locked || busy}
          onClick={() =>
            execute(
              "aub_card_set_status",
              { p_card: card.id, p_status: "closed" },
              "Card closed",
            )
          }
        >
          <Trash2 className="h-3.5 w-3.5" />
          Close
        </Button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {[
          ["Online payments", card.online_enabled, "online"],
          ["ATM withdrawal", card.atm_enabled, "atm"],
          ["Contactless", card.contactless_enabled, "contactless"],
        ].map(([labelText, on, key]) => (
          <label
            key={key}
            className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-border p-3"
          >
            <span className="text-xs font-semibold">{labelText}</span>
            <input
              type="checkbox"
              className="h-4 w-4 accent-[hsl(var(--primary))]"
              checked={on}
              disabled={locked || busy}
              onChange={(e) =>
                toggle(
                  {
                    p_online: key === "online" ? e.target.checked : null,
                    p_atm: key === "atm" ? e.target.checked : null,
                    p_contactless:
                      key === "contactless" ? e.target.checked : null,
                  },
                  "Card controls updated",
                )
              }
            />
          </label>
        ))}
      </div>

      <form
        className="mt-5 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          toggle(
            {
              p_limit: limit ? Number(limit) : null,
              p_merchant_lock: merchant ? merchant : null,
            },
            "Spending limits updated",
          );
        }}
      >
        <Input
          label={`Per-transaction & monthly limit (${card.currency})`}
          type="number"
          min="0.01"
          max="10000000"
          step="0.01"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
          placeholder="No limit"
          disabled={locked}
        />
        <Input
          label="Lock to one merchant (optional)"
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
          placeholder="Kumasi Market"
          maxLength={60}
          disabled={locked}
        />
        <Button type="submit" variant="outline" disabled={locked || busy}>
          <LockOpen className="h-3.5 w-3.5" />
          Apply
        </Button>
      </form>
      {card.merchant_lock ? (
        <p className="mt-3 text-2xs text-muted-foreground">
          This card only works at{" "}
          <strong className="text-foreground">{card.merchant_lock}</strong>.
        </p>
      ) : null}

      <TravelNotice card={card} />
    </section>
  );
}

/* Destination context for a declared travel notice.
   Purely informative: it turns the place the customer typed into the facts
   they actually want while away — which country and city it resolved to, what
   the local currency is, and what the weather is doing. All three lookups are
   optional and the notice itself is stored server-side, so this renders
   nothing at all when no source answers.                                   */
function DestinationBrief({ destination }) {
  // The brief is tagged with the destination it belongs to and compared during
  // render, so switching destinations never needs a setState inside the effect.
  const [state, setState] = useState({ for: null, brief: null });

  useEffect(() => {
    let alive = true;
    const place = String(destination || "").trim();
    if (place.length < 2) return undefined;
    placeLookup(place).then(async (found) => {
      if (!alive || !found) return;
      const [sky, info] = await Promise.all([
        found.latitude && found.longitude
          ? weather(found.latitude, found.longitude)
          : null,
        found.countryCode ? countryInfo(found.countryCode) : null,
      ]);
      if (alive) setState({ for: place, brief: { place: found, sky, info } });
    });
    return () => {
      alive = false;
    };
  }, [destination]);

  const place = String(destination || "").trim();
  if (place.length < 2 || state.for !== place) return null;
  const { place: resolved, sky, info } = state.brief;

  return (
    <dl className="mt-3 grid gap-2 sm:grid-cols-3">
      <div className="rounded-xl border border-border px-3 py-2">
        <dt className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          Resolved to
        </dt>
        <dd className="mt-1 text-xs font-semibold">
          {info?.emoji ? `${info.emoji} ` : ""}
          {resolved.country || resolved.name}
          {resolved.country && resolved.name && resolved.country !== resolved.name
            ? ` · ${resolved.name}`
            : ""}
        </dd>
      </div>
      <div className="rounded-xl border border-border px-3 py-2">
        <dt className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          Local currency
        </dt>
        <dd className="mt-1 text-xs font-semibold">
          {info?.currency || "—"}
          {info?.languages?.length ? (
            <span className="ml-1 font-normal text-muted-foreground">
              · {info.languages.slice(0, 2).join(", ")}
            </span>
          ) : null}
        </dd>
      </div>
      <div className="rounded-xl border border-border px-3 py-2">
        <dt className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          There now
        </dt>
        <dd className="mt-1 text-xs font-semibold">
          {sky && Number.isFinite(sky.temperature)
            ? `${sky.temperature.toFixed(0)}°C`
            : "—"}
          {sky && Number.isFinite(sky.windSpeed) ? (
            <span className="ml-1 font-normal text-muted-foreground">
              · wind {sky.windSpeed.toFixed(0)} km/h
            </span>
          ) : null}
        </dd>
      </div>
    </dl>
  );
}

/* ── Travel notice ─────────────────────────────────────────────────────── */
/* A declared window during which this card is expected to be used away from
   home. Its one real effect is to lift the merchant lock for that window: a
   customer travelling with a card pinned to one descriptor would be declined
   everywhere, which is the failure a travel notice exists to prevent. Every
   other control, including the spending limits, still applies. */
function TravelNotice({ card }) {
  const haptic = useHaptics();
  const { data: snapshot } = useSnapshot();
  const notices = (snapshot?.card_travel || []).filter(
    (n) => n.card_id === card.id,
  );
  const live = notices.find((n) => n.active) || null;

  const [destination, setDestination] = useState("");
  const [starts, setStarts] = useState(() => new Date().toISOString().slice(0, 10));
  const [ends, setEnds] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await rpc("aub_card_travel_set", {
        p_card: card.id,
        p_destination: destination,
        p_starts: starts,
        p_ends: ends,
        p_note: note,
      });
      setDestination("");
      setNote("");
      haptic("success");
    } catch (e) {
      setError(friendlyError(e));
      haptic("error");
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setBusy(true);
    setError("");
    try {
      await rpc("aub_card_travel_clear", { p_card: card.id });
      haptic("success");
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const locked = card.status === "closed" || card.status === "expired";

  return (
    <div className="mt-5 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="flex items-center gap-2 text-sm font-semibold">
          <Plane className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          Travel notice
        </h4>
        {live ? <Badge tone="success">Active now</Badge> : null}
      </div>

      {live ? <DestinationBrief destination={live.destination} /> : null}

      {live ? (
        <div className="mt-3 rounded-xl border border-emerald-300/50 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          <p className="font-medium">
            Declared for {live.destination}, {live.starts_on} to {live.ends_on}.
          </p>
          <p className="mt-1">
            {card.merchant_lock
              ? `The lock to ${card.merchant_lock} is lifted for this window. Your spending limits still apply.`
              : "Purchases during this window are labelled as travel in your notifications."}
          </p>
          <Button
            size="sm"
            variant="ghost"
            className="mt-2"
            disabled={busy}
            onClick={clear}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            End travel notice
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          Tell AAUB before you travel. A notice lifts this card&rsquo;s merchant
          lock for the dates you give, so a card pinned to one merchant still
          works abroad. Limits and freezes are unaffected.
        </p>
      )}

      {error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}

      {!live ? (
        <form
          className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_auto_auto_auto]"
          onSubmit={submit}
        >
          <Input
            label="Destination"
            value={destination}
            maxLength={60}
            required
            disabled={locked || busy}
            placeholder="Lagos, Nigeria"
            onChange={(e) => setDestination(e.target.value)}
          />
          <Input
            label="From"
            type="date"
            value={starts}
            max={ends}
            required
            disabled={locked || busy}
            onChange={(e) => setStarts(e.target.value)}
            containerClassName="w-36"
          />
          <Input
            label="To"
            type="date"
            value={ends}
            min={starts}
            required
            disabled={locked || busy}
            onChange={(e) => setEnds(e.target.value)}
            containerClassName="w-36"
          />
          <Button type="submit" variant="outline" disabled={locked || busy || destination.trim().length < 2}>
            <PlaneLanding className="h-3.5 w-3.5" aria-hidden="true" />
            Add notice
          </Button>
        </form>
      ) : null}

      {notices.length > 1 ? (
        <p className="mt-2 text-2xs text-muted-foreground">
          {notices.length - 1} earlier notice{notices.length - 1 === 1 ? "" : "s"} on this card.
        </p>
      ) : null}
    </div>
  );
}

/* ── Spend ─────────────────────────────────────────────────────────────── */
function CardSpend({ card, capabilities }) {
  const { execute, busy } = useAction();
  const haptic = useHaptics();
  const [amount, setAmount] = useState("");
  const [merchant, setMerchant] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const allowed = canSpend(card);

  return (
    <section className={panel}>
      <h3 className="text-base font-semibold">Make a purchase</h3>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Purchases settle inside AAUB against your {card.currency} account. No
        external card network is contacted, so a declined attempt is recorded
        rather than sent anywhere.
      </p>
      <form
        className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await execute(
            "aub_card_spend",
            {
              p_card: card.id,
              p_amount: Number(amount),
              p_merchant: merchantDescriptor(merchant),
              p_key: key,
            },
            "Purchase settled",
          );
          if (r.ok) {
            haptic("success");
            setAmount("");
            setKey(crypto.randomUUID());
          } else haptic("error");
        }}
      >
        <Input
          label={`Amount (${card.currency})`}
          type="number"
          min="0.01"
          step="0.01"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={!allowed || busy}
        />
        <Input
          label="Merchant"
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
          placeholder="Kumasi Market"
          maxLength={60}
          disabled={!allowed || busy}
        />
        <Button type="submit" disabled={!allowed || busy}>
          Pay
        </Button>
      </form>
      {!allowed ? (
        <p className="mt-3 text-2xs text-warning">
          This card is {statusLabel(card.status).toLowerCase()}, so it cannot
          authorise a purchase.
        </p>
      ) : null}
      {capabilities?.largeTransferThreshold ? (
        <p className="mt-3 text-2xs text-muted-foreground">
          Purchases above{" "}
          {money(capabilities.largeTransferThreshold, card.currency)} are
          flagged for owner review.
        </p>
      ) : null}
    </section>
  );
}

/* ── Secrets: PIN + biometric reveal ───────────────────────────────────── */
function CardSecrets({ card, capabilities, holder }) {
  const { execute, busy } = useAction();
  const haptic = useHaptics();
  const [pin, setPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [mode, setMode] = useState("reveal"); // reveal | change | reset
  const [stepUp, setStepUp] = useState(false);
  const [pan, setPan] = useState(null);
  // aub_card_reveal returns the CVV alongside the PAN. It used to be dropped
  // on the floor here, which left a generated card with no visible CVV — the
  // number a merchant asks for first.
  const [cvv, setCvv] = useState(null);
  const [error, setError] = useState("");
  // "required" once the server refuses a PIN reset without an aal2 assertion.
  const [pinStepUp, setPinStepUp] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [pinStepUpFactor, setPinStepUpFactor] = useState(null);
  const [pinStepUpCode, setPinStepUpCode] = useState("");
  const needsBiometric = Boolean(capabilities?.biometricsForCards);

  const reveal = async (pinValue) => {
    setError("");
    try {
      const data = await rpc("aub_card_reveal", {
        p_card: card.id,
        p_pin: pinValue,
      });
      if (data?.ok === false) {
        setError(data.message);
        haptic("error");
        return;
      }
      setPan(data.pan);
      setCvv(data.cvv);
      haptic("success");
    } catch (e) {
      setError(friendlyError(e));
      haptic("error");
    }
  };

  const startReveal = async () => {
    clearStepUp();
    if (needsBiometric) {
      const gate = await requireStepUp("revealing card details");
      if (!gate.ok) {
        setError(gate.error);
        return;
      }
    }
    setStepUp(true);
  };

  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold">Card details & PIN</h3>
        <div className="flex gap-1">
          {[
            ["reveal", "View number"],
            ["change", "Change PIN"],
            ["reset", "Forgot PIN"],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setMode(id);
                setPan(null);
                setCvv(null);
                setError("");
                setStepUp(false);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-2xs font-semibold ${
                mode === id
                  ? "bg-navy-800 text-white"
                  : "text-muted-foreground hover:bg-secondary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {pan ? (
        <div className="mt-4">
          <VirtualCard card={card} pan={pan} cvv={cvv} revealed holder={holder} />
          <p className="mt-3 text-2xs text-muted-foreground">
            Shown once and cleared when you leave this page. Every reveal is
            written to your security log.
          </p>
          <Button
            className="mt-3"
            size="sm"
            variant="outline"
            onClick={() => {
              setPan(null);
              setCvv(null);
            }}
          >
            Hide again
          </Button>
        </div>
      ) : stepUp ? (
        <div className="mt-4">
          <BiometricGate
            actionLabel="revealing this card's number"
            autoStart={false}
            onVerified={() => reveal(pin)}
            onCancel={() => setStepUp(false)}
          />
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          The card number, CVV and PIN are stored encrypted in a private schema.
          They are released only after your card PIN and a biometric
          confirmation.
        </p>
      )}

      {mode === "reveal" && !pan && !stepUp ? (
        <form
          className="mt-4 flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            await startReveal();
          }}
        >
          <Input
            label="Card PIN"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            required
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            containerClassName="w-32"
          />
          <Button type="submit" disabled={busy || pin.length !== 4}>
            <Fingerprint className="h-3.5 w-3.5" />
            {needsBiometric ? "Confirm with biometrics" : "Reveal details"}
          </Button>
        </form>
      ) : null}

      {mode === "change" ? (
        <form
          className="mt-4 flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await execute(
              "aub_card_set_pin",
              { p_card: card.id, p_current: pin, p_new: newPin },
              "Card PIN updated",
            );
            if (r.ok) {
              setPin("");
              setNewPin("");
              haptic("success");
            } else haptic("error");
          }}
        >
          <Input
            label="Current PIN"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            required
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            containerClassName="w-32"
          />
          <Input
            label="New PIN"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            required
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
            containerClassName="w-32"
          />
          <Button
            type="submit"
            disabled={busy || pin.length !== 4 || newPin.length !== 4}
          >
            Update PIN
          </Button>
        </form>
      ) : null}

      {mode === "reset" ? (
        <form
          className="mt-4 flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setPinStepUp("");
            const gate = await requireStepUp("resetting this card's PIN");
            if (!gate.ok) {
              setError(gate.error);
              return;
            }
            const r = await execute(
              "aub_card_reset_pin",
              { p_card: card.id, p_new: newPin },
              "Card PIN reset",
            );
            if (r.ok) {
              setNewPin("");
              haptic("success");
              return;
            }
            // The server, not the browser, decides whether this session is
            // trusted for a PIN reset. When it refuses, offer the authenticator
            // path rather than a dead end.
            if (/STEP_UP_REQUIRED/.test(r.error?.message || "")) {
              try {
                const { verified } = await listFactors();
                if (verified.length) {
                  setPinStepUpFactor(verified[0].id);
                  setPinStepUp("required");
                } else {
                  setPinStepUp("none");
                }
              } catch {
                setPinStepUp("none");
              }
              haptic("error");
              return;
            }
            haptic("error");
          }}
        >
          <Input
            label="New PIN"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            required
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
            containerClassName="w-32"
          />
          <Button type="submit" disabled={busy || newPin.length !== 4}>
            <Fingerprint className="h-3.5 w-3.5" />
            Reset with biometrics
          </Button>
        </form>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {pinStepUp === "required" ? (
        <form
          className="mt-4 rounded-lg border border-border bg-muted/40 p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            setConfirming(true);
            try {
              const upgraded = await confirmAuthenticator(pinStepUpFactor, pinStepUpCode);
              if (!upgraded) {
                setError(
                  "The code was accepted but this session is still not confirmed. Sign out and back in, then try again.",
                );
                return;
              }
              const r = await execute(
                "aub_card_reset_pin",
                { p_card: card.id, p_new: newPin },
                "Card PIN reset",
              );
              if (r.ok) {
                setNewPin("");
                setPinStepUp("");
                haptic("success");
              } else haptic("error");
            } catch {
              setError(
                "That code was not accepted. Use the current six digits from your authenticator app.",
              );
              haptic("error");
            } finally {
              setConfirming(false);
            }
          }}
        >
          <p className="flex items-start gap-2 text-xs text-foreground">
            <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            AAUB requires a second factor before a card PIN can change. Enter the
            current six digits from your authenticator app.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <Input
              label="Authenticator code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={pinStepUpCode}
              onChange={(e) => setPinStepUpCode(normaliseCode(e.target.value))}
              containerClassName="w-40"
            />
            <Button type="submit" disabled={confirming || pinStepUpCode.length !== 6}>
              Confirm and reset
            </Button>
          </div>
        </form>
      ) : null}

      {pinStepUp === "none" ? (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs text-foreground">
          <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          This session has no second factor, so the PIN cannot be changed here.
          Set up an authenticator app or a passkey in{" "}
          <Link to="/dashboard/security" className="underline">
            Security
          </Link>
          , then come back.
        </p>
      ) : null}

      <p className="mt-4 text-[10px] leading-relaxed text-muted-foreground">
        {hasFreshStepUp()
          ? "A biometric confirmation is active for this tab."
          : "No biometric confirmation is active."}{" "}
        <Link to="/dashboard/security" className="underline">
          Manage passkeys
        </Link>
      </p>
    </section>
  );
}
