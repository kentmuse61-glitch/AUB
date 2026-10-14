-- AUB account platform: verified accounts and a non-redeemable credit ledger.
-- Run once in YOUR Supabase project's SQL Editor. No service-role key in the SPA.
-- AUB credits have no cash value. This does not integrate banking/payment rails.
BEGIN;
CREATE SCHEMA IF NOT EXISTS aub_private;
REVOKE ALL ON SCHEMA aub_private FROM PUBLIC, anon, authenticated;
CREATE SEQUENCE IF NOT EXISTS aub_private.account_sequence START 100001;
CREATE TABLE IF NOT EXISTS aub_private.settings (
  id boolean PRIMARY KEY DEFAULT true CHECK(id),
  owner_email text NOT NULL DEFAULT 'tlbutly@gmail.com',
  registration_open boolean NOT NULL DEFAULT false,
  announcement text NOT NULL DEFAULT '' CHECK(length(announcement) <= 240),
  maintenance boolean NOT NULL DEFAULT false
);
INSERT INTO aub_private.settings(id) VALUES(true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.aub_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  email text NOT NULL, full_name text NOT NULL CHECK(length(full_name) BETWEEN 2 AND 120),
  phone text NOT NULL DEFAULT '' CHECK(length(phone) <= 25),
  role text NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','owner')),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','suspended')),
  decision_reason text NOT NULL DEFAULT '',
  terms_version text NOT NULL DEFAULT '2026-10-14',
  consent_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.aub_wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES public.aub_profiles(id),
  kind text NOT NULL CHECK(kind IN ('customer','treasury','issuance')),
  account_number text NOT NULL UNIQUE DEFAULT 'AUB-' || lpad(nextval('aub_private.account_sequence')::text,10,'0'),
  balance numeric(18,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_id,kind),
  CHECK((kind='issuance' AND owner_id IS NULL AND balance<=0) OR (kind<>'issuance' AND owner_id IS NOT NULL AND balance>=0 AND balance<=1000000000000))
);
CREATE UNIQUE INDEX IF NOT EXISTS aub_system_wallet_unique ON public.aub_wallets(kind) WHERE kind IN ('treasury','issuance');
CREATE TABLE IF NOT EXISTS public.aub_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE DEFAULT 'AUB-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
  actor_id uuid NOT NULL REFERENCES public.aub_profiles(id),
  idempotency_key uuid NOT NULL, kind text NOT NULL,
  amount numeric(18,2) NOT NULL CHECK(amount>0),
  note text NOT NULL DEFAULT '' CHECK(length(note)<=500),
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(actor_id,idempotency_key)
);
CREATE TABLE IF NOT EXISTS public.aub_entries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id uuid NOT NULL REFERENCES public.aub_transactions(id),
  wallet_id uuid NOT NULL REFERENCES public.aub_wallets(id),
  delta numeric(18,2) NOT NULL CHECK(delta<>0)
);
CREATE INDEX IF NOT EXISTS aub_entries_wallet_idx ON public.aub_entries(wallet_id,transaction_id);
CREATE TABLE IF NOT EXISTS public.aub_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.aub_profiles(id),
  kind text NOT NULL CHECK(kind IN ('topup','advance','withdrawal')),
  amount numeric(18,2) NOT NULL CHECK(amount>0 AND amount<=10000000),
  note text NOT NULL DEFAULT '' CHECK(length(note)<=500),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined')),
  decision_reason text NOT NULL DEFAULT '', transaction_id uuid REFERENCES public.aub_transactions(id),
  decided_by uuid REFERENCES public.aub_profiles(id), decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), idempotency_key uuid NOT NULL,
  UNIQUE(user_id,idempotency_key)
);
CREATE TABLE IF NOT EXISTS public.aub_advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.aub_profiles(id),
  request_id uuid NOT NULL UNIQUE REFERENCES public.aub_requests(id),
  principal numeric(18,2) NOT NULL CHECK(principal>0), outstanding numeric(18,2) NOT NULL CHECK(outstanding>=0),
  created_at timestamptz NOT NULL DEFAULT now(), CHECK(outstanding<=principal)
);
CREATE TABLE IF NOT EXISTS public.aub_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES public.aub_profiles(id), action text NOT NULL,
  target text NOT NULL, details jsonb NOT NULL DEFAULT '{}'::jsonb, at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.aub_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.aub_profiles(id),
  subject text NOT NULL CHECK(length(subject) BETWEEN 3 AND 140),
  status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.aub_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ticket_id uuid NOT NULL REFERENCES public.aub_tickets(id),
  author_id uuid NOT NULL REFERENCES public.aub_profiles(id),
  author_role text NOT NULL CHECK(author_role IN ('customer','owner')),
  body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS aub_private.rate_counters (
  user_id uuid NOT NULL, action text NOT NULL, day date NOT NULL DEFAULT current_date, hits int NOT NULL DEFAULT 1,
  PRIMARY KEY(user_id,action,day)
);

