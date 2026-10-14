import { create } from "zustand";
import { persist } from "zustand/middleware";
import { supabase } from "./supabase.js";

// No persisted customer, role, wallet, password or session state.
export const useSession = create((set) => ({
  user: null,
  profile: null,
  ready: !supabase,
  loading: false,
  error: "",
  aal: "aal1",
  set: (patch) => set(patch),
}));
export const usePreferences = create(
  persist(
    (set) => ({
      theme: "light",
      toggleTheme: () =>
        set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })),
    }),
    { name: "aub.preferences" },
  ),
);

export function removeLegacyState() {
  // Retire all old browser-only financial and authentication records. They must
  // not be migrated into the trusted database or grant staff permission.
  for (const key of ["aub.auth", "aub.admin", "aub.bank", "aub.user", "aub.tx"])
    localStorage.removeItem(key);
}
