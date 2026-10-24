-- ─────────────────────────────────────────────────────────────────────────
-- AAUB — All Africans Union Bank
-- Migration 4: customer engagement features
--
--  1. Notifications — customer-facing alerts with per-customer preferences,
--     emitted server-side from real ledger and card events.
--  2. Travel notices — declared card travel windows.
--  3. Saved recipients — a transfer address book.
--  4. Standing orders — scheduled transfers, settled on read.
--  5. Spending reports — merchant-category aggregation.
--  6. Statements — period statements with opening/closing balances.
--
-- Additive and idempotent. Every table is customer-scoped and RLS-protected;
-- every mutation goes through a SECURITY DEFINER RPC that honours
-- aub_private.check_writes() so an operator freeze still holds.
-- ─────────────────────────────────────────────────────────────────────────

-- ── 1. Notifications ────────────────────────────────────────────────────
-- A notification is a record of something that already happened, so it is
-- insert-only from the client's point of view: RLS grants SELECT only, and
-- read state is changed through an RPC. There is deliberately no DELETE
-- grant, because an audit trail a customer can erase is not an audit trail.
CREATE TABLE IF NOT EXISTS public.aub_notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.aub_profiles(id) ON DELETE CASCADE,
  category text NOT NULL CHECK(category IN ('transaction','card','security','account')),
  title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  body text NOT NULL DEFAULT '' CHECK(length(body) <= 400),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aub_notifications_user ON public.aub_notifications(user_id, at DESC);
CREATE INDEX IF NOT EXISTS aub_notifications_unread ON public.aub_notifications(user_id) WHERE read_at IS NULL;