CREATE OR REPLACE FUNCTION aub_private.owner_identity() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.users u JOIN public.aub_profiles p ON p.id=u.id JOIN aub_private.settings s ON s.id
 WHERE u.id=auth.uid() AND lower(u.email)=lower(s.owner_email) AND u.email_confirmed_at IS NOT NULL
 AND p.role='owner' AND p.status='approved');
$$;
CREATE OR REPLACE FUNCTION aub_private.owner_access() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT aub_private.owner_identity() AND coalesce(auth.jwt()->>'aal','')='aal2';
$$;
CREATE OR REPLACE FUNCTION aub_private.require_owner() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT aub_private.owner_identity() THEN RAISE EXCEPTION 'OWNER_ACCESS_REQUIRED' USING ERRCODE='42501'; END IF;
 IF NOT aub_private.owner_access() THEN RAISE EXCEPTION 'OWNER_MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 RETURN auth.uid();
END; $$;
CREATE OR REPLACE FUNCTION aub_private.require_customer(p_allow_pending boolean DEFAULT false) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.aub_profiles;
BEGIN
 SELECT * INTO p FROM public.aub_profiles WHERE id=auth.uid();
 IF p.id IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p.id AND email_confirmed_at IS NOT NULL) THEN
   RAISE EXCEPTION 'VERIFIED_SIGN_IN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p.role='owner' AND NOT aub_private.owner_access() THEN RAISE EXCEPTION 'OWNER_MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p.status<>'approved' AND NOT(p_allow_pending AND p.status='pending') THEN
   RAISE EXCEPTION 'ACCOUNT_APPROVAL_REQUIRED' USING ERRCODE='42501'; END IF;
 RETURN p.id;
END; $$;
CREATE OR REPLACE FUNCTION aub_private.rate_limit(p_action text,p_limit int) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n int;
BEGIN
 INSERT INTO aub_private.rate_counters(user_id,action,day) VALUES(auth.uid(),p_action,current_date)
 ON CONFLICT(user_id,action,day) DO UPDATE SET hits=aub_private.rate_counters.hits+1 RETURNING hits INTO n;
 IF n>p_limit THEN RAISE EXCEPTION 'DAILY_REQUEST_LIMIT'; END IF;
END; $$;
CREATE OR REPLACE FUNCTION aub_private.check_writes() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN IF (SELECT maintenance FROM aub_private.settings WHERE id) THEN RAISE EXCEPTION 'MAINTENANCE_ACTIVE'; END IF; END; $$;
CREATE OR REPLACE FUNCTION aub_private.write_audit(p_action text,p_target text,p_details jsonb DEFAULT '{}'::jsonb) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 INSERT INTO public.aub_audit(actor_id,action,target,details) VALUES(auth.uid(),p_action,p_target,p_details);
$$;

