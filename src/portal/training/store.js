import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  applyTrainingAction,
  assertTrainingBook,
  emptyTrainingBook,
} from "./ledger.js";

export const useTraining = create(
  persist(
    (set, get) => ({
      book: emptyTrainingBook(),
      actor: { role: "staff", customerId: null },
      setActor: (actor) => set({ actor }),
      run: (type, payload) => {
        try {
          const book = applyTrainingAction(
            get().book,
            { type, payload },
            get().actor,
          );
          set({ book });
          return { ok: true };
        } catch (error) {
          return { ok: false, error };
        }
      },
      reset: () =>
        set({
          book: emptyTrainingBook(),
          actor: { role: "staff", customerId: null },
        }),
    }),
    {
      name: "aub.staff-evaluation.v1",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ book: s.book }),
      merge: (saved, current) => {
        try {
          if (saved?.book) {
            assertTrainingBook(saved.book);
            return { ...current, book: saved.book };
          }
        } catch {
          /* never trust corrupted evaluation records */
        }
        return current;
      },
    },
  ),
);