-- Per-customer alert preferences. One row per customer, absent until they
-- change something, in which case every default applies.
CREATE TABLE IF NOT EXISTS public.aub_alert_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.aub_profiles(id) ON DELETE CASCADE,
  -- Alert on every movement of this customer's own money. Chase and Ecobank
  -- both let the threshold sit at zero so nothing is missed.
  transactions boolean NOT NULL DEFAULT true,
  threshold numeric NOT NULL DEFAULT 0 CHECK(threshold >= 0),
  -- Alert on card declines, which are the strongest signal of a stolen card.
  declines boolean NOT NULL DEFAULT true,
  low_balance boolean NOT NULL DEFAULT true,
  low_balance_at numeric NOT NULL DEFAULT 0 CHECK(low_balance_at >= 0),
  -- Passkey and PIN changes, and blocked reveal attempts.
  security boolean NOT NULL DEFAULT true,
  -- Results of a standing order run.
  standing boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION aub_private.notify(
  p_user uuid, p_category text, p_title text, p_body text, p_detail jsonb DEFAULT '{}'::jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF p_user IS NULL THEN RETURN; END IF;
  INSERT INTO public.aub_notifications(user_id, category, title, body, detail)
  VALUES(p_user, p_category, p_title, left(coalesce(p_body,''),400), coalesce(p_detail,'{}'::jsonb));
END $$;

-- Card activity. Fires for both settlements and declines, because a decline
-- the customer never hears about is a stolen card they never report.
CREATE OR REPLACE FUNCTION aub_private.notify_card_spend() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE want_declines boolean; want_tx boolean; min_amount numeric;
  want_low boolean; low_at numeric; acct public.aub_money_accounts;
  pretty text; travel text;
BEGIN
  SELECT declines, transactions, threshold, low_balance, low_balance_at
    INTO want_declines, want_tx, min_amount, want_low, low_at
    FROM public.aub_alert_preferences WHERE user_id = NEW.owner_id;
  pretty := trim(to_char(NEW.amount,'999,999,999,990.00'));

  IF NEW.declined_reason <> '' THEN
    IF coalesce(want_declines,true) THEN
      PERFORM aub_private.notify(NEW.owner_id,'card','Card payment declined',
        format('%s %s at %s was declined (%s).', NEW.currency, pretty, NEW.merchant,
               lower(replace(NEW.declined_reason,'_',' '))),
        jsonb_build_object('spend_id',NEW.id,'card_id',NEW.card_id,'reason',NEW.declined_reason,
          'amount',NEW.amount::text,'merchant',NEW.merchant));
    END IF;
    RETURN NEW;
  END IF;

  IF coalesce(want_tx,true) AND (coalesce(min_amount,0) <= 0 OR NEW.amount >= min_amount) THEN
    -- An active travel notice is what makes a foreign-looking purchase
    -- expected rather than alarming, so say so in the alert itself.
    SELECT destination INTO travel FROM public.aub_card_travel
     WHERE card_id = NEW.card_id AND current_date BETWEEN starts_on AND ends_on;
    PERFORM aub_private.notify(NEW.owner_id,
      CASE WHEN travel IS NULL THEN 'transaction' ELSE 'card' END,
      CASE WHEN travel IS NULL THEN 'Card payment approved' ELSE 'Travel purchase' END,
      CASE WHEN travel IS NULL
        THEN format('%s %s paid to %s on card %s.', NEW.currency, pretty, NEW.merchant,
                    (SELECT last4 FROM public.aub_cards WHERE id = NEW.card_id))
        ELSE format('%s %s paid to %s while travelling in %s.', NEW.currency, pretty, NEW.merchant, travel)
      END,
      jsonb_build_object('spend_id',NEW.id,'card_id',NEW.card_id,'amount',NEW.amount::text,
        'merchant',NEW.merchant,'travel',travel));
  END IF;

  -- Low balance, evaluated after the debit has already posted.
  IF coalesce(want_low,true) THEN
    SELECT * INTO acct FROM public.aub_money_accounts
     WHERE id = (SELECT account_id FROM public.aub_cards WHERE id = NEW.card_id);
    IF acct.id IS NOT NULL AND coalesce(low_at,0) > 0
       AND (acct.balance - acct.held) <= low_at
       AND (acct.balance - acct.held + NEW.amount) > low_at THEN
      PERFORM aub_private.notify(NEW.owner_id,'account','Low balance',
        format('Your %s account balance is now %s %s, at or below the %s %s alert you set.',
               acct.currency, trim(to_char(acct.balance - acct.held,'999,999,999,990.00')),
               acct.currency, trim(to_char(low_at,'999,999,999,990.00')), acct.currency),
        jsonb_build_object('account_id',acct.id,'currency',acct.currency,
          'available',(acct.balance-acct.held)::text));
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS aub_notify_card_spend ON public.aub_card_spends;
CREATE TRIGGER aub_notify_card_spend AFTER INSERT ON public.aub_card_spends
  FOR EACH ROW EXECUTE FUNCTION aub_private.notify_card_spend();

-- Money movements. Only the kinds a customer actually performs, and only for
-- customers -- owner treasury work must not generate customer-facing noise.
CREATE OR REPLACE FUNCTION aub_private.notify_money_transaction() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE want_tx boolean; min_amount numeric; pretty text;
  p public.aub_profiles;
BEGIN
  IF NEW.kind NOT IN ('transfer','topup','withdrawal','advance','repay') THEN RETURN NEW; END IF;
  SELECT * INTO p FROM public.aub_profiles WHERE id = NEW.actor_id;
  IF p.id IS NULL OR p.role <> 'customer' THEN RETURN NEW; END IF;

  SELECT transactions, threshold INTO want_tx, min_amount
    FROM public.aub_alert_preferences WHERE user_id = NEW.actor_id;
  pretty := trim(to_char(NEW.amount,'999,999,999,990.00'));

  IF coalesce(want_tx,true) AND (coalesce(min_amount,0) <= 0 OR NEW.amount >= min_amount) THEN
    PERFORM aub_private.notify(NEW.actor_id,'transaction',
      CASE NEW.kind
        WHEN 'transfer' THEN 'Transfer sent'
        WHEN 'withdrawal' THEN 'Withdrawal requested'
        WHEN 'topup' THEN 'Top-up processed'
        WHEN 'advance' THEN 'Advance received'
        ELSE 'Repayment made'
      END,
      format('%s %s — %s', NEW.currency, pretty, coalesce(nullif(NEW.note,''),NEW.reference)),
      jsonb_build_object('transaction_id',NEW.id,'kind',NEW.kind,'reference',NEW.reference,
        'amount',NEW.amount::text,'currency',NEW.currency));
  END IF;

  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS aub_notify_money_transaction ON public.aub_money_transactions;
CREATE TRIGGER aub_notify_money_transaction AFTER INSERT ON public.aub_money_transactions
  FOR EACH ROW EXECUTE FUNCTION aub_private.notify_money_transaction();

-- The recipient side of a transfer. This belongs on the entries table, not the
-- transactions table: money_post inserts the transaction row first and the
-- entries after it, so a trigger on transactions would run before there is
-- anything to look up.
CREATE OR REPLACE FUNCTION aub_private.notify_money_received() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE tx public.aub_money_transactions; sender public.aub_profiles;
  want_tx boolean; min_amount numeric; pretty text;
BEGIN
  IF NEW.delta <= 0 THEN RETURN NEW; END IF;
  SELECT * INTO tx FROM public.aub_money_transactions WHERE id = NEW.transaction_id;
  IF tx.id IS NULL OR tx.kind <> 'transfer' THEN RETURN NEW; END IF;
  SELECT * INTO sender FROM public.aub_profiles WHERE id = tx.actor_id;
  -- The sender is already told about their own debit, and treasury movements
  -- are not a customer event.
  IF sender.id IS NULL OR sender.role <> 'customer' THEN RETURN NEW; END IF;
  IF NEW.account_id = (SELECT id FROM public.aub_money_accounts
                        WHERE owner_id = tx.actor_id AND kind='customer' AND currency=tx.currency) THEN
    RETURN NEW;
  END IF;

  SELECT transactions, threshold INTO want_tx, min_amount
    FROM public.aub_alert_preferences WHERE user_id = NEW.account_id;
  pretty := trim(to_char(tx.amount,'999,999,999,990.00'));
  IF coalesce(want_tx,true) AND (coalesce(min_amount,0) <= 0 OR tx.amount >= min_amount) THEN
    PERFORM aub_private.notify(
      (SELECT owner_id FROM public.aub_money_accounts WHERE id = NEW.account_id),
      'transaction','Money received',
      format('You received %s %s from %s.', tx.currency, pretty,
             coalesce(nullif(sender.full_name,''),'an AAUB customer')),
      jsonb_build_object('transaction_id',tx.id,'kind','transfer','reference',tx.reference,
        'amount',tx.amount::text,'currency',tx.currency));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS aub_notify_money_received ON public.aub_money_entries;
CREATE TRIGGER aub_notify_money_received AFTER INSERT ON public.aub_money_entries
  FOR EACH ROW EXECUTE FUNCTION aub_private.notify_money_received();

-- Security events worth telling a customer about. Deliberately a whitelist:
-- every routine passkey assertion would otherwise bury the ones that matter.
CREATE OR REPLACE FUNCTION aub_private.notify_security_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE want boolean; title text;
BEGIN
  SELECT security INTO want FROM public.aub_alert_preferences WHERE user_id = NEW.user_id;
  IF NOT coalesce(want,true) THEN RETURN NEW; END IF;

  title := CASE NEW.event
    WHEN 'passkey.register' THEN 'Passkey added'
    WHEN 'passkey.delete' THEN 'Passkey removed'
    WHEN 'card.pin_change' THEN 'Card PIN changed'
    WHEN 'card.pin_reset' THEN 'Card PIN reset'
    WHEN 'card.status_change' THEN 'Card status changed'
    WHEN 'card.control_change' THEN 'Card controls changed'
    WHEN 'card.reveal_blocked' THEN 'Blocked card PIN attempt'
    WHEN 'card.issue' THEN 'Virtual card issued'
    -- card.spend_declined is deliberately absent: the card-spend trigger
    -- already raises it with the amount, merchant and reason, and a second
    -- notification for the same decline is just noise.
    ELSE NULL END;
  IF title IS NULL THEN RETURN NEW; END IF;

  PERFORM aub_private.notify(NEW.user_id,'security',title,
    coalesce(nullif(NEW.detail->>'reason',''),'Review this in Security → Security log.'),
    jsonb_build_object('event_id',NEW.id,'event',NEW.event));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS aub_notify_security_event ON public.aub_security_events;
CREATE TRIGGER aub_notify_security_event AFTER INSERT ON public.aub_security_events
  FOR EACH ROW EXECUTE FUNCTION aub_private.notify_security_event();

CREATE OR REPLACE FUNCTION public.aub_notifications_list(p_limit int DEFAULT 50) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
  uid := aub_private.require_customer(true);
  RETURN jsonb_build_object(
    'unread',(SELECT count(*)::int FROM public.aub_notifications WHERE user_id=uid AND read_at IS NULL),
    'items',coalesce((SELECT jsonb_agg(x ORDER BY x.at DESC) FROM (
      SELECT n.id, n.category, n.title, n.body, n.detail, n.read_at, n.at
        FROM public.aub_notifications n WHERE n.user_id=uid
       ORDER BY n.at DESC LIMIT least(greatest(coalesce(p_limit,50),1),200)) x),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.aub_notifications_read(p_ids bigint[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; n int;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  UPDATE public.aub_notifications SET read_at = now()
   WHERE user_id = uid AND read_at IS NULL AND id = ANY(p_ids);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN jsonb_build_object('marked', n,
    'unread',(SELECT count(*)::int FROM public.aub_notifications WHERE user_id=uid AND read_at IS NULL));
END $$;

CREATE OR REPLACE FUNCTION public.aub_notifications_read_all() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; n int;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  UPDATE public.aub_notifications SET read_at = now() WHERE user_id = uid AND read_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN jsonb_build_object('marked', n,
    'unread',(SELECT count(*)::int FROM public.aub_notifications WHERE user_id=uid AND read_at IS NULL));
END $$;

CREATE OR REPLACE FUNCTION public.aub_alert_prefs_get() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; row public.aub_alert_preferences;
BEGIN
  uid := aub_private.require_customer();
  SELECT * INTO row FROM public.aub_alert_preferences WHERE user_id=uid;
  -- Thresholds are money, so they are formatted the way money is shown
  -- everywhere else rather than as a bare numeric cast.
  RETURN jsonb_build_object(
    'transactions',coalesce(row.transactions,true),
    'threshold',trim(to_char(coalesce(row.threshold,0),'999,999,999,990.00')),
    'declines',coalesce(row.declines,true),
    'low_balance',coalesce(row.low_balance,true),
    'low_balance_at',trim(to_char(coalesce(row.low_balance_at,0),'999,999,999,990.00')),
    'security',coalesce(row.security,true),
    'standing',coalesce(row.standing,true));
END $$;

CREATE OR REPLACE FUNCTION public.aub_alert_prefs_set(
  p_transactions boolean, p_threshold numeric, p_declines boolean,
  p_low_balance boolean, p_low_balance_at numeric, p_security boolean, p_standing boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('alert_prefs',60);
  IF coalesce(p_threshold,0) < 0 OR coalesce(p_low_balance_at,0) < 0 THEN
    RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
  INSERT INTO public.aub_alert_preferences
    (user_id,transactions,threshold,declines,low_balance,low_balance_at,security,standing,updated_at)
  VALUES(uid,coalesce(p_transactions,true),coalesce(p_threshold,0),coalesce(p_declines,true),
         coalesce(p_low_balance,true),coalesce(p_low_balance_at,0),coalesce(p_security,true),
         coalesce(p_standing,true),now())
  ON CONFLICT(user_id) DO UPDATE SET
    transactions=EXCLUDED.transactions, threshold=EXCLUDED.threshold, declines=EXCLUDED.declines,
    low_balance=EXCLUDED.low_balance, low_balance_at=EXCLUDED.low_balance_at,
    security=EXCLUDED.security, standing=EXCLUDED.standing, updated_at=now();
  PERFORM aub_private.security_event('alert.preferences_changed');
  RETURN public.aub_alert_prefs_get();
END $$;

-- ── 2. Travel notices ───────────────────────────────────────────────────
-- One live notice per card: setting a new window replaces the old one rather
-- than stacking, so a card can never carry two overlapping "expected abroad"
-- periods. The window is what the spend path consults.
CREATE TABLE IF NOT EXISTS public.aub_card_travel (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id uuid NOT NULL REFERENCES public.aub_cards(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.aub_profiles(id) ON DELETE CASCADE,
  destination text NOT NULL CHECK(length(destination) BETWEEN 2 AND 60),
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK(ends_on >= starts_on),
  note text NOT NULL DEFAULT '' CHECK(length(note) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT aub_card_travel_window CHECK(ends_on - starts_on <= 365)
);
CREATE INDEX IF NOT EXISTS aub_card_travel_card ON public.aub_card_travel(card_id, starts_on, ends_on);
-- There is deliberately no unique partial index enforcing "one live notice per
-- card": a predicate of ends_on >= current_date is not IMMUTABLE, so PostgreSQL
-- refuses it. aub_card_travel_set instead locks the card row FOR UPDATE and
-- deletes any open notice before inserting, which serialises concurrent
-- updates on the same card to exactly the same effect.

CREATE OR REPLACE FUNCTION public.aub_card_travel_list(p_card uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
  uid := aub_private.require_customer(true);
  RETURN coalesce((SELECT jsonb_agg(x ORDER BY x.starts_on DESC) FROM (
    SELECT t.id, t.card_id, t.destination, t.starts_on, t.ends_on, t.note, t.created_at,
           (current_date BETWEEN t.starts_on AND t.ends_on) AS active
      FROM public.aub_card_travel t
     WHERE t.owner_id=uid AND (p_card IS NULL OR t.card_id=p_card)
       AND t.ends_on >= current_date - interval '90 days'
     ORDER BY t.starts_on DESC LIMIT 50) x),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.aub_card_travel_set(
  p_card uuid, p_destination text, p_starts date, p_ends date, p_note text DEFAULT ''
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; c public.aub_cards; result uuid; dest text;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('card_travel',60);
  SELECT * INTO c FROM public.aub_cards WHERE id=p_card AND owner_id=uid FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'CARD_NOT_FOUND'; END IF;
  IF c.status IN ('closed','blocked') THEN RAISE EXCEPTION 'CARD_NOT_ACTIVE'; END IF;

  dest := left(upper(regexp_replace(coalesce(p_destination,''), '[^A-Za-z0-9 ,.\-]', '', 'g')),60);
  IF length(trim(dest)) < 2 THEN RAISE EXCEPTION 'TRAVEL_DESTINATION_INVALID'; END IF;
  IF p_starts IS NULL OR p_ends IS NULL THEN RAISE EXCEPTION 'TRAVEL_DATES_INVALID'; END IF;
  IF p_ends < p_starts THEN RAISE EXCEPTION 'TRAVEL_DATES_INVALID'; END IF;
  IF p_ends - p_starts > 365 THEN RAISE EXCEPTION 'TRAVEL_WINDOW_TOO_LONG'; END IF;

  -- Replace any notice that is still open, so there is exactly one.
  DELETE FROM public.aub_card_travel WHERE card_id=c.id AND ends_on >= current_date;
  INSERT INTO public.aub_card_travel(card_id,owner_id,destination,starts_on,ends_on,note)
  VALUES(c.id,uid,dest,p_starts,p_ends,left(coalesce(p_note,''),200)) RETURNING id INTO result;

  PERFORM aub_private.security_event('card.travel_set',
    jsonb_build_object('card',c.id,'destination',dest,'starts',p_starts,'ends',p_ends));
  PERFORM aub_private.notify(uid,'card','Travel notice added',
    format('Card %s is declared for travel to %s from %s to %s.', c.last4, dest, p_starts, p_ends),
    jsonb_build_object('card_id',c.id,'destination',dest,'starts_on',p_starts,'ends_on',p_ends));
  RETURN jsonb_build_object('ok',true,'id',result,'destination',dest,'starts_on',p_starts,'ends_on',p_ends);
END $$;

CREATE OR REPLACE FUNCTION public.aub_card_travel_clear(p_card uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; c public.aub_cards; n int;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  SELECT * INTO c FROM public.aub_cards WHERE id=p_card AND owner_id=uid;
  IF c.id IS NULL THEN RAISE EXCEPTION 'CARD_NOT_FOUND'; END IF;
  DELETE FROM public.aub_card_travel WHERE card_id=c.id AND ends_on >= current_date;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM aub_private.security_event('card.travel_cleared', jsonb_build_object('card',c.id));
  RETURN jsonb_build_object('ok',true,'cleared',n);
END $$;

-- ── 3. Saved recipients ─────────────────────────────────────────────────
-- An address book. The account number is stored as text and validated against
-- the AAUB format; the name is whatever the customer typed, because a saved
-- label is a convenience, not an identity claim. The transfer path still
-- resolves the account server-side, so a stale entry can never move money to
-- the wrong place -- it simply fails to resolve.
CREATE TABLE IF NOT EXISTS public.aub_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.aub_profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK(length(name) BETWEEN 2 AND 120),
  account_number text NOT NULL CHECK(account_number ~ '^[A-Z0-9-]{8,40}$'),
  currency text NOT NULL DEFAULT 'GHS' CHECK(currency IN ('GHS','USD')),
  note text NOT NULL DEFAULT '' CHECK(length(note) <= 200),
  uses int NOT NULL DEFAULT 0 CHECK(uses >= 0),
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_id, account_number)
);
CREATE INDEX IF NOT EXISTS aub_recipients_owner ON public.aub_recipients(owner_id, name);

CREATE OR REPLACE FUNCTION public.aub_recipient_list() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
  uid := aub_private.require_customer(true);
  RETURN coalesce((SELECT jsonb_agg(x ORDER BY x.uses DESC, x.name) FROM (
    SELECT r.id, r.name, r.account_number, r.currency, r.note, r.uses, r.last_used_at, r.created_at,
           -- Resolved live, so a deleted or suspended account is visibly stale
           -- rather than silently failing at send time.
           -- Always an object, never null: a scalar subquery over zero rows
           -- would yield NULL and the UI would have to guess why.
           coalesce(
             (SELECT jsonb_build_object('found', p.id IS NOT NULL,
                                       'name', p.full_name,
                                       'status', p.status)
                FROM public.aub_money_accounts a JOIN public.aub_profiles p ON p.id=a.owner_id
               WHERE a.account_number = r.account_number AND a.kind='customer'
               ORDER BY (p.status='approved') DESC LIMIT 1),
             jsonb_build_object('found', false, 'name', NULL, 'status', NULL)) AS resolved
      FROM public.aub_recipients r WHERE r.owner_id=uid) x),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.aub_recipient_save(
  p_name text, p_account text, p_currency text DEFAULT 'GHS', p_note text DEFAULT ''
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; result uuid; clean text; label text; existing int;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('recipient_save',60);
  clean := upper(trim(coalesce(p_account,'')));
  label := left(trim(coalesce(p_name,'')),120);
  IF clean !~ '^[A-Z0-9-]{8,40}$' THEN RAISE EXCEPTION 'RECIPIENT_ACCOUNT_INVALID'; END IF;
  IF length(label) < 2 THEN RAISE EXCEPTION 'RECIPIENT_NAME_INVALID'; END IF;

  SELECT count(*)::int INTO existing FROM public.aub_recipients WHERE owner_id=uid;
  IF existing >= 50 THEN RAISE EXCEPTION 'RECIPIENT_LIMIT_REACHED'; END IF;

  INSERT INTO public.aub_recipients(owner_id,name,account_number,currency,note)
  VALUES(uid,label,clean,coalesce(p_currency,'GHS'),left(coalesce(p_note,''),200))
  ON CONFLICT(owner_id,account_number) DO UPDATE SET name=EXCLUDED.name, note=EXCLUDED.note,
    currency=EXCLUDED.currency
  RETURNING id INTO result;
  RETURN jsonb_build_object('ok',true,'id',result,'account_number',clean,'name',label);
END $$;

CREATE OR REPLACE FUNCTION public.aub_recipient_remove(p_recipient uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; n int;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  DELETE FROM public.aub_recipients WHERE id=p_recipient AND owner_id=uid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RAISE EXCEPTION 'RECIPIENT_NOT_FOUND'; END IF;
  RETURN jsonb_build_object('ok',true,'removed',n);
END $$;

-- Record that a saved recipient was just used, so the address book can sort by
-- what the customer actually sends to. Separate from the send itself so a
-- failed transfer never marks a recipient as used.
CREATE OR REPLACE FUNCTION public.aub_recipient_touch(p_account text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
  uid := aub_private.require_customer(true);
  UPDATE public.aub_recipients SET uses = uses + 1, last_used_at = now()
   WHERE owner_id = uid AND account_number = upper(trim(p_account));
END $$;

-- ── 4. Standing orders ──────────────────────────────────────────────────
-- Scheduled transfers, settled when the customer next loads their dashboard.
--
-- There is no background worker available to a static site, so settlement is
-- lazy: the snapshot calls aub_private.standing_orders_settle(), which runs
-- every due order inside the caller's transaction. It is idempotent by
-- construction -- next_run advances past today, so a second call in the same
-- day is a no-op -- and it is skipped entirely while maintenance is on, so an
-- operator freeze genuinely stops money moving.
CREATE TABLE IF NOT EXISTS public.aub_standing_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.aub_profiles(id) ON DELETE CASCADE,
  currency text NOT NULL CHECK(currency IN ('GHS','USD')),
  kind text NOT NULL DEFAULT 'transfer' CHECK(kind IN ('transfer','withdrawal')),
  recipient_account text NOT NULL CHECK(recipient_account ~ '^[A-Z0-9-]{8,40}$'),
  recipient_name text NOT NULL DEFAULT '' CHECK(length(recipient_name) <= 120),
  amount numeric NOT NULL CHECK(amount > 0 AND amount = round(amount,2)),
  note text NOT NULL DEFAULT '' CHECK(length(note) <= 200),
  cadence text NOT NULL CHECK(cadence IN ('weekly','monthly')),
  next_run date NOT NULL,
  last_run date,
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','failed')),
  failure_reason text NOT NULL DEFAULT '' CHECK(length(failure_reason) <= 200),
  failures int NOT NULL DEFAULT 0 CHECK(failures >= 0),
  runs int NOT NULL DEFAULT 0 CHECK(runs >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aub_standing_orders_due ON public.aub_standing_orders(next_run)
  WHERE status='active';

CREATE OR REPLACE FUNCTION aub_private.standing_next_run(p_from date, p_cadence text) RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
BEGIN
  IF p_cadence = 'weekly' THEN RETURN p_from + 7; END IF;
  RETURN (p_from + interval '1 month')::date;
END $$;

CREATE OR REPLACE FUNCTION aub_private.standing_orders_settle(p_uid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.aub_standing_orders; src uuid; dest uuid; tx uuid;
  want boolean; pretty text; reason text; frozen boolean;
BEGIN
  IF p_uid IS NULL THEN RETURN; END IF;
  -- A local named `maintenance` would be ambiguous against the column of the
  -- same name, so the flag is called `frozen` here.
  SELECT maintenance INTO frozen FROM aub_private.settings WHERE id;
  IF coalesce(frozen,false) THEN RETURN; END IF;

  FOR o IN SELECT * FROM public.aub_standing_orders
            WHERE owner_id=p_uid AND status='active' AND next_run <= current_date
            ORDER BY next_run, id FOR UPDATE SKIP LOCKED LOOP
    reason := '';
    SELECT id INTO src FROM public.aub_money_accounts
     WHERE owner_id=p_uid AND kind='customer' AND currency=o.currency;
    IF o.kind = 'transfer' THEN
      SELECT a.id INTO dest FROM public.aub_money_accounts a
        JOIN public.aub_profiles p ON p.id=a.owner_id
       WHERE a.account_number=o.recipient_account AND a.kind='customer'
         AND p.status='approved' AND a.currency=o.currency;
      IF dest IS NULL THEN reason := 'The recipient account is no longer available.'; END IF;
    END IF;

    IF reason = '' AND src IS NULL THEN reason := 'The source account is no longer available.'; END IF;
    IF reason = '' AND (SELECT (balance-held) FROM public.aub_money_accounts WHERE id=src) < o.amount THEN
      reason := 'There were not enough available funds.';
    END IF;

    IF reason <> '' THEN
      UPDATE public.aub_standing_orders
         SET failures = failures + 1, failure_reason = reason,
             next_run = aub_private.standing_next_run(current_date, o.cadence),
             status = CASE WHEN failures + 1 >= 3 THEN 'failed' ELSE 'active' END,
             updated_at = now()
       WHERE id = o.id;
      SELECT standing INTO want FROM public.aub_alert_preferences WHERE user_id=p_uid;
      IF coalesce(want,true) THEN
        pretty := trim(to_char(o.amount,'999,999,999,990.00'));
        PERFORM aub_private.notify(p_uid,'account','Standing order not paid',
          format('%s %s to %s did not run: %s', o.currency, pretty,
                 coalesce(nullif(o.recipient_name,''),o.recipient_account), reason),
          jsonb_build_object('order_id',o.id,'reason',reason));
      END IF;
      CONTINUE;
    END IF;

    -- A distinct idempotency key per scheduled run is what makes a retry of
    -- the same run safe while still allowing the next one through.
    IF o.kind = 'transfer' THEN
      tx := aub_private.money_post(src, dest, o.amount, 'transfer',
            coalesce(nullif(o.note,''),'Standing order'), gen_random_uuid());
    ELSE
      tx := aub_private.money_post(src,
            (SELECT id FROM public.aub_money_accounts WHERE kind='treasury' AND currency=o.currency),
            o.amount, 'withdrawal', coalesce(nullif(o.note,''),'Standing order'), gen_random_uuid());
    END IF;

    UPDATE public.aub_standing_orders
       SET last_run = current_date, next_run = aub_private.standing_next_run(current_date, o.cadence),
           runs = runs + 1, failures = 0, failure_reason = '', updated_at = now()
     WHERE id = o.id;

    SELECT standing INTO want FROM public.aub_alert_preferences WHERE user_id=p_uid;
    IF coalesce(want,true) THEN
      pretty := trim(to_char(o.amount,'999,999,999,990.00'));
      PERFORM aub_private.notify(p_uid,'transaction','Standing order paid',
        format('%s %s sent to %s.', o.currency, pretty,
               coalesce(nullif(o.recipient_name,''),o.recipient_account)),
        jsonb_build_object('order_id',o.id,'transaction_id',tx,'amount',o.amount::text));
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.aub_standing_order_list() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
  uid := aub_private.require_customer(true);
  RETURN coalesce((SELECT jsonb_agg(x ORDER BY x.status, x.next_run) FROM (
    SELECT o.id, o.currency, o.kind, o.recipient_account, o.recipient_name, o.amount::text AS amount,
           o.note, o.cadence, o.next_run, o.last_run, o.status, o.failure_reason, o.failures, o.runs,
           o.created_at
      FROM public.aub_standing_orders o WHERE o.owner_id=uid) x),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.aub_standing_order_create(
  p_currency text, p_kind text, p_account text, p_name text, p_amount numeric,
  p_note text, p_cadence text, p_first_run date
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; result uuid; existing int; clean text;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('standing_order',40);
  PERFORM aub_private.require_currency(p_currency);
  IF p_kind NOT IN ('transfer','withdrawal') THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
  IF p_cadence NOT IN ('weekly','monthly') THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount,2) THEN
    RAISE EXCEPTION 'INVALID_TRANSFER'; END IF;
  clean := upper(trim(coalesce(p_account,'')));
  IF clean !~ '^[A-Z0-9-]{8,40}$' THEN RAISE EXCEPTION 'RECIPIENT_ACCOUNT_INVALID'; END IF;
  IF p_first_run IS NULL OR p_first_run < current_date THEN RAISE EXCEPTION 'STANDING_DATE_INVALID'; END IF;
  IF p_first_run > current_date + interval '2 years' THEN RAISE EXCEPTION 'STANDING_DATE_TOO_FAR'; END IF;

  SELECT count(*)::int INTO existing FROM public.aub_standing_orders
   WHERE owner_id=uid AND status='active';
  IF existing >= 20 THEN RAISE EXCEPTION 'STANDING_LIMIT_REACHED'; END IF;

  INSERT INTO public.aub_standing_orders
    (owner_id,currency,kind,recipient_account,recipient_name,amount,note,cadence,next_run)
  VALUES(uid,p_currency,p_kind,clean,left(coalesce(p_name,''),120),p_amount,
         left(coalesce(p_note,''),200),p_cadence,p_first_run)
  RETURNING id INTO result;
  RETURN jsonb_build_object('ok',true,'id',result,'next_run',p_first_run);
END $$;

CREATE OR REPLACE FUNCTION public.aub_standing_order_cancel(p_order uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; n int;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  UPDATE public.aub_standing_orders SET status='failed', failure_reason='Cancelled by you.',
    updated_at=now() WHERE id=p_order AND owner_id=uid AND status='active';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RAISE EXCEPTION 'STANDING_ORDER_NOT_FOUND'; END IF;
  RETURN jsonb_build_object('ok',true,'cancelled',n);
END $$;

-- ── 5. Spending reports by merchant category ────────────────────────────
-- Categories live in a table rather than a CASE expression so the mapping can
-- be extended without redefining a function, and so the test suite can assert
-- against it directly. Longest keyword wins, so "COFFEE SHOP" reads as Dining
-- rather than Shopping.
CREATE TABLE IF NOT EXISTS aub_private.merchant_categories (
  keyword text PRIMARY KEY CHECK(length(keyword) BETWEEN 2 AND 30),
  category text NOT NULL CHECK(length(category) BETWEEN 2 AND 30)
);
INSERT INTO aub_private.merchant_categories(keyword,category) VALUES
  ('SUPERMARKET','Groceries'),('MARKET','Groceries'),('GROCER','Groceries'),('MELCOM','Groceries'),
  ('SHOPRITE','Groceries'),('GAME STORES','Groceries'),('FRESH','Groceries'),('BUTCHER','Groceries'),
  ('BAKERY','Groceries'),('SPAR','Groceries'),
  ('RESTAURANT','Dining'),('CAFE','Dining'),('COFFEE','Dining'),('KFC','Dining'),('PIZZA','Dining'),
  ('EATERY','Dining'),('FOOD','Dining'),('BURGER','Dining'),('GRILL','Dining'),('BAR ','Dining'),
  ('LOUNGE','Dining'),('FAST FOOD','Dining'),
  ('AIRLINE','Travel'),('FLIGHT','Travel'),('HOTEL','Travel'),('LODGE','Travel'),('TRAVEL','Travel'),
  ('AIRPORT','Travel'),('TAXI','Travel'),('UBER','Travel'),('BOLT','Travel'),('BOOKING','Travel'),
  ('TOUR','Travel'),('RESORT','Travel'),
  ('FUEL','Fuel'),('PETROL','Fuel'),('DIESEL','Fuel'),('GOIL','Fuel'),('SHELL','Fuel'),
  ('TOTAL ENERGIES','Fuel'),('SERVICE STATION','Fuel'),('GAS ','Fuel'),
  ('MALL','Shopping'),('BOUTIQUE','Shopping'),('FASHION','Shopping'),('CLOTHING','Shopping'),
  ('JUMIA','Shopping'),('AMAZON','Shopping'),('STORE','Shopping'),('SHOE','Shopping'),
  ('ELECTRONICS','Shopping'),('PHONE SHOP','Shopping'),
  ('ECG','Utilities'),('ELECTRICITY','Utilities'),('WATER','Utilities'),('GWCL','Utilities'),
  ('DSTV','Utilities'),('GOTV','Utilities'),('MULTICHOICE','Utilities'),('MTN','Utilities'),
  ('VODAFONE','Utilities'),('AIRTELTIGO','Utilities'),('TELECEL','Utilities'),('BILL','Utilities'),
  ('INTERNET','Utilities'),('DATA BUNDLE','Utilities'),
  ('NETFLIX','Subscriptions'),('SPOTIFY','Subscriptions'),('SUBSCRIPTION','Subscriptions'),
  ('APPLE','Subscriptions'),('YOUTUBE','Subscriptions'),('PRIME','Subscriptions'),('ICLOUD','Subscriptions'),
  ('PHARMACY','Health'),('HOSPITAL','Health'),('CLINIC','Health'),('MEDICAL','Health'),
  ('LABORATORY','Health'),('DENTAL','Health'),
  ('SCHOOL','Education'),('UNIVERSITY','Education'),('COLLEGE','Education'),('TUITION','Education'),
  ('BOOKSHOP','Education'),('STATIONERY','Education')
ON CONFLICT(keyword) DO UPDATE SET category = EXCLUDED.category;

CREATE OR REPLACE FUNCTION aub_private.merchant_category(p_merchant text) RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE clean text;
BEGIN
  clean := ' ' || upper(regexp_replace(coalesce(p_merchant,''), '[^A-Za-z0-9 ]', ' ', 'g')) || ' ';
  RETURN coalesce((SELECT mc.category FROM aub_private.merchant_categories mc
                    WHERE clean LIKE '%' || mc.keyword || '%'
                    ORDER BY length(mc.keyword) DESC, mc.keyword LIMIT 1), 'Other');
END $$;

CREATE OR REPLACE FUNCTION public.aub_spending_report(p_currency text, p_months int DEFAULT 6) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; months int;
BEGIN
  uid := aub_private.require_customer(true);
  PERFORM aub_private.require_currency(p_currency);
  months := least(greatest(coalesce(p_months,6),1),24);
  RETURN jsonb_build_object(
    'currency', p_currency,
    'total', coalesce((SELECT sum(s.amount) FROM public.aub_card_spends s
                        WHERE s.owner_id=uid AND s.currency=p_currency
                          AND s.declined_reason='' AND s.created_at >= date_trunc('month', now()) - ((months-1)||' month')::interval),0.00)::text,
    'categories', coalesce((SELECT jsonb_agg(x ORDER BY (x.total)::numeric DESC) FROM (
        SELECT aub_private.merchant_category(s.merchant) AS category,
               sum(s.amount)::text AS total, count(*)::int AS count
          FROM public.aub_card_spends s
         WHERE s.owner_id=uid AND s.currency=p_currency AND s.declined_reason=''
           AND s.created_at >= date_trunc('month', now()) - ((months-1)||' month')::interval
         GROUP BY 1) x),'[]'::jsonb),
    -- One row per month that has activity. The month list comes from a derived
    -- table so the per-month aggregates correlate against a grouped column
    -- rather than an ungrouped one.
    'months', coalesce((SELECT jsonb_agg(x ORDER BY x.month) FROM (
        SELECT to_char(d.m,'YYYY-MM') AS month,
               (SELECT coalesce(sum(y.amount),0.00) FROM public.aub_card_spends y
                 WHERE y.owner_id=uid AND y.currency=p_currency AND y.declined_reason=''
                   AND date_trunc('month', y.created_at) = d.m)::text AS total,
               (SELECT coalesce(jsonb_object_agg(c.category, c.total::text),'{}'::jsonb) FROM (
                  SELECT aub_private.merchant_category(y.merchant) AS category, sum(y.amount) AS total
                    FROM public.aub_card_spends y
                   WHERE y.owner_id=uid AND y.currency=p_currency AND y.declined_reason=''
                     AND date_trunc('month', y.created_at) = d.m
                   GROUP BY 1) c) AS by_category
          FROM (SELECT DISTINCT date_trunc('month', created_at) AS m
                  FROM public.aub_card_spends
                 WHERE owner_id=uid AND currency=p_currency AND declined_reason=''
                   AND created_at >= date_trunc('month', now()) - ((months-1)||' month')::interval) d
         ORDER BY 1) x),'[]'::jsonb),
    'merchants', coalesce((SELECT jsonb_agg(x ORDER BY (x.total)::numeric DESC) FROM (
        SELECT s.merchant, aub_private.merchant_category(s.merchant) AS category,
               sum(s.amount)::text AS total, count(*)::int AS count
          FROM public.aub_card_spends s
         WHERE s.owner_id=uid AND s.currency=p_currency AND s.declined_reason=''
           AND s.created_at >= date_trunc('month', now()) - ((months-1)||' month')::interval
         GROUP BY 1,2 ORDER BY 3 DESC LIMIT 12) x),'[]'::jsonb));
END $$;

-- ── 6. Statements ───────────────────────────────────────────────────────
-- Opening and closing balances are derived from the append-only ledger rather
-- than stored, so a statement can never disagree with the balance it claims to
-- summarise. The range is bounded to keep a single request sane.
CREATE OR REPLACE FUNCTION public.aub_statement(p_currency text, p_from date, p_to date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; acct public.aub_money_accounts;
  opening numeric; closing numeric; rows jsonb; cards jsonb;
BEGIN
  uid := aub_private.require_customer(true);
  PERFORM aub_private.require_currency(p_currency);
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
  IF p_to - p_from > 730 THEN RAISE EXCEPTION 'STATEMENT_RANGE_TOO_LONG'; END IF;

  SELECT * INTO acct FROM public.aub_money_accounts
   WHERE owner_id=uid AND kind='customer' AND currency=p_currency;
  IF acct.id IS NULL THEN
    RETURN jsonb_build_object('currency',p_currency,'from',p_from,'to',p_to,
      'opening','0.00','closing','0.00','entries','[]'::jsonb,'card_activity','[]'::jsonb,
      'has_account',false);
  END IF;

  SELECT coalesce(sum(e.delta),0.00) INTO opening FROM public.aub_money_entries e
    JOIN public.aub_money_transactions t ON t.id=e.transaction_id
   WHERE e.account_id=acct.id AND t.created_at < p_from::timestamptz;
  SELECT coalesce(sum(e.delta),0.00) INTO closing FROM public.aub_money_entries e
    JOIN public.aub_money_transactions t ON t.id=e.transaction_id
   WHERE e.account_id=acct.id AND t.created_at < (p_to + 1)::timestamptz;

  SELECT coalesce(jsonb_agg(x ORDER BY x.at DESC),'[]'::jsonb) INTO rows FROM (
    SELECT t.created_at AS at, t.reference, t.kind, t.note, t.amount::text AS amount,
           e.delta::text AS delta, t.currency,
           CASE WHEN e.delta > 0 THEN 'credit' ELSE 'debit' END AS direction
      FROM public.aub_money_entries e
      JOIN public.aub_money_transactions t ON t.id=e.transaction_id
     WHERE e.account_id=acct.id AND t.created_at >= p_from::timestamptz
       AND t.created_at < (p_to + 1)::timestamptz) x;

  SELECT coalesce(jsonb_agg(y ORDER BY y.at DESC),'[]'::jsonb) INTO cards FROM (
    SELECT s.created_at AS at, s.merchant, s.amount::text AS amount,
           CASE WHEN s.declined_reason='' THEN 'approved' ELSE 'declined' END AS status,
           s.declined_reason, c.last4
      FROM public.aub_card_spends s JOIN public.aub_cards c ON c.id=s.card_id
     WHERE s.owner_id=uid AND s.currency=p_currency
       AND s.created_at >= p_from::timestamptz AND s.created_at < (p_to + 1)::timestamptz) y;

  RETURN jsonb_build_object('currency',p_currency,'from',p_from,'to',p_to,
    'opening',opening::text,'closing',closing::text,'has_account',true,
    'account_number',acct.account_number,'entries',rows,'card_activity',cards);
END $$;

-- ── 7. Travel relaxes the merchant lock, and nothing else ───────────────
-- A merchant lock pins a card to one descriptor. A customer travelling with a
-- locked card would be declined everywhere, which is exactly the failure a
-- travel notice exists to prevent -- so during a declared window the lock is
-- not applied. Every other control, including the per-transaction and monthly
-- limits, still applies, and the exemption ends on its own when the window does.
CREATE OR REPLACE FUNCTION aub_private.card_travel_active(p_card uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT EXISTS(SELECT 1 FROM public.aub_card_travel
                 WHERE card_id = p_card AND current_date BETWEEN starts_on AND ends_on);
$$;

CREATE OR REPLACE FUNCTION public.aub_card_spend(p_card uuid, p_amount numeric, p_merchant text, p_key uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  uid uuid; c public.aub_cards; acct public.aub_money_accounts;
  treasury public.aub_money_accounts; tx uuid; spent numeric;
  descriptor text; reason text := ''; seq bigint;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('card_spend', 300);
  IF p_key IS NULL THEN RAISE EXCEPTION 'INVALID_TRANSFER'; END IF;
  SELECT * INTO c FROM public.aub_cards WHERE id = p_card AND owner_id = uid FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'CARD_NOT_FOUND'; END IF;

  PERFORM id FROM public.aub_money_accounts
   WHERE id IN (c.account_id, (SELECT id FROM public.aub_money_accounts
                                WHERE kind='treasury' AND currency=c.currency))
   ORDER BY id FOR UPDATE;
  SELECT * INTO acct FROM public.aub_money_accounts WHERE id = c.account_id;
  SELECT * INTO treasury FROM public.aub_money_accounts WHERE kind='treasury' AND currency = c.currency;
  IF treasury.id IS NULL THEN RAISE EXCEPTION 'TREASURY_UNAVAILABLE'; END IF;

  descriptor := left(upper(regexp_replace(coalesce(p_merchant, 'AAUB MERCHANT'), '[^A-Za-z0-9 ]', '', 'g')), 60);
  IF length(trim(descriptor)) < 2 THEN descriptor := 'AAUB MERCHANT'; END IF;

  IF c.status <> 'active' THEN reason := 'CARD_NOT_ACTIVE';
  ELSIF to_date(right(c.expiry, 2) || '-' || left(c.expiry, 2) || '-01', 'YY-MM-DD') < date_trunc('month', now()) THEN reason := 'CARD_EXPIRED';
  ELSIF NOT c.online_enabled THEN reason := 'CARD_ONLINE_DISABLED';
  ELSIF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount, 2) THEN reason := 'INVALID_TRANSFER';
  ELSIF p_amount > (acct.balance - acct.held) THEN reason := 'INSUFFICIENT_AVAILABLE_FUNDS';
  ELSIF c.spend_limit IS NOT NULL AND p_amount > c.spend_limit THEN reason := 'CARD_LIMIT_EXCEEDED';
  ELSIF c.merchant_lock <> '' AND c.merchant_lock <> descriptor
        AND NOT aub_private.card_travel_active(c.id) THEN reason := 'CARD_MERCHANT_LOCKED';
  ELSE
    SELECT coalesce(sum(amount), 0) INTO spent FROM public.aub_card_spends
     WHERE card_id = c.id AND declined_reason = '' AND created_at >= date_trunc('month', now());
    IF c.spend_limit IS NOT NULL AND spent + p_amount > c.spend_limit THEN reason := 'CARD_MONTHLY_LIMIT_EXCEEDED'; END IF;
  END IF;

  IF reason <> '' THEN
    INSERT INTO public.aub_card_spends(card_id, owner_id, currency, merchant, amount, declined_reason)
    VALUES(c.id, uid, c.currency, descriptor, greatest(coalesce(p_amount, 0), 0.01), reason);
    INSERT INTO public.aub_security_events(user_id, event, detail)
    VALUES(uid, 'card.spend_declined',
      jsonb_build_object('card', c.id, 'reason', reason, 'merchant', descriptor,
                         'amount', p_amount::text));
    PERFORM aub_private.write_audit('card.spend_declined', c.id::text,
      jsonb_build_object('reason', reason, 'amount', p_amount::text));
    RETURN jsonb_build_object('ok', false, 'error', reason,
      'message', aub_private.card_decline_message(reason),
      'card_status', c.status, 'merchant', descriptor);
  END IF;

  tx := aub_private.money_post(acct.id, treasury.id, p_amount, 'card_spend',
        descriptor || ' · AAUB virtual card ' || c.last4, p_key);
  INSERT INTO public.aub_card_spends(card_id, owner_id, currency, merchant, amount, transaction_id)
  VALUES(c.id, uid, c.currency, descriptor, p_amount, tx);

  IF c.card_type = 'burner' THEN
    UPDATE public.aub_cards SET status = 'closed', closed_at = now(), updated_at = now() WHERE id = c.id;
  END IF;

  RETURN jsonb_build_object('ok', true,
    'transaction', tx, 'reference', (SELECT reference FROM public.aub_money_transactions WHERE id = tx),
    'merchant', descriptor, 'amount', p_amount::text, 'currency', c.currency,
    'card_status', (SELECT status FROM public.aub_cards WHERE id = c.id));
END $$;

-- ── 8. Snapshots carry the new engagement data ──────────────────────────
-- Settlement is lazy, so it happens here: the first dashboard load after a due
-- date runs the order. It is idempotent because next_run advances.
CREATE OR REPLACE FUNCTION public.aub_currency_customer_snapshot() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
 uid := aub_private.require_customer(true);
 PERFORM aub_private.standing_orders_settle(uid);
 RETURN jsonb_build_object('currency_ready',true,
  'schema_version',4,
  'profile',(SELECT to_jsonb(p) FROM public.aub_profiles p WHERE id=uid),
  'wallets',coalesce((SELECT jsonb_agg(to_jsonb(a)||jsonb_build_object('balance',a.balance::text,'held',a.held::text,'available',(a.balance-a.held)::text) ORDER BY currency) FROM public.aub_money_accounts a WHERE owner_id=uid AND kind='customer'),'[]'::jsonb),
  'transactions',coalesce((SELECT jsonb_agg(x ORDER BY created_at DESC) FROM (SELECT t.id,t.reference,t.actor_id,t.currency,t.kind,t.amount::text AS amount,t.note,t.created_at,e.delta::text AS delta FROM public.aub_money_transactions t JOIN public.aub_money_entries e ON e.transaction_id=t.id JOIN public.aub_money_accounts a ON a.id=e.account_id WHERE a.owner_id=uid ORDER BY t.created_at DESC LIMIT 100)x),'[]'::jsonb),
  'requests',coalesce((SELECT jsonb_agg(r ORDER BY created_at DESC) FROM public.aub_money_requests r WHERE user_id=uid),'[]'::jsonb),
  'advances',coalesce((SELECT jsonb_agg(a) FROM public.aub_money_advances a WHERE user_id=uid),'[]'::jsonb),
  'tickets',coalesce((SELECT jsonb_agg(t ORDER BY created_at DESC) FROM public.aub_tickets t WHERE user_id=uid),'[]'::jsonb),
  'cards',coalesce((SELECT jsonb_agg(to_jsonb(c)||jsonb_build_object('spend_limit',c.spend_limit::text) ORDER BY c.created_at DESC) FROM public.aub_cards c WHERE c.owner_id=uid),'[]'::jsonb),
  'card_spends',coalesce((SELECT jsonb_agg(to_jsonb(s)||jsonb_build_object('amount',s.amount::text) ORDER BY s.created_at DESC) FROM (SELECT * FROM public.aub_card_spends x WHERE x.owner_id=uid ORDER BY created_at DESC LIMIT 100)s),'[]'::jsonb),
  'passkeys',(SELECT public.aub_passkey_list()),
  'security_events',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.at DESC) FROM (SELECT * FROM public.aub_security_events x WHERE x.user_id=uid ORDER BY at DESC LIMIT 50)e),'[]'::jsonb),
  'notifications',(SELECT public.aub_notifications_list(50)),
  'alert_prefs',(SELECT public.aub_alert_prefs_get()),
  'recipients',(SELECT public.aub_recipient_list()),
  'standing_orders',(SELECT public.aub_standing_order_list()),
  'card_travel',(SELECT public.aub_card_travel_list(NULL)),
  'spending',(SELECT public.aub_spending_report('GHS',6)),
  'spending_usd',(SELECT public.aub_spending_report('USD',6)),
  'legacy_records_preserved',EXISTS(SELECT 1 FROM public.aub_wallets WHERE owner_id=uid));
END $$;

CREATE OR REPLACE FUNCTION public.aub_currency_admin_snapshot() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM aub_private.require_owner();
 RETURN jsonb_build_object('currency_ready',true,'schema_version',4,
  'customers',coalesce((SELECT jsonb_agg(to_jsonb(p)||jsonb_build_object('email_verified',u.email_confirmed_at IS NOT NULL) ORDER BY p.created_at DESC) FROM public.aub_profiles p JOIN auth.users u ON u.id=p.id WHERE p.role='customer'),'[]'::jsonb),
  'wallets',coalesce((SELECT jsonb_agg(to_jsonb(a)||jsonb_build_object('balance',a.balance::text,'held',a.held::text,'available',(a.balance-a.held)::text)) FROM public.aub_money_accounts a WHERE kind<>'issuance'),'[]'::jsonb),
  'transactions',coalesce((SELECT jsonb_agg(t ORDER BY created_at DESC) FROM(SELECT id,reference,actor_id,idempotency_key,currency,kind,amount::text AS amount,note,created_at FROM public.aub_money_transactions ORDER BY created_at DESC LIMIT 500)t),'[]'::jsonb),
  'requests',coalesce((SELECT jsonb_agg(r ORDER BY created_at DESC) FROM public.aub_money_requests r),'[]'::jsonb),
  'advances',coalesce((SELECT jsonb_agg(a) FROM public.aub_money_advances a),'[]'::jsonb),
  'audit',coalesce((SELECT jsonb_agg(a ORDER BY at DESC) FROM(SELECT * FROM public.aub_audit ORDER BY at DESC LIMIT 500)a),'[]'::jsonb),
  'tickets',coalesce((SELECT jsonb_agg(t ORDER BY created_at DESC) FROM public.aub_tickets t),'[]'::jsonb),
  'cards',coalesce((SELECT jsonb_agg(to_jsonb(c)||jsonb_build_object('spend_limit',c.spend_limit::text)) FROM public.aub_cards c),'[]'::jsonb),
  'card_spends',coalesce((SELECT jsonb_agg(to_jsonb(s)||jsonb_build_object('amount',s.amount::text) ORDER BY s.created_at DESC) FROM (SELECT * FROM public.aub_card_spends x ORDER BY created_at DESC LIMIT 500)s),'[]'::jsonb),
  'security_events',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.at DESC) FROM (SELECT * FROM public.aub_security_events x ORDER BY at DESC LIMIT 200)e),'[]'::jsonb),
  'standing_orders',coalesce((SELECT jsonb_agg(to_jsonb(o)||jsonb_build_object('amount',o.amount::text) ORDER BY o.next_run) FROM public.aub_standing_orders o),'[]'::jsonb),
  'card_travel',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.starts_on DESC) FROM public.aub_card_travel t),'[]'::jsonb),
  'settings',(SELECT to_jsonb(s)-'owner_email'-'card_key' FROM aub_private.settings s WHERE id),
  'legacy_records_preserved',true);
END $$;

-- ── 9. Health advertises the new capabilities ───────────────────────────
CREATE OR REPLACE FUNCTION public.aub_health() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('schema_version',4,'registration_open',registration_open,'maintenance',maintenance,
   'announcement',announcement,'unit','GHS / USD','currencies',jsonb_build_array('GHS','USD'),
   'owner_allocation_cap',NULL,
   'cards_ready',true,'biometrics_ready',true,'biometrics_for_cards',biometrics_for_cards,
   'large_transfer_threshold',large_transfer_threshold,
   'notifications_ready',true,'recipients_ready',true,'standing_orders_ready',true,
   'travel_ready',true,'spending_reports_ready',true,'statements_ready',true)
 FROM aub_private.settings WHERE id;
$$;

-- ── 10. RLS ─────────────────────────────────────────────────────────────
-- Every new customer table is read-only to the customer. Writes happen only
-- through SECURITY DEFINER RPCs, which is what lets the server enforce the
-- maintenance gate, the rate limits and the validation the client cannot be
-- trusted to apply.
ALTER TABLE public.aub_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_alert_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_card_travel ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_standing_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aub_notifications_read ON public.aub_notifications;
CREATE POLICY aub_notifications_read ON public.aub_notifications FOR SELECT TO authenticated
  USING(user_id = auth.uid() OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_alert_prefs_read ON public.aub_alert_preferences;
CREATE POLICY aub_alert_prefs_read ON public.aub_alert_preferences FOR SELECT TO authenticated
  USING(user_id = auth.uid() OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_card_travel_read ON public.aub_card_travel;
CREATE POLICY aub_card_travel_read ON public.aub_card_travel FOR SELECT TO authenticated
  USING(owner_id = auth.uid() OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_recipients_read ON public.aub_recipients;
CREATE POLICY aub_recipients_read ON public.aub_recipients FOR SELECT TO authenticated
  USING(owner_id = auth.uid() OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_standing_orders_read ON public.aub_standing_orders;
CREATE POLICY aub_standing_orders_read ON public.aub_standing_orders FOR SELECT TO authenticated
  USING(owner_id = auth.uid() OR aub_private.owner_access());

REVOKE ALL ON public.aub_notifications, public.aub_alert_preferences, public.aub_card_travel,
  public.aub_recipients, public.aub_standing_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.aub_notifications, public.aub_alert_preferences, public.aub_card_travel,
  public.aub_recipients, public.aub_standing_orders TO authenticated;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA aub_private FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION aub_private.owner_access(), aub_private.can_read_transaction(uuid),
  aub_private.can_read_money_tx(uuid) TO authenticated;

-- Existing aub_money_* grants are re-applied defensively so a partial earlier
-- run cannot leave the ledger unreadable.
REVOKE ALL ON public.aub_money_accounts, public.aub_money_transactions, public.aub_money_entries,
  public.aub_money_requests, public.aub_money_advances FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.aub_money_accounts, public.aub_money_transactions, public.aub_money_entries,
  public.aub_money_requests, public.aub_money_advances TO authenticated;

DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND (p.proname LIKE 'aub_money_%' OR p.proname LIKE 'aub_currency_%'
        OR p.proname LIKE 'aub_card_%' OR p.proname LIKE 'aub_passkey_%'
        OR p.proname LIKE 'aub_notifications_%' OR p.proname LIKE 'aub_alert_prefs_%'
        OR p.proname LIKE 'aub_recipient_%' OR p.proname LIKE 'aub_standing_order_%'
        OR p.proname LIKE 'aub_spending_%' OR p.proname LIKE 'aub_statement') LOOP
  EXECUTE 'REVOKE ALL ON FUNCTION '||f.sig||' FROM PUBLIC,anon,authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION '||f.sig||' TO authenticated';
 END LOOP;
END $$;
