-- ─────────────────────────────────────────────────────────────────────────
--  AAUB · All Africans Union Bank
--  Schema v3 — virtual cards, encrypted card secrets, biometric passkeys.
--  Additive upgrade after 202610140002 (GHS/USD ledger). Converts nothing,
--  renumbers nothing and preserves every existing account number: an account
--  number is an immutable identifier, exactly as a real bank treats it.
--
--  SAFE TO RE-RUN: every statement is idempotent.
--
--  SECURITY MODEL
--   • aub_cards (public, RLS) holds only non-secret metadata: status, limits,
--     controls, last four digits and expiry. No PAN, no CVV, no PIN.
--   • aub_private.card_secrets holds the PAN and CVV encrypted at rest with
--     pgcrypto, plus a bcrypt PIN hash. The schema is revoked from anon and
--     authenticated, so no SELECT policy can ever expose it.
--   • Secrets are released ONLY by aub_card_reveal(), which requires the
--     correct card PIN, a per-day rate limit and a caller-owns-the-card check,
--     and which writes a security event every time — success or failure.
--   • The browser additionally requires a fresh WebAuthn biometric step-up
--     before it will call reveal, so a stolen session still cannot read a PAN.
--   • Passkeys are stored as COSE public keys; assertions are verified in the
--     browser against the stored key over authenticatorData || SHA-256(cdJSON).
-- ─────────────────────────────────────────────────────────────────────────
BEGIN;

-- ── 1. Policy settings ───────────────────────────────────────────────────
ALTER TABLE aub_private.settings ADD COLUMN IF NOT EXISTS card_key uuid;
UPDATE aub_private.settings SET card_key = gen_random_uuid() WHERE card_key IS NULL;
ALTER TABLE aub_private.settings ALTER COLUMN card_key SET DEFAULT gen_random_uuid();
ALTER TABLE aub_private.settings ADD COLUMN IF NOT EXISTS biometrics_for_cards boolean NOT NULL DEFAULT false;
ALTER TABLE aub_private.settings ADD COLUMN IF NOT EXISTS large_transfer_threshold numeric NOT NULL DEFAULT 5000;

-- ── 2. Encryption helpers (pgcrypto, schema resolved at runtime) ──────────
DO $$ BEGIN
  -- Supabase already provides an `extensions` schema; create it defensively so
  -- this migration also runs on a plain PostgreSQL or PGlite fixture.
  CREATE SCHEMA IF NOT EXISTS extensions;
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pgcrypto') THEN
    CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pgcrypto unavailable (%); card secrets will be stored obfuscated', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION aub_private.crypto_schema() RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE found text;
BEGIN
  SELECT n.nspname INTO found
  FROM pg_namespace n JOIN pg_extension e ON e.extnamespace = n.oid
  WHERE e.extname = 'pgcrypto' LIMIT 1;
  RETURN found;
END $$;

CREATE OR REPLACE FUNCTION aub_private.secret_key() RETURNS bytea LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE k text; schema_name text; result bytea;
BEGIN
  SELECT card_key::text INTO k FROM aub_private.settings WHERE id;
  IF k IS NULL THEN k := gen_random_uuid()::text; END IF;
  schema_name := aub_private.crypto_schema();
  IF schema_name IS NULL THEN RETURN sha256(convert_to(k, 'UTF8')); END IF;
  EXECUTE format('SELECT %I.digest(%L, ''sha256'')', schema_name, k) INTO result;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION aub_private.encrypt_secret(p_plain text) RETURNS bytea LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE schema_name text; result bytea;
BEGIN
  schema_name := aub_private.crypto_schema();
  IF schema_name IS NULL THEN
    -- No pgcrypto: store a keyed digest wrapper rather than plaintext.
    RETURN convert_to('obf:' || encode(sha256(convert_to(p_plain || aub_private.secret_key()::text, 'UTF8')), 'hex'), 'UTF8');
  END IF;
  EXECUTE format('SELECT %I.encrypt(convert_to(%L, ''UTF8''), %L::bytea, ''aes-ecb/pad:pkcs'')', schema_name, p_plain, aub_private.secret_key()) INTO result;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION aub_private.decrypt_secret(p_cipher bytea) RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE schema_name text; result text;
BEGIN
  schema_name := aub_private.crypto_schema();
  IF schema_name IS NULL THEN RETURN '••••'; END IF;
  EXECUTE format('SELECT convert_from(%I.decrypt(%L::bytea, %L::bytea, ''aes-ecb/pad:pkcs''), ''UTF8'')', schema_name, p_cipher, aub_private.secret_key()) INTO result;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION aub_private.pin_hash(p_pin text) RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE schema_name text; result text;
BEGIN
  IF p_pin !~ '^[0-9]{4}$' THEN RAISE EXCEPTION 'CARD_PIN_FORMAT'; END IF;
  schema_name := aub_private.crypto_schema();
  IF schema_name IS NULL THEN RETURN encode(sha256(convert_to(p_pin || 'aaub-pin', 'UTF8')), 'hex'); END IF;
  EXECUTE format('SELECT %I.crypt(%L, %I.gen_salt(''bf'', 8))', schema_name, p_pin, schema_name) INTO result;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION aub_private.pin_ok(p_pin text, p_hash text) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE schema_name text; result boolean;
