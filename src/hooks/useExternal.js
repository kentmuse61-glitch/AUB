import { useEffect, useState } from "react";
import {
  fxRate,
  sessionLocation,
  sessionNetwork,
  sessionRisk,
} from "../portal/lib/external.js";

/* Hooks over the external reference-data module.
   Every one of these is advisory: they start empty, fill in if a public source
   answers, and stay empty if it does not. No consumer may render an error
   state for them, because a dead third party is not the customer's problem —
   the ledger already has everything it needs.                              */

/**
 * Live indicative rate for a pair, or null when no source answers.
 * The caller keeps using currency.js's static FX_RATES as the floor, so a
 * failure here changes nothing except that the number stops being fresh.
 */
export function useLiveRate(from, to) {
  const [state, setState] = useState({ pair: null, value: null });
  useEffect(() => {
    let alive = true;
    if (!from || !to || from === to) return undefined;
    fxRate(from, to).then((r) => {
      if (alive) setState({ pair: `${from}/${to}`, value: r });
    });
    return () => {
      alive = false;
    };
  }, [from, to]);
  // A rate that belongs to a different pair is stale by definition. Comparing
  // during render avoids clearing state from inside the effect, which would
  // cascade an extra render every time the currency tab changes.
  return state.pair === `${from}/${to}` ? state.value : null;
}

/**
 * Where and how the current session arrived. Three independent sources, each
 * optional; `ready` is true once they have all settled so a panel can stop
 * showing a skeleton.
 */
export function useSessionContext() {
  const [location, setLocation] = useState(null);
  const [network, setNetwork] = useState(null);
  const [risk, setRisk] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([sessionLocation(), sessionNetwork(), sessionRisk()]).then(
      ([l, n, r]) => {
        if (!alive) return;
        setLocation(l.status === "fulfilled" ? l.value : null);
        setNetwork(n.status === "fulfilled" ? n.value : null);
        setRisk(r.status === "fulfilled" ? r.value : null);
        setReady(true);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  return { location, network, risk, ready };
}