-- Signed-in identity metadata cannot set a role, status, balance or email verification.
CREATE OR REPLACE FUNCTION aub_private.sync_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE is_designated boolean; is_verified_owner boolean; label text;
BEGIN
 SELECT lower(NEW.email)=lower(owner_email) INTO is_designated FROM aub_private.settings WHERE id;
 is_verified_owner := is_designated AND NEW.email_confirmed_at IS NOT NULL;
 IF TG_OP='INSERT' AND NOT is_designated AND NOT(SELECT registration_open FROM aub_private.settings WHERE id) THEN
   RAISE EXCEPTION 'REGISTRATION_CLOSED'; END IF;
 IF TG_OP='INSERT' AND NOT is_designated AND coalesce(NEW.raw_user_meta_data->>'terms_accepted','false')<>'true' THEN
   RAISE EXCEPTION 'TERMS_CONSENT_REQUIRED'; END IF;
 label := left(trim(coalesce(NEW.raw_user_meta_data->>'full_name','Account holder')),120);
 IF length(label)<2 THEN label:='Account holder'; END IF;
 INSERT INTO public.aub_profiles(id,email,full_name,phone,role,status)
 VALUES(NEW.id,NEW.email,label,left(coalesce(NEW.raw_user_meta_data->>'phone',''),25),
   CASE WHEN is_verified_owner THEN 'owner' ELSE 'customer' END,
   CASE WHEN is_verified_owner THEN 'approved' ELSE 'pending' END)
 ON CONFLICT(id) DO UPDATE SET email=EXCLUDED.email,
   role=CASE WHEN is_verified_owner THEN 'owner' ELSE 'customer' END,
   status=CASE WHEN is_verified_owner THEN 'approved' WHEN public.aub_profiles.role='owner' THEN 'pending' ELSE public.aub_profiles.status END;
 IF is_verified_owner THEN
   INSERT INTO public.aub_wallets(owner_id,kind) VALUES(NEW.id,'treasury') ON CONFLICT DO NOTHING;
   UPDATE public.aub_wallets SET owner_id=NEW.id WHERE kind='treasury';
   INSERT INTO public.aub_wallets(owner_id,kind) VALUES(NULL,'issuance') ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS aub_auth_created ON auth.users;
DROP TRIGGER IF EXISTS aub_auth_verified ON auth.users;
CREATE TRIGGER aub_auth_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION aub_private.sync_identity();
CREATE TRIGGER aub_auth_verified AFTER UPDATE OF email,email_confirmed_at ON auth.users FOR EACH ROW EXECUTE FUNCTION aub_private.sync_identity();
-- A verified designated account that already exists can be bootstrapped without inventing verification.
INSERT INTO public.aub_profiles(id,email,full_name,role,status)
SELECT id,email,left(coalesce(raw_user_meta_data->>'full_name','AUB Owner'),120),'owner','approved'
FROM auth.users WHERE lower(email)='tlbutly@gmail.com' AND email_confirmed_at IS NOT NULL
ON CONFLICT(id) DO UPDATE SET role='owner',status='approved';
INSERT INTO public.aub_wallets(owner_id,kind) SELECT id,'treasury' FROM public.aub_profiles WHERE role='owner' ON CONFLICT DO NOTHING;
INSERT INTO public.aub_wallets(owner_id,kind) VALUES(NULL,'issuance') ON CONFLICT DO NOTHING;