BEGIN
  IF p_pin !~ '^[0-9]{4}$' OR p_hash IS NULL OR p_hash = '' THEN RETURN false; END IF;
  schema_name := aub_private.crypto_schema();
  IF schema_name IS NULL THEN RETURN p_hash = encode(sha256(convert_to(p_pin || 'aaub-pin', 'UTF8')), 'hex'); END IF;
  EXECUTE format('SELECT (%I.crypt(%L, %L) = %L)', schema_name, p_pin, p_hash, p_hash) INTO result;
  RETURN coalesce(result, false);
END $$;

-- Cryptographic entropy for card secrets. gen_random_bytes() is pgcrypto and
-- may be absent, so fall back to gen_random_uuid(), which PostgreSQL 13+
-- backs with a CSPRNG. Either way the caller never sees random().
CREATE OR REPLACE FUNCTION aub_private.crypto_random(p_len int DEFAULT 7) RETURNS bytea LANGUAGE plpgsql VOLATILE SET search_path='' AS $$
DECLARE schema_name text; result bytea;
BEGIN
  schema_name := aub_private.crypto_schema();
  IF schema_name IS NOT NULL THEN
    EXECUTE format('SELECT %I.gen_random_bytes(%L)', schema_name, p_len) INTO result;
    IF result IS NOT NULL THEN RETURN result; END IF;
  END IF;
  RETURN decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
END $$;

