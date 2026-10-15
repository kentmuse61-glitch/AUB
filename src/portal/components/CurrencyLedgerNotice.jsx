export default function CurrencyLedgerNotice({ ready }) {
  if (ready) return null;
  return (
    <div
      role="status"
      className="mb-5 rounded-2xl border border-gold-500/35 bg-gold-500/5 p-4"
    >
      <h2 className="text-sm font-semibold">GHS / USD ledger setup required</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Sign-in and account permissions still work. The currency-aware database
        update must be applied before new balances or monetary operations are
        available. Existing unit records are preserved and are not relabelled as
        cedis or dollars.
      </p>
      <p className="mt-2 break-words text-[10px] text-muted-foreground">
        Owner: run supabase/migrations/202610140002_ghs_usd.sql in the same
        project's SQL Editor. New GHS and USD accounts start at zero; no
        currency conversion or real payment is activated.
      </p>
    </div>
  );
}