-- Ledger posting locks accounts in a consistent order, rejects overdrafts and uses database decimals.
CREATE OR REPLACE FUNCTION aub_private.post(p_from uuid,p_to uuid,p_amount numeric,p_kind text,p_note text,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_id uuid; source public.aub_wallets; destination public.aub_wallets;
BEGIN
 IF p_key IS NULL OR p_from=p_to OR p_amount IS NULL OR p_amount<=0 OR p_amount>10000000 OR p_amount<>round(p_amount,2) THEN RAISE EXCEPTION 'INVALID_TRANSFER'; END IF;
 SELECT id INTO v_id FROM public.aub_transactions WHERE actor_id=auth.uid() AND idempotency_key=p_key;
 IF v_id IS NOT NULL THEN RETURN v_id; END IF;
 PERFORM id FROM public.aub_wallets WHERE id IN(p_from,p_to) ORDER BY id FOR UPDATE;
 -- Recheck after acquiring locks for concurrent retries using the same key.
 SELECT id INTO v_id FROM public.aub_transactions WHERE actor_id=auth.uid() AND idempotency_key=p_key;
 IF v_id IS NOT NULL THEN RETURN v_id; END IF;
 SELECT * INTO source FROM public.aub_wallets WHERE id=p_from;
 SELECT * INTO destination FROM public.aub_wallets WHERE id=p_to;
 IF source.id IS NULL OR destination.id IS NULL OR destination.kind='issuance' THEN RAISE EXCEPTION 'ACCOUNT_NOT_FOUND'; END IF;
 IF source.kind<>'issuance' AND source.balance<p_amount THEN RAISE EXCEPTION 'INSUFFICIENT_CREDITS'; END IF;
 INSERT INTO public.aub_transactions(actor_id,idempotency_key,kind,amount,note)
 VALUES(auth.uid(),p_key,p_kind,p_amount,left(coalesce(p_note,''),500)) RETURNING id INTO v_id;
 INSERT INTO public.aub_entries(transaction_id,wallet_id,delta) VALUES(v_id,p_from,-p_amount),(v_id,p_to,p_amount);
 UPDATE public.aub_wallets SET balance=balance-p_amount WHERE id=p_from;
 UPDATE public.aub_wallets SET balance=balance+p_amount WHERE id=p_to;
 PERFORM aub_private.write_audit('ledger.'||p_kind,v_id::text,jsonb_build_object('amount',p_amount,'from',p_from,'to',p_to));
 RETURN v_id;
END; $$;
-- Enforce a balanced, exactly two-entry transaction before commit, even on direct privileged writes.
CREATE OR REPLACE FUNCTION aub_private.enforce_balanced() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (SELECT count(*) FROM public.aub_entries WHERE transaction_id=NEW.transaction_id)<>2
 OR (SELECT sum(delta) FROM public.aub_entries WHERE transaction_id=NEW.transaction_id)<>0 THEN RAISE EXCEPTION 'UNBALANCED_LEDGER'; END IF;
 RETURN NULL;
END; $$;
DROP TRIGGER IF EXISTS aub_balanced ON public.aub_entries;
CREATE CONSTRAINT TRIGGER aub_balanced AFTER INSERT ON public.aub_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION aub_private.enforce_balanced();
CREATE OR REPLACE FUNCTION aub_private.immutable_record() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN RAISE EXCEPTION 'APPEND_ONLY_RECORD'; END; $$;
DROP TRIGGER IF EXISTS aub_entries_immutable ON public.aub_entries;
DROP TRIGGER IF EXISTS aub_transactions_immutable ON public.aub_transactions;
DROP TRIGGER IF EXISTS aub_audit_immutable ON public.aub_audit;
CREATE TRIGGER aub_entries_immutable BEFORE UPDATE OR DELETE ON public.aub_entries FOR EACH ROW EXECUTE FUNCTION aub_private.immutable_record();
CREATE TRIGGER aub_transactions_immutable BEFORE UPDATE OR DELETE ON public.aub_transactions FOR EACH ROW EXECUTE FUNCTION aub_private.immutable_record();
CREATE TRIGGER aub_audit_immutable BEFORE UPDATE OR DELETE ON public.aub_audit FOR EACH ROW EXECUTE FUNCTION aub_private.immutable_record();

CREATE OR REPLACE FUNCTION public.aub_health() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('schema_version',1,'registration_open',registration_open,'maintenance',maintenance,'announcement',announcement,'unit','AUB credits','cash_value',false) FROM aub_private.settings WHERE id;
$$;
CREATE OR REPLACE FUNCTION public.aub_customer_snapshot() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
 uid:=aub_private.require_customer(true);
 RETURN jsonb_build_object(
 'profile',(SELECT to_jsonb(p) FROM public.aub_profiles p WHERE id=uid),
 'wallet',(SELECT to_jsonb(w) FROM public.aub_wallets w WHERE owner_id=uid AND kind IN('customer','treasury') LIMIT 1),
 'transactions',coalesce((SELECT jsonb_agg(x ORDER BY x.created_at DESC) FROM (SELECT t.*,e.delta FROM public.aub_transactions t JOIN public.aub_entries e ON e.transaction_id=t.id JOIN public.aub_wallets w ON w.id=e.wallet_id WHERE w.owner_id=uid ORDER BY t.created_at DESC LIMIT 100) x),'[]'::jsonb),
 'requests',coalesce((SELECT jsonb_agg(r ORDER BY r.created_at DESC) FROM public.aub_requests r WHERE user_id=uid),'[]'::jsonb),
 'advances',coalesce((SELECT jsonb_agg(a) FROM public.aub_advances a WHERE user_id=uid),'[]'::jsonb),
 'tickets',coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC) FROM public.aub_tickets t WHERE user_id=uid),'[]'::jsonb));
