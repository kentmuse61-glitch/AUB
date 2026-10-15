import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  applyTrainingAction,
  assertTrainingBook,
  emptyTrainingBook,
} from "./ledger.js";

const fresh = () => ({
  GHS: emptyTrainingBook("GHS"),
  USD: emptyTrainingBook("USD"),
});
function normalize(book, currency) {
  const next = structuredClone(book);
  next.currency = currency;
  for (const key of ["deposits", "withdrawals", "entries", "audit"])
    for (const row of next[key] || []) row.currency = currency;
  assertTrainingBook(next);
  return next;
}
export function migrateEvaluation(saved) {
  if (saved?.books) {
    const books = {
      GHS: normalize(saved.books.GHS, "GHS"),
      USD: normalize(saved.books.USD, "USD"),
    };
    return {
      books,
      currency: ["GHS", "USD"].includes(saved.currency)
        ? saved.currency
        : "GHS",
    };
  }
  if (saved?.book) {
    const books = fresh();
    books.GHS = normalize(saved.book, "GHS");
    books.USD.customers = books.GHS.customers.map((c) => ({
      ...c,
      balanceCents: 0,
      heldCents: 0,
    }));
    // Existing practice records were explicitly GHS test figures; USD starts zero.
    return { books, currency: "GHS" };
  }
  return { books: fresh(), currency: "GHS" };
}
export const useTraining = create(
  persist(
    (set, get) => ({
      books: fresh(),
      currency: "GHS",
      actor: { role: "staff", customerId: null },
      setCurrency: (currency) => {
        if (!["GHS", "USD"].includes(currency)) return;
        set({ currency });
      },
      setActor: (actor) => set({ actor }),
      run: (type, payload) => {
        try {
          const s = get();
          if (
            type === "deposit.record" &&
            Object.values(s.books).some((b) =>
              b.deposits.some(
                (d) =>
                  d.receipt ===
                  String(payload.receipt || "")
                    .trim()
                    .toUpperCase(),
              ),
            )
          )
            throw new Error(
              "That evaluation receipt already exists in a currency ledger.",
            );
          if (
            type === "withdrawal.settle" &&
            Object.values(s.books).some((b) =>
              b.withdrawals.some(
                (r) =>
                  r.settlement ===
                    String(payload.reference || "")
                      .trim()
                      .toUpperCase() && r.id !== payload.id,
              ),
            )
          )
            throw new Error("That settlement reference is already recorded.");
          const books = { ...s.books },
            data = { ...payload, currency: s.currency };
          if (type === "customer.create") {
            const id = crypto.randomUUID();
            for (const currency of ["GHS", "USD"])
              books[currency] = applyTrainingAction(
                books[currency],
                { type, payload: { ...data, id, currency } },
                s.actor,
              );
          } else if (type === "customer.decide") {
            for (const currency of ["GHS", "USD"])
              books[currency] = applyTrainingAction(
                books[currency],
                { type, payload: { ...data, currency } },
                s.actor,
              );
          } else
            books[s.currency] = applyTrainingAction(
              books[s.currency],
              { type, payload: data },
              s.actor,
            );
          set({ books });
          return { ok: true };
        } catch (error) {
          return { ok: false, error };
        }
      },
      reset: () =>
        set({
          books: fresh(),
          currency: "GHS",
          actor: { role: "staff", customerId: null },
        }),
    }),
    {
      name: "aub.staff-evaluation.v1",
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ books: s.books, currency: s.currency }),
      migrate: (saved) => migrateEvaluation(saved),
      merge: (saved, current) => {
        try {
          return { ...current, ...migrateEvaluation(saved) };
        } catch {
          return current;
        }
      },
    },
  ),
);
