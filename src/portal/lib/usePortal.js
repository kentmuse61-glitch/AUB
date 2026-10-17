import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase, health, rpc, friendlyError } from "./supabase.js";
import { useSession } from "./session.js";

export function useConnection() {
  return useQuery({
    queryKey: ["connection"],
    queryFn: health,
    staleTime: 60_000,
    retry: false,
  });
}
/**
 * Feature gates driven by the live schema version, so a deployment never
 * advertises cards or biometrics the database cannot yet honour.
 *   v1 = legacy unit wallets   v2 = GHS/USD ledger
 *   v3 = virtual cards + passkeys
 */
export function useCapabilities() {
  const connection = useConnection();
  const data = connection.data;
  return {
    ...connection,
    connected: Boolean(data?.connected),
    currencyReady: Boolean(data?.currency_ready),
    cardsReady: Boolean(data?.cards_ready),
    biometricsReady: Boolean(data?.biometrics_ready),
    biometricsForCards: Boolean(data?.biometrics_for_cards),
    largeTransferThreshold: Number(data?.large_transfer_threshold || 0),
    schemaVersion: Number(data?.schema_version || 0),
  };
}
export function SessionManager() {
  const client = useQueryClient();
  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    let generation = 0;
    const load = async (session) => {
      if (!active) return;
      const current = ++generation;
      client.removeQueries({
        predicate: (q) => q.queryKey[0] !== "connection",
      });
      const set = useSession.getState().set;
      set({
        user: session?.user || null,
        profile: null,
        ready: !session,
        loading: Boolean(session),
        error: "",
        aal: "aal1",
      });
      if (!session) return;
      try {
        const [{ data, error }, assurance] = await Promise.all([
          supabase
            .from("aub_profiles")
            .select("*")
            .eq("id", session.user.id)
            .single(),
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        ]);
        if (error) throw error;
        if (active && current === generation)
          set({
            profile: data,
            ready: true,
            loading: false,
            aal: assurance.data?.currentLevel || "aal1",
          });
      } catch (error) {
        if (active && current === generation)
          set({ error: friendlyError(error), ready: true, loading: false });
      }
    };
    supabase.auth
      .getSession()
      .then(({ data }) => load(data.session))
      .catch(() => {
        if (active)
          useSession
            .getState()
            .set({
              user: null,
              profile: null,
              ready: true,
              loading: false,
              error:
                "Your session could not be restored. Please sign in again.",
            });
      });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Never await other auth methods within the SDK's auth event lock.
      setTimeout(() => load(session), 0);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [client]);
  const userId = useSession((s) => s.user?.id);
  useEffect(() => {
    if (!userId || !supabase) return undefined;
    let last = Date.now();
    const touch = () => {
      last = Date.now();
    };
    for (const event of ["pointerdown", "keydown", "wheel", "touchstart"])
      window.addEventListener(event, touch, { passive: true });
    const timer = setInterval(() => {
      if (Date.now() - last >= 300000) {
        clearInterval(timer);
        useSession
          .getState()
          .set({ user: null, profile: null, ready: true, aal: "aal1" });
        client.removeQueries({
          predicate: (q) => q.queryKey[0] !== "connection",
        });
        supabase.auth.signOut({ scope: "local" });
        toast.info("Session ended after five minutes of inactivity");
      }
    }, 1000);
    return () => {
      clearInterval(timer);
      for (const event of ["pointerdown", "keydown", "wheel", "touchstart"])
        window.removeEventListener(event, touch);
    };
  }, [userId, client]);
  return null;
}
export function useSnapshot(owner = false) {
  const id = useSession((s) => s.user?.id);
  const aal = useSession((s) => s.aal);
  const connection = useConnection();
  const ready = Boolean(connection.data?.currency_ready);
  return useQuery({
    queryKey: [owner ? "owner" : "customer", id, aal, ready],
    queryFn: async () => {
      if (ready)
        return rpc(
          owner
            ? "aub_currency_admin_snapshot"
            : "aub_currency_customer_snapshot",
        );
      const legacy = await rpc(
        owner ? "aub_admin_snapshot" : "aub_customer_snapshot",
      );
      // Keep profile/support/approval available, but do not label old units GHS/USD.
      return {
        ...legacy,
        currency_ready: false,
        wallet: null,
        wallets: [],
        transactions: [],
        requests: [],
        advances: [],
        legacy_records_preserved: true,
      };
    },
    enabled: Boolean(id) && !connection.isPending && (!owner || aal === "aal2"),
    retry: false,
    refetchInterval: 30000,
  });
}
export function useAction() {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: async ({ name, args }) => {
      if (name.startsWith("aub_money_")) {
        const state = await health();
        if (!state.currency_ready)
          throw new Error(
            "Apply the GHS/USD currency database update before monetary operations. Legacy unit balances are preserved, not converted.",
          );
      }
      return rpc(name, args);
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["customer"] });
      client.invalidateQueries({ queryKey: ["owner"] });
      client.invalidateQueries({ queryKey: ["connection"] });
      client.invalidateQueries({ queryKey: ["messages"] });
    },
    onError: (error) =>
      toast.error("Action not completed", { description: error.message }),
  });
  const execute = async (name, args, message = "Saved") => {
    try {
      const data = await mutation.mutateAsync({ name, args });
      // Card RPCs return an explicit ok:false envelope for business declines
      // (frozen card, over limit, merchant lock). Those are NOT successes, and
      // must not toast a confirmation or post to the ledger.
      if (data && typeof data === "object" && data.ok === false) {
        const reason = data.message || data.error || "Action not completed";
        toast.error("Not completed", { description: reason });
        return { ok: false, error: new Error(reason), data };
      }
      toast.success(message);
      return { ok: true, data };
    } catch (error) {
      return { ok: false, error };
    }
  };
  return { execute, busy: mutation.isPending };
}