END; $$;
CREATE OR REPLACE FUNCTION public.aub_lookup(p_account text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM aub_private.require_customer(); PERFORM aub_private.rate_limit('lookup',100);
 SELECT jsonb_build_object('account_number',w.account_number,'name',p.full_name) INTO result
 FROM public.aub_wallets w JOIN public.aub_profiles p ON p.id=w.owner_id
 WHERE w.account_number=upper(trim(p_account)) AND p.status='approved' AND w.kind='customer';
 IF result IS NULL THEN RAISE EXCEPTION 'RECIPIENT_NOT_FOUND'; END IF; RETURN result;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_transfer(p_account text,p_amount numeric,p_note text,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; src uuid; dest uuid;
BEGIN
 uid:=aub_private.require_customer(); PERFORM aub_private.check_writes(); PERFORM aub_private.rate_limit('transfer',50);
 SELECT id INTO src FROM public.aub_wallets WHERE owner_id=uid AND kind='customer';
 SELECT w.id INTO dest FROM public.aub_wallets w JOIN public.aub_profiles p ON p.id=w.owner_id
 WHERE w.account_number=upper(trim(p_account)) AND w.kind='customer' AND p.status='approved';
 RETURN aub_private.post(src,dest,p_amount,'transfer',p_note,p_key);
END; $$;
CREATE OR REPLACE FUNCTION public.aub_submit_request(p_kind text,p_amount numeric,p_note text,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; result uuid;
BEGIN
 uid:=aub_private.require_customer(); PERFORM aub_private.check_writes(); PERFORM aub_private.rate_limit('request',20);
 IF p_kind NOT IN('topup','advance','withdrawal') OR p_amount IS NULL OR p_amount<=0 OR p_amount<>round(p_amount,2) OR p_key IS NULL THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
 INSERT INTO public.aub_requests(user_id,kind,amount,note,idempotency_key) VALUES(uid,p_kind,p_amount,left(coalesce(p_note,''),500),p_key)
 ON CONFLICT(user_id,idempotency_key) DO UPDATE SET idempotency_key=EXCLUDED.idempotency_key RETURNING id INTO result;
 RETURN result;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_repay(p_advance uuid,p_amount numeric,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; a public.aub_advances; src uuid; dest uuid; tx uuid;
BEGIN
 uid:=aub_private.require_customer(); PERFORM aub_private.check_writes();
 SELECT id INTO tx FROM public.aub_transactions WHERE actor_id=uid AND idempotency_key=p_key;
 IF tx IS NOT NULL THEN RETURN tx; END IF;
 SELECT * INTO a FROM public.aub_advances WHERE id=p_advance AND user_id=uid FOR UPDATE;
 SELECT id INTO tx FROM public.aub_transactions WHERE actor_id=uid AND idempotency_key=p_key;
 IF tx IS NOT NULL THEN RETURN tx; END IF;
 IF a.id IS NULL OR p_amount>a.outstanding THEN RAISE EXCEPTION 'INVALID_REPAYMENT'; END IF;
 SELECT id INTO src FROM public.aub_wallets WHERE owner_id=uid AND kind='customer'; SELECT id INTO dest FROM public.aub_wallets WHERE kind='treasury';
 tx:=aub_private.post(src,dest,p_amount,'repayment','AUB credit advance repayment',p_key);
 UPDATE public.aub_advances SET outstanding=outstanding-p_amount WHERE id=a.id; RETURN tx;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_update_profile(p_name text,p_phone text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM aub_private.require_customer(true);
 UPDATE public.aub_profiles SET full_name=trim(p_name),phone=trim(coalesce(p_phone,'')) WHERE id=auth.uid();
END; $$;

CREATE OR REPLACE FUNCTION public.aub_admin_snapshot() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM aub_private.require_owner();
 RETURN jsonb_build_object(
 'customers',coalesce((SELECT jsonb_agg(to_jsonb(p)||jsonb_build_object('email_verified',u.email_confirmed_at IS NOT NULL) ORDER BY p.created_at DESC) FROM public.aub_profiles p JOIN auth.users u ON u.id=p.id WHERE p.role='customer'),'[]'::jsonb),
 'wallets',coalesce((SELECT jsonb_agg(w) FROM public.aub_wallets w WHERE kind<>'issuance'),'[]'::jsonb),
 'transactions',coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC) FROM(SELECT * FROM public.aub_transactions ORDER BY created_at DESC LIMIT 500)t),'[]'::jsonb),
 'requests',coalesce((SELECT jsonb_agg(r ORDER BY r.created_at DESC) FROM public.aub_requests r),'[]'::jsonb),
 'advances',coalesce((SELECT jsonb_agg(a) FROM public.aub_advances a),'[]'::jsonb),
 'audit',coalesce((SELECT jsonb_agg(a ORDER BY a.at DESC) FROM(SELECT * FROM public.aub_audit ORDER BY at DESC LIMIT 500)a),'[]'::jsonb),
 'tickets',coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC) FROM public.aub_tickets t),'[]'::jsonb),
 'settings',(SELECT to_jsonb(s)-'owner_email' FROM aub_private.settings s WHERE id));