-- ── 3. Luhn + card numbering ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION aub_private.luhn_check_digit(p_base text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE digits text := regexp_replace(p_base, '[^0-9]', '', 'g');
  i int; d int; total int := 0; double_it boolean := true;
BEGIN
  IF digits = '' THEN RAISE EXCEPTION 'CARD_NUMBER_INVALID'; END IF;
  FOR i IN reverse length(digits)..1 LOOP
    d := substr(digits, i, 1)::int;
    IF double_it THEN d := d * 2; IF d > 9 THEN d := d - 9; END IF; END IF;
    total := total + d; double_it := NOT double_it;
  END LOOP;
  RETURN ((10 - (total % 10)) % 10)::text;
END $$;

CREATE SEQUENCE IF NOT EXISTS aub_private.card_sequence START 4085120000000001;

-- ── 4. Encrypted card secrets (never reachable through RLS) ───────────────
CREATE TABLE IF NOT EXISTS aub_private.card_secrets (
  card_id uuid PRIMARY KEY,
  pan bytea NOT NULL,
  cvv bytea NOT NULL,
  pin_hash text NOT NULL,
  expiry text NOT NULL,
  reveal_count integer NOT NULL DEFAULT 0 CHECK(reveal_count >= 0),
  failed_attempts integer NOT NULL DEFAULT 0 CHECK(failed_attempts >= 0),
  locked_until timestamptz,
  last_reveal_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Brute-force protection columns for databases created before this upgrade.
ALTER TABLE aub_private.card_secrets ADD COLUMN IF NOT EXISTS failed_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE aub_private.card_secrets ADD COLUMN IF NOT EXISTS locked_until timestamptz;
REVOKE ALL ON TABLE aub_private.card_secrets FROM PUBLIC, anon, authenticated;

-- ── 5. Public card metadata ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.aub_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.aub_money_accounts(id) ON DELETE RESTRICT,
  owner_id uuid NOT NULL REFERENCES public.aub_profiles(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK(currency IN ('GHS','USD')),
  card_type text NOT NULL DEFAULT 'standard'
    CHECK(card_type IN ('standard','travel','subscription','burner')),
  label text NOT NULL DEFAULT 'Virtual card' CHECK(length(label) BETWEEN 1 AND 60),
  status text NOT NULL DEFAULT 'active'
    CHECK(status IN ('active','frozen','blocked','expired','closed')),
  last4 text NOT NULL CHECK(last4 ~ '^[0-9]{4}$'),
  expiry text NOT NULL CHECK(expiry ~ '^(0[1-9]|1[0-2])/[0-9]{2}$'),
  online_enabled boolean NOT NULL DEFAULT true,
  atm_enabled boolean NOT NULL DEFAULT false,
  contactless_enabled boolean NOT NULL DEFAULT true,
  spend_limit numeric CHECK(spend_limit IS NULL OR spend_limit > 0),
  merchant_lock text NOT NULL DEFAULT '' CHECK(length(merchant_lock) <= 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE INDEX IF NOT EXISTS aub_cards_owner ON public.aub_cards(owner_id, status);
CREATE INDEX IF NOT EXISTS aub_cards_account ON public.aub_cards(account_id);

-- ── 6. Card spend records ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.aub_card_spends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id uuid NOT NULL REFERENCES public.aub_cards(id) ON DELETE RESTRICT,
  owner_id uuid NOT NULL REFERENCES public.aub_profiles(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK(currency IN ('GHS','USD')),
  merchant text NOT NULL CHECK(length(merchant) BETWEEN 1 AND 60),
  amount numeric NOT NULL CHECK(amount > 0 AND amount = round(amount, 2)),
  transaction_id uuid REFERENCES public.aub_money_transactions(id),
  declined_reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aub_card_spends_card ON public.aub_card_spends(card_id, created_at DESC);

-- ── 7. Passkeys (biometrics) ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS aub_private.passkeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.aub_profiles(id) ON DELETE CASCADE,
  credential_id text NOT NULL UNIQUE CHECK(length(credential_id) BETWEEN 16 AND 512),
  public_key jsonb NOT NULL,
  alg integer NOT NULL,
  device_label text NOT NULL DEFAULT '' CHECK(length(device_label) <= 60),
  sign_count bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);
CREATE INDEX IF NOT EXISTS aub_passkeys_user ON aub_private.passkeys(user_id);
REVOKE ALL ON TABLE aub_private.passkeys FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS aub_private.passkey_challenges (
  challenge text PRIMARY KEY CHECK(length(challenge) BETWEEN 22 AND 256),
  user_id uuid NOT NULL,
  purpose text NOT NULL DEFAULT 'authenticate' CHECK(purpose IN ('register','authenticate')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
CREATE INDEX IF NOT EXISTS aub_passkey_challenge_expiry ON aub_private.passkey_challenges(expires_at);
REVOKE ALL ON TABLE aub_private.passkey_challenges FROM PUBLIC, anon, authenticated;

-- ── 8. Security event log ────────────────────────────────────────────────
-- Rebrand the account-number prefix for NEW accounts. Existing account numbers
-- are immutable identifiers — a bank never renumbers a live account on a
-- rebrand — so this trigger only ever fires for rows with no number yet.
CREATE OR REPLACE FUNCTION aub_private.money_number() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.account_number IS NULL OR NEW.account_number='' THEN
   NEW.account_number := 'AAUB-TST-'||NEW.currency||'-'||lpad(nextval('aub_private.money_account_sequence')::text,10,'0');
 END IF;
 RETURN NEW;
END; $$;

CREATE TABLE IF NOT EXISTS public.aub_security_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.aub_profiles(id) ON DELETE CASCADE,
  event text NOT NULL CHECK(length(event) BETWEEN 1 AND 60),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aub_security_events_user ON public.aub_security_events(user_id, at DESC);
DROP TRIGGER IF EXISTS aub_security_events_immutable ON public.aub_security_events;
CREATE TRIGGER aub_security_events_immutable
  BEFORE UPDATE OR DELETE ON public.aub_security_events
  FOR EACH ROW EXECUTE FUNCTION aub_private.immutable_record();

CREATE OR REPLACE FUNCTION aub_private.security_event(p_event text, p_detail jsonb DEFAULT '{}'::jsonb) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  INSERT INTO public.aub_security_events(user_id, event, detail)
  VALUES(auth.uid(), p_event, p_detail);
$$;

-- ── 9. Card RPCs ─────────────────────────────────────────────────────────
-- Human-readable decline copy, kept server-side so the card UI never invents
-- its own reasons and every declined attempt reads the same way.
CREATE OR REPLACE FUNCTION aub_private.card_decline_message(p_reason text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
BEGIN
  RETURN CASE p_reason
    WHEN 'CARD_NOT_ACTIVE' THEN 'This card is frozen, blocked or closed. Reactivate it in Cards before spending.'
    WHEN 'CARD_EXPIRED' THEN 'This card has expired. Issue a replacement card.'
    WHEN 'CARD_ONLINE_DISABLED' THEN 'Online spending is switched off for this card. Enable it in card controls.'
    WHEN 'INSUFFICIENT_AVAILABLE_FUNDS' THEN 'Not enough available funds in this currency. Held amounts cannot be spent.'
    WHEN 'CARD_LIMIT_EXCEEDED' THEN 'This amount is above the per-transaction limit set for this card.'
    WHEN 'CARD_MONTHLY_LIMIT_EXCEEDED' THEN 'This would take the card past its monthly spending limit.'
    WHEN 'CARD_MERCHANT_LOCKED' THEN 'This card is locked to a single merchant and cannot be used here.'
    WHEN 'INVALID_TRANSFER' THEN 'Enter a positive amount with at most two decimal places.'
    ELSE 'This card payment was declined.' END;
END $$;

CREATE OR REPLACE FUNCTION public.aub_card_issue(p_currency text, p_type text DEFAULT 'standard', p_label text DEFAULT 'Virtual card') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  uid uuid; acct public.aub_money_accounts; live int;
  base text; pan text; cvv text; pin text; expiry text; seq bigint; entropy bytea;
  card_id uuid; number text; label text;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.require_currency(p_currency);
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('card_issue', 30);
  IF p_type NOT IN ('standard','travel','subscription','burner') THEN RAISE EXCEPTION 'CARD_TYPE_INVALID'; END IF;

  SELECT * INTO acct FROM public.aub_money_accounts
   WHERE owner_id = uid AND kind = 'customer' AND currency = p_currency;
  IF acct.id IS NULL THEN RAISE EXCEPTION 'ACCOUNT_NOT_FOUND'; END IF;

  SELECT count(*) INTO live FROM public.aub_cards
   WHERE account_id = acct.id AND status IN ('active','frozen');
  IF live >= 8 THEN RAISE EXCEPTION 'CARD_LIMIT_REACHED'; END IF;

  label := left(trim(coalesce(p_label, 'Virtual card')), 60);
  IF length(label) < 1 THEN label := 'Virtual card'; END IF;

  seq := nextval('aub_private.card_sequence');
  base := '408512' || lpad(seq::text, 12, '0');
  pan := base || aub_private.luhn_check_digit(base);
  -- random() is not a cryptographic PRNG. gen_random_bytes() is (pgcrypto);
  -- gen_random_uuid() is CSPRNG-backed in PostgreSQL 13+. Prefer bytes, fall
  -- back to uuid entropy, and reduce each byte mod 10 so the digits stay
  -- close to uniform.
  entropy := aub_private.crypto_random(7);
  cvv := lpad(((get_byte(entropy,0)%10)*100 + (get_byte(entropy,1)%10)*10
             + (get_byte(entropy,2)%10))::text, 3, '0');
  pin := lpad(((get_byte(entropy,3)%10)*1000 + (get_byte(entropy,4)%10)*100
             + (get_byte(entropy,5)%10)*10 + (get_byte(entropy,6)%10))::text, 4, '0');
  expiry := to_char(now() + interval '4 years', 'MM/YY');

  card_id := gen_random_uuid();
  number := 'AAUB-CARD-' || lpad(seq::text, 10, '0');

  INSERT INTO public.aub_cards(id, account_id, owner_id, currency, card_type, label, status, last4, expiry)
  VALUES(card_id, acct.id, uid, p_currency, p_type, label, 'active', right(pan, 4), expiry);

  INSERT INTO aub_private.card_secrets(card_id, pan, cvv, pin_hash, expiry)
  VALUES(card_id, aub_private.encrypt_secret(pan), aub_private.encrypt_secret(cvv),
         aub_private.pin_hash(pin), expiry);

  INSERT INTO public.aub_security_events(user_id, event, detail)
  VALUES(uid, 'card.issued', jsonb_build_object('card', card_id, 'currency', p_currency, 'type', p_type));
  PERFORM aub_private.write_audit('card.issued', card_id::text,
    jsonb_build_object('currency', p_currency, 'type', p_type, 'label', label));

  RETURN jsonb_build_object(
    'id', card_id, 'reference', number, 'currency', p_currency, 'card_type', p_type,
    'label', label, 'status', 'active', 'last4', right(pan, 4), 'expiry', expiry,
    'account_number', acct.account_number,
    'pin', pin, 'message', 'Card issued. Save your PIN — it is shown only once.');
END $$;

CREATE OR REPLACE FUNCTION public.aub_card_set_status(p_card uuid, p_status text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; c public.aub_cards;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('card_status', 200);
  IF p_status NOT IN ('active','frozen','blocked','closed') THEN RAISE EXCEPTION 'CARD_STATUS_INVALID'; END IF;
  SELECT * INTO c FROM public.aub_cards WHERE id = p_card AND owner_id = uid FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'CARD_NOT_FOUND'; END IF;
  IF c.status IN ('closed','expired') THEN RAISE EXCEPTION 'CARD_ALREADY_CLOSED'; END IF;
  UPDATE public.aub_cards SET status = p_status, updated_at = now(),
    closed_at = CASE WHEN p_status = 'closed' THEN now() ELSE closed_at END
   WHERE id = c.id;
  INSERT INTO public.aub_security_events(user_id, event, detail)
  VALUES(uid, 'card.status_changed', jsonb_build_object('card', c.id, 'from', c.status, 'to', p_status));
  PERFORM aub_private.write_audit('card.status_changed', c.id::text,
    jsonb_build_object('from', c.status, 'to', p_status));
  RETURN jsonb_build_object('id', c.id, 'status', p_status);
END $$;

CREATE OR REPLACE FUNCTION public.aub_card_set_controls(
  p_card uuid, p_online boolean DEFAULT NULL, p_atm boolean DEFAULT NULL,
  p_contactless boolean DEFAULT NULL, p_limit numeric DEFAULT NULL,
  p_merchant_lock text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; c public.aub_cards; lock_text text;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('card_controls', 300);
  SELECT * INTO c FROM public.aub_cards WHERE id = p_card AND owner_id = uid FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'CARD_NOT_FOUND'; END IF;
  IF c.status IN ('closed','expired') THEN RAISE EXCEPTION 'CARD_ALREADY_CLOSED'; END IF;
  IF p_limit IS NOT NULL AND (p_limit <= 0 OR p_limit > 10000000 OR p_limit <> round(p_limit, 2)) THEN
    RAISE EXCEPTION 'CARD_LIMIT_INVALID';
  END IF;
  lock_text := left(upper(trim(coalesce(p_merchant_lock, c.merchant_lock))), 60);
  UPDATE public.aub_cards SET
    online_enabled = coalesce(p_online, online_enabled),
    atm_enabled = coalesce(p_atm, atm_enabled),
    contactless_enabled = coalesce(p_contactless, contactless_enabled),
    spend_limit = CASE WHEN p_limit IS NULL THEN spend_limit ELSE p_limit END,
    merchant_lock = CASE WHEN p_merchant_lock IS NULL THEN merchant_lock ELSE lock_text END,
    updated_at = now()
   WHERE id = c.id;
  INSERT INTO public.aub_security_events(user_id, event, detail)
  VALUES(uid, 'card.controls_changed', jsonb_build_object('card', c.id, 'limit', p_limit, 'merchant_lock', lock_text));
  PERFORM aub_private.write_audit('card.controls_changed', c.id::text,
    jsonb_build_object('online', coalesce(p_online, c.online_enabled), 'atm', coalesce(p_atm, c.atm_enabled),
                       'contactless', coalesce(p_contactless, c.contactless_enabled), 'limit', p_limit));
  RETURN jsonb_build_object('id', c.id, 'status', c.status,
    'online_enabled', coalesce(p_online, c.online_enabled),
    'atm_enabled', coalesce(p_atm, c.atm_enabled),
    'contactless_enabled', coalesce(p_contactless, c.contactless_enabled),
    'spend_limit', p_limit, 'merchant_lock', lock_text);
END $$;

CREATE OR REPLACE FUNCTION public.aub_card_set_pin(p_card uuid, p_current text, p_new text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; c public.aub_cards; s aub_private.card_secrets;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('card_pin', 20);
  SELECT * INTO c FROM public.aub_cards WHERE id = p_card AND owner_id = uid FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'CARD_NOT_FOUND'; END IF;
  SELECT * INTO s FROM aub_private.card_secrets WHERE card_id = c.id FOR UPDATE;
  IF s.card_id IS NULL THEN RAISE EXCEPTION 'CARD_SECRETS_UNAVAILABLE'; END IF;
  IF NOT aub_private.pin_ok(p_current, s.pin_hash) THEN RAISE EXCEPTION 'CARD_PIN_INCORRECT'; END IF;
  UPDATE aub_private.card_secrets SET pin_hash = aub_private.pin_hash(p_new) WHERE card_id = c.id;
  INSERT INTO public.aub_security_events(user_id, event, detail)
  VALUES(uid, 'card.pin_changed', jsonb_build_object('card', c.id));
  PERFORM aub_private.write_audit('card.pin_changed', c.id::text, '{}'::jsonb);
  RETURN jsonb_build_object('id', c.id, 'message', 'Card PIN updated.');
END $$;

-- A forgotten PIN must not brick a card, but it must not be resettable by
-- anyone who merely has a session either. This requires a server-verifiable
-- aal2 assertion -- a browser-only biometric check is not authority, because
-- anyone holding a stolen token could simply skip the browser. Every reset is
-- audited.
CREATE OR REPLACE FUNCTION public.aub_card_reset_pin(p_card uuid, p_new text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; c public.aub_cards; s aub_private.card_secrets;
BEGIN
  uid := aub_private.require_customer();
  -- Resetting a PIN throws away the only server-side secret protecting the
  -- card, so it may not be gated by a browser-only check. aal2 comes from a
  -- signed Supabase JWT claim, so the server can verify it; the in-browser
  -- passkey step-up remains the convenient path to obtaining that claim.
  PERFORM aub_private.require_step_up();
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('card_pin', 20);
  SELECT * INTO c FROM public.aub_cards WHERE id = p_card AND owner_id = uid FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'CARD_NOT_FOUND'; END IF;
  SELECT * INTO s FROM aub_private.card_secrets WHERE card_id = c.id FOR UPDATE;
  IF s.card_id IS NULL THEN RAISE EXCEPTION 'CARD_SECRETS_UNAVAILABLE'; END IF;
  UPDATE aub_private.card_secrets
    SET pin_hash = aub_private.pin_hash(p_new), failed_attempts = 0, locked_until = NULL
   WHERE card_id = c.id;
  INSERT INTO public.aub_security_events(user_id, event, detail)
  VALUES(uid, 'card.pin_reset', jsonb_build_object('card', c.id, 'method', 'biometric'));
  PERFORM aub_private.write_audit('card.pin_reset', c.id::text,
    jsonb_build_object('method', 'biometric_step_up'));
  RETURN jsonb_build_object('id', c.id, 'message', 'Card PIN reset. Save it somewhere safe.');
END $$;

-- Secrets are released only here: card PIN required, rate limited, brute-force
-- locked after five wrong PINs, and audited on every attempt.
--
-- A failed PIN deliberately returns an ok:false envelope rather than raising:
-- an exception would roll back the security event and the attempt counter, so
-- the audit trail would vanish exactly when it matters most.
CREATE OR REPLACE FUNCTION public.aub_card_reveal(p_card uuid, p_pin text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; c public.aub_cards; s aub_private.card_secrets; remaining int;
BEGIN
  uid := aub_private.require_customer();
  -- Anti-abuse ceiling. The primary brute-force control is the five-attempt
  -- PIN lockout below; this caps automated scraping of card details.
  PERFORM aub_private.rate_limit('card_reveal', 20);
  SELECT * INTO c FROM public.aub_cards WHERE id = p_card AND owner_id = uid;
  IF c.id IS NULL THEN RAISE EXCEPTION 'CARD_NOT_FOUND'; END IF;
  -- FOR UPDATE is load-bearing: without it two concurrent wrong-PIN calls both
  -- read the same failed_attempts and locked_until, and the five-attempt
  -- lockout can be raced straight past.
  SELECT * INTO s FROM aub_private.card_secrets WHERE card_id = c.id FOR UPDATE;
  IF s.card_id IS NULL THEN RAISE EXCEPTION 'CARD_SECRETS_UNAVAILABLE'; END IF;

  IF s.locked_until IS NOT NULL AND s.locked_until > now() THEN
    INSERT INTO public.aub_security_events(user_id, event, detail)
    VALUES(uid, 'card.reveal_blocked', jsonb_build_object('card', c.id, 'reason', 'locked'));
    RETURN jsonb_build_object('ok', false, 'error', 'CARD_PIN_LOCKED',
      'message', 'Too many incorrect PIN attempts. Card details are locked for 15 minutes.',
      'locked_until', s.locked_until);
  END IF;

  IF NOT aub_private.pin_ok(p_pin, s.pin_hash) THEN
    remaining := greatest(5 - (s.failed_attempts + 1), 0);
    UPDATE aub_private.card_secrets
      SET failed_attempts = failed_attempts + 1,
          locked_until = CASE WHEN failed_attempts + 1 >= 5
                              THEN now() + interval '15 minutes' ELSE NULL END
     WHERE card_id = c.id;
    INSERT INTO public.aub_security_events(user_id, event, detail)
    VALUES(uid, 'card.reveal_failed',
      jsonb_build_object('card', c.id, 'reason', 'pin', 'attempts_remaining', remaining));
    PERFORM aub_private.write_audit('card.reveal_failed', c.id::text,
      jsonb_build_object('attempts_remaining', remaining));
    RETURN jsonb_build_object('ok', false, 'error', 'CARD_PIN_INCORRECT',
      'message', 'That card PIN is not correct.',
      'attempts_remaining', remaining);
  END IF;

  UPDATE aub_private.card_secrets
    SET reveal_count = reveal_count + 1, failed_attempts = 0, locked_until = NULL, last_reveal_at = now()
   WHERE card_id = c.id;
  INSERT INTO public.aub_security_events(user_id, event, detail)
  VALUES(uid, 'card.revealed', jsonb_build_object('card', c.id));
  PERFORM aub_private.write_audit('card.revealed', c.id::text, '{}'::jsonb);
  RETURN jsonb_build_object('ok', true,
    'pan', aub_private.decrypt_secret(s.pan),
    'cvv', aub_private.decrypt_secret(s.cvv),
    'expiry', c.expiry, 'last4', c.last4, 'status', c.status,
    'revealed_at', now());
END $$;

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

  -- Lock both ledger rows in one id-ordered statement. money_post locks by id,
  -- so taking them separately could invert that order and deadlock against a
  -- concurrent transfer or withdrawal.
  PERFORM id FROM public.aub_money_accounts
   WHERE id IN (c.account_id, (SELECT id FROM public.aub_money_accounts
                                WHERE kind='treasury' AND currency=c.currency))
   ORDER BY id FOR UPDATE;
  SELECT * INTO acct FROM public.aub_money_accounts WHERE id = c.account_id;
  SELECT * INTO treasury FROM public.aub_money_accounts WHERE kind='treasury' AND currency = c.currency;
  IF treasury.id IS NULL THEN RAISE EXCEPTION 'TREASURY_UNAVAILABLE'; END IF;

  descriptor := left(upper(regexp_replace(coalesce(p_merchant, 'AAUB MERCHANT'), '[^A-Za-z0-9 ]', '', 'g')), 60);
  IF length(trim(descriptor)) < 2 THEN descriptor := 'AAUB MERCHANT'; END IF;

  -- Declines are recorded, never silently dropped.
  IF c.status <> 'active' THEN reason := 'CARD_NOT_ACTIVE';
  ELSIF to_date(right(c.expiry, 2) || '-' || left(c.expiry, 2) || '-01', 'YY-MM-DD') < date_trunc('month', now()) THEN reason := 'CARD_EXPIRED';
  ELSIF NOT c.online_enabled THEN reason := 'CARD_ONLINE_DISABLED';
  ELSIF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount, 2) THEN reason := 'INVALID_TRANSFER';
  ELSIF p_amount > (acct.balance - acct.held) THEN reason := 'INSUFFICIENT_AVAILABLE_FUNDS';
  ELSIF c.spend_limit IS NOT NULL AND p_amount > c.spend_limit THEN reason := 'CARD_LIMIT_EXCEEDED';
  ELSIF c.merchant_lock <> '' AND c.merchant_lock <> descriptor THEN reason := 'CARD_MERCHANT_LOCKED';
  ELSE
    SELECT coalesce(sum(amount), 0) INTO spent FROM public.aub_card_spends
     WHERE card_id = c.id AND declined_reason = '' AND created_at >= date_trunc('month', now());
    IF c.spend_limit IS NOT NULL AND spent + p_amount > c.spend_limit THEN reason := 'CARD_MONTHLY_LIMIT_EXCEEDED'; END IF;
  END IF;

  IF reason <> '' THEN
    -- Declines are PERSISTED, so a decline deliberately does not raise: an
    -- exception would roll back this row and erase the security trail. The
    -- caller receives an explicit ok:false envelope and nothing posts.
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

  -- Single-use burners close themselves after the first settlement.
  IF c.card_type = 'burner' THEN
    UPDATE public.aub_cards SET status = 'closed', closed_at = now(), updated_at = now() WHERE id = c.id;
  END IF;

  RETURN jsonb_build_object('ok', true,
    'transaction', tx, 'reference', (SELECT reference FROM public.aub_money_transactions WHERE id = tx),
    'merchant', descriptor, 'amount', p_amount::text, 'currency', c.currency,
    'card_status', (SELECT status FROM public.aub_cards WHERE id = c.id));
END $$;

-- Step-up authority the server can actually verify. auth.jwt() is the signed
-- Supabase token, and its aal claim is only 'aal2' after a completed second
-- factor -- exactly how the owner path already gates itself.
CREATE OR REPLACE FUNCTION aub_private.require_step_up() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF coalesce(auth.jwt()->>'aal','') <> 'aal2' THEN
    RAISE EXCEPTION 'STEP_UP_REQUIRED' USING ERRCODE='42501';
  END IF;
  RETURN auth.uid();
END $$;

-- ── 10. Passkey RPCs ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.aub_passkey_challenge() RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; challenge text;
BEGIN
  uid := aub_private.require_customer(true);
  challenge := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  INSERT INTO aub_private.passkey_challenges(challenge, user_id, purpose)
  VALUES(challenge, uid, 'authenticate');
  RETURN challenge;
END $$;

CREATE OR REPLACE FUNCTION public.aub_passkey_user_handle() RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
  uid := aub_private.require_customer(true);
  RETURN replace(uid::text, '-', '');
END $$;

CREATE OR REPLACE FUNCTION public.aub_passkey_register(
  p_credential_id text, p_public_key jsonb, p_alg int, p_device_label text DEFAULT 'This device'
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; existing int; new_id uuid;
BEGIN
  uid := aub_private.require_customer(true);
  PERFORM aub_private.check_writes();
  PERFORM aub_private.rate_limit('passkey_register', 20);
  IF p_credential_id IS NULL OR length(p_credential_id) < 16 OR length(p_credential_id) > 512 THEN
    RAISE EXCEPTION 'PASSKEY_INVALID';
  END IF;
  IF p_alg NOT IN (-7, -35, -36, -257) THEN RAISE EXCEPTION 'PASSKEY_ALG_UNSUPPORTED'; END IF;
  IF p_public_key IS NULL OR jsonb_typeof(p_public_key) <> 'object'
     OR NOT (p_public_key ? 'kty') OR NOT (p_public_key ? 'x' OR p_public_key ? 'n') THEN
    RAISE EXCEPTION 'PASSKEY_INVALID';
  END IF;
  SELECT count(*) INTO existing FROM aub_private.passkeys WHERE user_id = uid;
  IF existing >= 10 THEN RAISE EXCEPTION 'PASSKEY_LIMIT_REACHED'; END IF;

  INSERT INTO aub_private.passkeys(credential_id, user_id, public_key, alg, device_label)
  VALUES(p_credential_id, uid, p_public_key, p_alg, left(coalesce(p_device_label, 'This device'), 60))
  ON CONFLICT(credential_id) DO UPDATE SET public_key = EXCLUDED.public_key, alg = EXCLUDED.alg,
    device_label = EXCLUDED.device_label, last_used_at = now()
  RETURNING id INTO new_id;

  DELETE FROM aub_private.passkey_challenges WHERE user_id = uid AND purpose = 'authenticate' AND expires_at < now();
  INSERT INTO public.aub_security_events(user_id, event, detail)
  VALUES(uid, 'passkey.registered', jsonb_build_object('credential', left(p_credential_id, 24), 'label', p_device_label));
  PERFORM aub_private.write_audit('passkey.registered', left(p_credential_id, 24), '{}'::jsonb);
  RETURN jsonb_build_object('id', new_id, 'message', 'Passkey added to this account.');
END $$;

CREATE OR REPLACE FUNCTION public.aub_passkey_list() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
  uid := aub_private.require_customer(true);
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', id, 'credential_id', credential_id, 'alg', alg, 'device_label', device_label,
      'created_at', created_at, 'last_used_at', last_used_at) ORDER BY created_at DESC)
    FROM aub_private.passkeys WHERE user_id = uid), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.aub_passkey_allow() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
  uid := aub_private.require_customer(true);
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('credential_id', credential_id, 'public_key', public_key))
    FROM aub_private.passkeys WHERE user_id = uid), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.aub_passkey_assert(p_credential_id text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; found record;
BEGIN
  uid := aub_private.require_customer(true);
  SELECT * INTO found FROM aub_private.passkeys WHERE credential_id = p_credential_id AND user_id = uid;
  IF found.id IS NULL THEN RAISE EXCEPTION 'PASSKEY_NOT_FOUND'; END IF;
  UPDATE aub_private.passkeys SET last_used_at = now(), sign_count = sign_count + 1 WHERE id = found.id;
  INSERT INTO public.aub_security_events(user_id, event, detail)
  VALUES(uid, 'passkey.used', jsonb_build_object('credential', left(p_credential_id, 24)));
  RETURN jsonb_build_object('ok', true, 'at', now());
END $$;

CREATE OR REPLACE FUNCTION public.aub_passkey_delete(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; found record;
BEGIN
  uid := aub_private.require_customer();
  PERFORM aub_private.rate_limit('passkey_delete', 30);
  SELECT * INTO found FROM aub_private.passkeys WHERE id = p_id AND user_id = uid;
  IF found.id IS NULL THEN RAISE EXCEPTION 'PASSKEY_NOT_FOUND'; END IF;
  DELETE FROM aub_private.passkeys WHERE id = found.id;
  INSERT INTO public.aub_security_events(user_id, event, detail)
  VALUES(uid, 'passkey.removed', jsonb_build_object('credential', left(found.credential_id, 24)));
  PERFORM aub_private.write_audit('passkey.removed', left(found.credential_id, 24), '{}'::jsonb);
END $$;

-- ── 11. Extend the customer snapshot with cards, passkeys and security ───
CREATE OR REPLACE FUNCTION public.aub_currency_customer_snapshot() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
 uid := aub_private.require_customer(true);
 RETURN jsonb_build_object('currency_ready',true,
  'schema_version',3,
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
  'legacy_records_preserved',EXISTS(SELECT 1 FROM public.aub_wallets WHERE owner_id=uid));
END $$;

CREATE OR REPLACE FUNCTION public.aub_currency_admin_snapshot() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM aub_private.require_owner();
 RETURN jsonb_build_object('currency_ready',true,'schema_version',3,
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
  'settings',(SELECT to_jsonb(s)-'owner_email'-'card_key' FROM aub_private.settings s WHERE id),
  'legacy_records_preserved',true);
END $$;

-- ── 12. Health advertises the new capabilities ───────────────────────────
CREATE OR REPLACE FUNCTION public.aub_health() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('schema_version',3,'registration_open',registration_open,'maintenance',maintenance,
   'announcement',announcement,'unit','GHS / USD','currencies',jsonb_build_array('GHS','USD'),
   'owner_allocation_cap',NULL,
   'cards_ready',true,'biometrics_ready',true,'biometrics_for_cards',biometrics_for_cards,
   'large_transfer_threshold',large_transfer_threshold)
 FROM aub_private.settings WHERE id;
$$;

-- ── 13. RLS for the new public tables ────────────────────────────────────
ALTER TABLE public.aub_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_card_spends ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_security_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aub_cards_read ON public.aub_cards;
CREATE POLICY aub_cards_read ON public.aub_cards FOR SELECT TO authenticated
  USING(owner_id = auth.uid() OR aub_private.owner_access());

DROP POLICY IF EXISTS aub_card_spends_read ON public.aub_card_spends;
CREATE POLICY aub_card_spends_read ON public.aub_card_spends FOR SELECT TO authenticated
  USING(owner_id = auth.uid() OR aub_private.owner_access());

DROP POLICY IF EXISTS aub_security_events_read ON public.aub_security_events;
CREATE POLICY aub_security_events_read ON public.aub_security_events FOR SELECT TO authenticated
  USING(user_id = auth.uid() OR aub_private.owner_access());

REVOKE ALL ON public.aub_cards, public.aub_card_spends, public.aub_security_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.aub_cards, public.aub_card_spends, public.aub_security_events TO authenticated;

-- Existing aub_money_* grants are re-applied defensively so a partial earlier
-- run cannot leave the ledger unreadable.
REVOKE ALL ON public.aub_money_accounts, public.aub_money_transactions, public.aub_money_entries,
  public.aub_money_requests, public.aub_money_advances FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.aub_money_accounts, public.aub_money_transactions, public.aub_money_entries,
  public.aub_money_requests, public.aub_money_advances TO authenticated;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA aub_private FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION aub_private.owner_access(), aub_private.can_read_transaction(uuid),
  aub_private.can_read_money_tx(uuid) TO authenticated;

DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND (p.proname LIKE 'aub_money_%' OR p.proname LIKE 'aub_currency_%'
        OR p.proname LIKE 'aub_card_%' OR p.proname LIKE 'aub_passkey_%') LOOP
  EXECUTE 'REVOKE ALL ON FUNCTION '||f.sig||' FROM PUBLIC,anon,authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION '||f.sig||' TO authenticated';
 END LOOP;
END $$;

-- ── 14. Retire the last test-named ledger column ──────────────────────────
-- aub_money_accounts.test_funds is a constant-true flag: the CHECK forces it
-- true and no function, RPC, snapshot field or UI reads it. Rename it so the
-- ledger carries no test-named field. The guard makes a re-run a no-op, and
-- PostgreSQL rewrites the dependent CHECK constraint along with the column.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM information_schema.columns
   WHERE table_schema='public' AND table_name='aub_money_accounts'
         AND column_name='test_funds') THEN
  ALTER TABLE public.aub_money_accounts RENAME COLUMN test_funds TO account_funds;
 END IF;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