END; $$;
CREATE OR REPLACE FUNCTION public.aub_decide_customer(p_user uuid,p_status text,p_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.aub_profiles;
BEGIN
 PERFORM aub_private.require_owner();
 IF p_status NOT IN('approved','rejected','suspended') OR length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'DECISION_REASON_REQUIRED'; END IF;
 SELECT * INTO p FROM public.aub_profiles WHERE id=p_user AND role='customer' FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'CUSTOMER_NOT_FOUND'; END IF;
 IF p_status='approved' AND NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'CUSTOMER_EMAIL_NOT_VERIFIED'; END IF;
 UPDATE public.aub_profiles SET status=p_status,decision_reason=left(p_reason,500) WHERE id=p_user;
 IF p_status='approved' THEN INSERT INTO public.aub_wallets(owner_id,kind) VALUES(p_user,'customer') ON CONFLICT DO NOTHING; END IF;
 PERFORM aub_private.write_audit('customer.'||p_status,p_user::text,jsonb_build_object('reason',p_reason));
END; $$;
CREATE OR REPLACE FUNCTION public.aub_issue_credits(p_amount numeric,p_reason text,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE src uuid; dest uuid;
BEGIN
 PERFORM aub_private.require_owner();
 IF length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'DECISION_REASON_REQUIRED'; END IF;
 SELECT id INTO src FROM public.aub_wallets WHERE kind='issuance'; SELECT id INTO dest FROM public.aub_wallets WHERE kind='treasury';
 RETURN aub_private.post(src,dest,p_amount,'issuance',p_reason,p_key);
END; $$;
CREATE OR REPLACE FUNCTION public.aub_allocate(p_user uuid,p_amount numeric,p_reason text,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE src uuid; dest uuid;
BEGIN
 PERFORM aub_private.require_owner();
 IF length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'DECISION_REASON_REQUIRED'; END IF;
 SELECT id INTO src FROM public.aub_wallets WHERE kind='treasury';
 SELECT w.id INTO dest FROM public.aub_wallets w JOIN public.aub_profiles p ON p.id=w.owner_id WHERE p.id=p_user AND p.status='approved' AND w.kind='customer';
 RETURN aub_private.post(src,dest,p_amount,'allocation',p_reason,p_key);
END; $$;
CREATE OR REPLACE FUNCTION public.aub_decide_request(p_request uuid,p_decision text,p_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; r public.aub_requests; cust uuid; treasury uuid; tx uuid;
BEGIN
 actor:=aub_private.require_owner();
 IF p_decision NOT IN('approved','declined') OR length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'DECISION_REASON_REQUIRED'; END IF;
 SELECT * INTO r FROM public.aub_requests WHERE id=p_request FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'REQUEST_NOT_FOUND'; END IF;
 IF r.status<>'pending' THEN RETURN r.transaction_id; END IF;
 IF p_decision='approved' THEN
   SELECT w.id INTO cust FROM public.aub_wallets w JOIN public.aub_profiles p ON p.id=w.owner_id WHERE p.id=r.user_id AND p.status='approved' AND w.kind='customer';
   SELECT id INTO treasury FROM public.aub_wallets WHERE kind='treasury';
   IF r.kind='withdrawal' THEN tx:=aub_private.post(cust,treasury,r.amount,'credit_return',p_reason,r.id);
   ELSE tx:=aub_private.post(treasury,cust,r.amount,r.kind,p_reason,r.id); END IF;
   IF r.kind='advance' THEN INSERT INTO public.aub_advances(user_id,request_id,principal,outstanding) VALUES(r.user_id,r.id,r.amount,r.amount); END IF;
 END IF;
 UPDATE public.aub_requests SET status=p_decision,decision_reason=left(p_reason,500),transaction_id=tx,decided_by=actor,decided_at=now() WHERE id=r.id;
 PERFORM aub_private.write_audit('request.'||p_decision,r.id::text,jsonb_build_object('reason',p_reason)); RETURN tx;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_save_settings(p_registration boolean,p_maintenance boolean,p_announcement text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM aub_private.require_owner();
 UPDATE aub_private.settings SET registration_open=p_registration,maintenance=p_maintenance,announcement=left(coalesce(p_announcement,''),240) WHERE id;
 PERFORM aub_private.write_audit('settings.updated','system',jsonb_build_object('registration_open',p_registration,'maintenance',p_maintenance));
END; $$;

CREATE OR REPLACE FUNCTION public.aub_create_ticket(p_subject text,p_body text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; tid uuid;
BEGIN
 uid:=aub_private.require_customer(true); PERFORM aub_private.rate_limit('ticket',10);
 INSERT INTO public.aub_tickets(user_id,subject) VALUES(uid,trim(p_subject)) RETURNING id INTO tid;
 INSERT INTO public.aub_messages(ticket_id,author_id,author_role,body) VALUES(tid,uid,'customer',trim(p_body)); RETURN tid;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_ticket_messages(p_ticket uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM aub_private.require_customer(true);
 IF NOT EXISTS(SELECT 1 FROM public.aub_tickets WHERE id=p_ticket AND(user_id=auth.uid() OR aub_private.owner_access())) THEN RAISE EXCEPTION 'TICKET_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(m ORDER BY created_at) FROM public.aub_messages m WHERE ticket_id=p_ticket),'[]'::jsonb);
END; $$;
CREATE OR REPLACE FUNCTION public.aub_send_message(p_ticket uuid,p_body text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; is_staff boolean;
BEGIN
 uid:=aub_private.require_customer(true); is_staff:=aub_private.owner_access(); PERFORM aub_private.rate_limit('message',100);
 IF NOT EXISTS(SELECT 1 FROM public.aub_tickets WHERE id=p_ticket AND status='open' AND(user_id=uid OR is_staff)) THEN RAISE EXCEPTION 'TICKET_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 INSERT INTO public.aub_messages(ticket_id,author_id,author_role,body) VALUES(p_ticket,uid,CASE WHEN is_staff THEN 'owner' ELSE 'customer' END,trim(p_body));
 IF is_staff THEN PERFORM aub_private.write_audit('support.replied',p_ticket::text); END IF;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_resolve_ticket(p_ticket uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM aub_private.require_owner(); UPDATE public.aub_tickets SET status='resolved' WHERE id=p_ticket;
 PERFORM aub_private.write_audit('support.resolved',p_ticket::text);
END; $$;

-- RLS covers direct PostgREST reads as well as role-checked RPC functions.
ALTER TABLE public.aub_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_messages ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION aub_private.can_read_transaction(p_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT aub_private.owner_access() OR EXISTS(SELECT 1 FROM public.aub_entries e JOIN public.aub_wallets w ON w.id=e.wallet_id WHERE e.transaction_id=p_id AND w.owner_id=auth.uid() AND w.kind='customer');
$$;
DROP POLICY IF EXISTS aub_profile_read ON public.aub_profiles;
CREATE POLICY aub_profile_read ON public.aub_profiles FOR SELECT TO authenticated USING(id=auth.uid() OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_wallet_read ON public.aub_wallets;
CREATE POLICY aub_wallet_read ON public.aub_wallets FOR SELECT TO authenticated USING(kind<>'issuance' AND((kind='customer' AND owner_id=auth.uid()) OR aub_private.owner_access()));
DROP POLICY IF EXISTS aub_tx_read ON public.aub_transactions;
CREATE POLICY aub_tx_read ON public.aub_transactions FOR SELECT TO authenticated USING(aub_private.can_read_transaction(id));
DROP POLICY IF EXISTS aub_entry_read ON public.aub_entries;
CREATE POLICY aub_entry_read ON public.aub_entries FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.aub_wallets WHERE id=wallet_id AND owner_id=auth.uid() AND kind='customer') OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_request_read ON public.aub_requests;
CREATE POLICY aub_request_read ON public.aub_requests FOR SELECT TO authenticated USING(user_id=auth.uid() OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_advance_read ON public.aub_advances;
CREATE POLICY aub_advance_read ON public.aub_advances FOR SELECT TO authenticated USING(user_id=auth.uid() OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_audit_read ON public.aub_audit;
CREATE POLICY aub_audit_read ON public.aub_audit FOR SELECT TO authenticated USING(aub_private.owner_access());
DROP POLICY IF EXISTS aub_ticket_read ON public.aub_tickets;
CREATE POLICY aub_ticket_read ON public.aub_tickets FOR SELECT TO authenticated USING(user_id=auth.uid() OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_message_read ON public.aub_messages;
CREATE POLICY aub_message_read ON public.aub_messages FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.aub_tickets WHERE id=ticket_id AND(user_id=auth.uid() OR aub_private.owner_access())));
REVOKE ALL ON ALL TABLES IN SCHEMA aub_private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA aub_private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA aub_private FROM PUBLIC, anon, authenticated;
-- Policy helpers may be called, but expose booleans only; mutating internals remain inaccessible.
GRANT USAGE ON SCHEMA aub_private TO authenticated;
GRANT EXECUTE ON FUNCTION aub_private.owner_access(),aub_private.can_read_transaction(uuid) TO authenticated;
REVOKE ALL ON public.aub_profiles,public.aub_wallets,public.aub_transactions,public.aub_entries,public.aub_requests,public.aub_advances,public.aub_audit,public.aub_tickets,public.aub_messages FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.aub_profiles,public.aub_wallets,public.aub_transactions,public.aub_entries,public.aub_requests,public.aub_advances,public.aub_audit,public.aub_tickets,public.aub_messages TO authenticated;
-- Explicitly allow only public entrypoints. Never grant function access through a blanket schema grant.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'aub_%' LOOP
  EXECUTE 'REVOKE ALL ON FUNCTION '||f.signature||' FROM PUBLIC,anon,authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION '||f.signature||' TO authenticated';
 END LOOP;
END; $$;
GRANT EXECUTE ON FUNCTION public.aub_health() TO anon;
COMMIT;
