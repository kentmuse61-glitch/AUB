-- Run in your own authenticated Supabase SQL Editor.
-- Additive GHS/USD evaluation ledger + explicit opening of customer signup.
-- Old records remain unchanged; no real cash or FX is activated.

-- AAUB GHS/USD evaluation ledger, additive upgrade after 202610140001.
-- Preserves every original unit-wallet/transaction. DOES NOT convert old units
-- into cedis/dollars. New GHS and USD accounts start at zero; no FX or real payout.
BEGIN;
CREATE SEQUENCE IF NOT EXISTS aub_private.money_account_sequence START 200001;
CREATE TABLE IF NOT EXISTS public.aub_money_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid REFERENCES public.aub_profiles(id),
 kind text NOT NULL CHECK(kind IN ('customer','treasury','issuance')),
 currency text NOT NULL CHECK(currency IN ('GHS','USD')),
 account_number text NOT NULL UNIQUE,
 balance numeric NOT NULL DEFAULT 0 CHECK(balance::text NOT IN('NaN','Infinity','-Infinity') AND balance=round(balance,2)),
 held numeric NOT NULL DEFAULT 0 CHECK(held>=0 AND held::text NOT IN('NaN','Infinity','-Infinity') AND held=round(held,2)),
 test_funds boolean NOT NULL DEFAULT true CHECK(test_funds),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(owner_id,kind,currency),
 CHECK((kind='issuance' AND owner_id IS NULL AND balance<=0 AND held=0) OR
       (kind<>'issuance' AND owner_id IS NOT NULL AND balance>=0 AND held<=balance))
);
CREATE UNIQUE INDEX IF NOT EXISTS aub_money_system_account ON public.aub_money_accounts(kind,currency) WHERE kind IN ('treasury','issuance');
CREATE TABLE IF NOT EXISTS public.aub_money_transactions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 reference text NOT NULL UNIQUE DEFAULT 'AAUB-TST-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
 actor_id uuid NOT NULL REFERENCES public.aub_profiles(id), idempotency_key uuid NOT NULL,
 currency text NOT NULL CHECK(currency IN ('GHS','USD')),kind text NOT NULL,
 amount numeric NOT NULL CHECK(amount>0 AND amount::text NOT IN('NaN','Infinity','-Infinity') AND amount=round(amount,2)),note text NOT NULL DEFAULT '' CHECK(length(note)<=500),
 created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(actor_id,idempotency_key)
);
CREATE TABLE IF NOT EXISTS public.aub_money_entries (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 transaction_id uuid NOT NULL REFERENCES public.aub_money_transactions(id),
 account_id uuid NOT NULL REFERENCES public.aub_money_accounts(id),delta numeric NOT NULL CHECK(delta<>0 AND delta::text NOT IN('NaN','Infinity','-Infinity') AND delta=round(delta,2))
);
CREATE INDEX IF NOT EXISTS aub_money_entries_account ON public.aub_money_entries(account_id,transaction_id);
CREATE TABLE IF NOT EXISTS public.aub_money_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES public.aub_profiles(id),
 currency text NOT NULL CHECK(currency IN ('GHS','USD')),kind text NOT NULL CHECK(kind IN ('topup','advance','withdrawal')),
 amount numeric(18,2) NOT NULL CHECK(amount>0 AND amount<=10000000),note text NOT NULL DEFAULT '' CHECK(length(note)<=500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined','settled')),
 decision_reason text NOT NULL DEFAULT '', transaction_id uuid REFERENCES public.aub_money_transactions(id),
 decided_by uuid REFERENCES public.aub_profiles(id),decided_at timestamptz,settled_at timestamptz,
 settlement_reference text UNIQUE,settlement_method text,
 created_at timestamptz NOT NULL DEFAULT now(),idempotency_key uuid NOT NULL,UNIQUE(user_id,idempotency_key)
);
CREATE TABLE IF NOT EXISTS public.aub_money_advances (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES public.aub_profiles(id),
 request_id uuid NOT NULL UNIQUE REFERENCES public.aub_money_requests(id),currency text NOT NULL CHECK(currency IN ('GHS','USD')),
 principal numeric(18,2) NOT NULL CHECK(principal>0),outstanding numeric(18,2) NOT NULL CHECK(outstanding>=0),
 created_at timestamptz NOT NULL DEFAULT now(),CHECK(outstanding<=principal)
);
CREATE OR REPLACE FUNCTION aub_private.money_number() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.account_number IS NULL OR NEW.account_number='' THEN NEW.account_number:='AAUB-TST-'||NEW.currency||'-'||lpad(nextval('aub_private.money_account_sequence')::text,10,'0'); END IF;
 RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS aub_money_number ON public.aub_money_accounts;
CREATE TRIGGER aub_money_number BEFORE INSERT ON public.aub_money_accounts FOR EACH ROW EXECUTE FUNCTION aub_private.money_number();
CREATE OR REPLACE FUNCTION aub_private.ensure_money_accounts(p_user uuid,p_kind text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.aub_money_accounts(owner_id,kind,currency,account_number)
 SELECT p_user,p_kind,currency,'' FROM (VALUES('GHS'),('USD')) c(currency) ON CONFLICT DO NOTHING;
END; $$;
CREATE OR REPLACE FUNCTION aub_private.money_profile_ready() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status='approved' THEN
  IF NEW.role='owner' THEN
   PERFORM aub_private.ensure_money_accounts(NEW.id,'treasury');
   UPDATE public.aub_money_accounts SET owner_id=NEW.id WHERE kind='treasury';
  ELSE PERFORM aub_private.ensure_money_accounts(NEW.id,'customer'); END IF;
 END IF; RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS aub_money_profile_ready ON public.aub_profiles;
CREATE TRIGGER aub_money_profile_ready AFTER INSERT OR UPDATE ON public.aub_profiles FOR EACH ROW EXECUTE FUNCTION aub_private.money_profile_ready();
-- Existing approved identities get NEW zero-valued accounts. Old balances stay in old tables.
DO $$ DECLARE p record; BEGIN
 FOR p IN SELECT id,role FROM public.aub_profiles WHERE status='approved' LOOP
  PERFORM aub_private.ensure_money_accounts(p.id,CASE WHEN p.role='owner' THEN 'treasury' ELSE 'customer' END);
 END LOOP;
END; $$;
INSERT INTO public.aub_money_accounts(owner_id,kind,currency,account_number) VALUES(NULL,'issuance','GHS',''),(NULL,'issuance','USD','') ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION aub_private.require_currency(p_currency text) RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
BEGIN IF p_currency IS NULL OR p_currency NOT IN('GHS','USD') THEN RAISE EXCEPTION 'INVALID_CURRENCY'; END IF; RETURN p_currency; END; $$;
CREATE OR REPLACE FUNCTION aub_private.money_post(p_from uuid,p_to uuid,p_amount numeric,p_kind text,p_note text,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE src public.aub_money_accounts; dst public.aub_money_accounts; result uuid; prior public.aub_money_transactions;
BEGIN
 IF p_key IS NULL OR p_from=p_to OR p_amount IS NULL OR p_amount<=0 OR p_amount::text IN('NaN','Infinity','-Infinity') OR p_amount<>round(p_amount,2) THEN RAISE EXCEPTION 'INVALID_TRANSFER'; END IF;
 PERFORM id FROM public.aub_money_accounts WHERE id IN(p_from,p_to) ORDER BY id FOR UPDATE;
 SELECT * INTO src FROM public.aub_money_accounts WHERE id=p_from;
 SELECT * INTO dst FROM public.aub_money_accounts WHERE id=p_to;
 IF p_amount>10000000 AND NOT aub_private.owner_access() THEN RAISE EXCEPTION 'CUSTOMER_TRANSFER_LIMIT_EXCEEDED'; END IF;
 IF src.id IS NULL OR dst.id IS NULL OR dst.kind='issuance' THEN RAISE EXCEPTION 'ACCOUNT_NOT_FOUND'; END IF;
 IF src.currency<>dst.currency THEN RAISE EXCEPTION 'CURRENCY_MISMATCH_NO_FX'; END IF;
 SELECT * INTO prior FROM public.aub_money_transactions WHERE actor_id=auth.uid() AND idempotency_key=p_key;
 IF prior.id IS NOT NULL THEN
  IF prior.currency<>src.currency OR prior.amount<>p_amount OR prior.kind<>p_kind OR NOT EXISTS(SELECT 1 FROM public.aub_money_entries WHERE transaction_id=prior.id AND account_id=p_from AND delta=-p_amount) OR NOT EXISTS(SELECT 1 FROM public.aub_money_entries WHERE transaction_id=prior.id AND account_id=p_to AND delta=p_amount) THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT'; END IF;
  RETURN prior.id;
 END IF;
 IF src.kind<>'issuance' AND src.balance-src.held<p_amount THEN RAISE EXCEPTION 'INSUFFICIENT_AVAILABLE_FUNDS'; END IF;
 INSERT INTO public.aub_money_transactions(actor_id,idempotency_key,currency,kind,amount,note)
 VALUES(auth.uid(),p_key,src.currency,p_kind,p_amount,left(coalesce(p_note,''),500)) RETURNING id INTO result;
 INSERT INTO public.aub_money_entries(transaction_id,account_id,delta) VALUES(result,p_from,-p_amount),(result,p_to,p_amount);
 UPDATE public.aub_money_accounts SET balance=balance-p_amount WHERE id=p_from;
 UPDATE public.aub_money_accounts SET balance=balance+p_amount WHERE id=p_to;
 PERFORM aub_private.write_audit('money.'||p_kind,result::text,jsonb_build_object('currency',src.currency,'amount',p_amount::text,'test_funds',true));
 RETURN result;
END; $$;
CREATE OR REPLACE FUNCTION aub_private.money_balanced() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (SELECT count(*) FROM public.aub_money_entries WHERE transaction_id=NEW.transaction_id)<>2 OR (SELECT sum(delta) FROM public.aub_money_entries WHERE transaction_id=NEW.transaction_id)<>0 THEN RAISE EXCEPTION 'UNBALANCED_LEDGER'; END IF;
 IF EXISTS(SELECT 1 FROM public.aub_money_entries e JOIN public.aub_money_accounts a ON a.id=e.account_id JOIN public.aub_money_transactions t ON t.id=e.transaction_id WHERE e.transaction_id=NEW.transaction_id AND a.currency<>t.currency) THEN RAISE EXCEPTION 'CURRENCY_MISMATCH_NO_FX'; END IF;
 RETURN NULL;
END; $$;
DROP TRIGGER IF EXISTS aub_money_balanced ON public.aub_money_entries;
CREATE CONSTRAINT TRIGGER aub_money_balanced AFTER INSERT ON public.aub_money_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION aub_private.money_balanced();
DROP TRIGGER IF EXISTS aub_money_entries_immutable ON public.aub_money_entries;
DROP TRIGGER IF EXISTS aub_money_tx_immutable ON public.aub_money_transactions;
CREATE TRIGGER aub_money_entries_immutable BEFORE UPDATE OR DELETE ON public.aub_money_entries FOR EACH ROW EXECUTE FUNCTION aub_private.immutable_record();
CREATE TRIGGER aub_money_tx_immutable BEFORE UPDATE OR DELETE ON public.aub_money_transactions FOR EACH ROW EXECUTE FUNCTION aub_private.immutable_record();
CREATE OR REPLACE FUNCTION public.aub_money_lookup(p_account text,p_currency text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM aub_private.require_customer(); PERFORM aub_private.require_currency(p_currency); PERFORM aub_private.rate_limit('money_lookup',100);
 SELECT jsonb_build_object('account_number',a.account_number,'name',p.full_name,'currency',a.currency) INTO result FROM public.aub_money_accounts a JOIN public.aub_profiles p ON p.id=a.owner_id
 WHERE a.account_number=upper(trim(p_account)) AND a.kind='customer' AND a.currency=p_currency AND p.status='approved';
 IF result IS NULL THEN RAISE EXCEPTION 'RECIPIENT_NOT_FOUND'; END IF; RETURN result;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_money_transfer(p_account text,p_currency text,p_amount numeric,p_note text,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; src uuid; dst uuid;
BEGIN
 uid:=aub_private.require_customer(); PERFORM aub_private.require_currency(p_currency); PERFORM aub_private.check_writes(); PERFORM aub_private.rate_limit('money_transfer',50);
 SELECT id INTO src FROM public.aub_money_accounts WHERE owner_id=uid AND kind='customer' AND currency=p_currency;
 SELECT a.id INTO dst FROM public.aub_money_accounts a JOIN public.aub_profiles p ON p.id=a.owner_id WHERE a.account_number=upper(trim(p_account)) AND a.kind='customer' AND p.status='approved';
 RETURN aub_private.money_post(src,dst,p_amount,'transfer',p_note,p_key);
END; $$;
CREATE OR REPLACE FUNCTION public.aub_money_request(p_kind text,p_currency text,p_amount numeric,p_note text,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; result uuid; a public.aub_money_accounts; prior public.aub_money_requests;
BEGIN
 uid:=aub_private.require_customer(); PERFORM aub_private.require_currency(p_currency); PERFORM aub_private.check_writes(); PERFORM aub_private.rate_limit('money_request',20);
 IF p_kind NOT IN('topup','advance','withdrawal') OR p_key IS NULL OR p_amount IS NULL OR p_amount<=0 OR p_amount>10000000 OR p_amount<>round(p_amount,2) THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
 SELECT * INTO a FROM public.aub_money_accounts WHERE owner_id=uid AND kind='customer' AND currency=p_currency FOR UPDATE;
 IF a.id IS NULL THEN RAISE EXCEPTION 'ACCOUNT_NOT_FOUND'; END IF;
 SELECT * INTO prior FROM public.aub_money_requests WHERE user_id=uid AND idempotency_key=p_key;
 IF prior.id IS NOT NULL THEN
  IF prior.kind<>p_kind OR prior.currency<>p_currency OR prior.amount<>p_amount THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT'; END IF; RETURN prior.id;
 END IF;
 IF p_kind='withdrawal' THEN
  IF a.balance-a.held<p_amount THEN RAISE EXCEPTION 'INSUFFICIENT_AVAILABLE_FUNDS'; END IF;
  UPDATE public.aub_money_accounts SET held=held+p_amount WHERE id=a.id;
 END IF;
 INSERT INTO public.aub_money_requests(user_id,kind,currency,amount,note,idempotency_key) VALUES(uid,p_kind,p_currency,p_amount,left(coalesce(p_note,''),500),p_key) RETURNING id INTO result;
 PERFORM aub_private.write_audit('money.request',result::text,jsonb_build_object('currency',p_currency,'amount',p_amount,'held',p_kind='withdrawal'));
 RETURN result;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_money_fund_treasury(p_currency text,p_amount numeric,p_reason text,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE src uuid; dst uuid;
BEGIN
 PERFORM aub_private.require_owner(); PERFORM aub_private.require_currency(p_currency);
 IF length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'DECISION_REASON_REQUIRED'; END IF;
 SELECT id INTO src FROM public.aub_money_accounts WHERE kind='issuance' AND currency=p_currency;
 SELECT id INTO dst FROM public.aub_money_accounts WHERE kind='treasury' AND currency=p_currency;
 RETURN aub_private.money_post(src,dst,p_amount,'test_funding',p_reason,p_key);
END; $$;
CREATE OR REPLACE FUNCTION public.aub_money_allocate(p_user uuid,p_currency text,p_amount numeric,p_reason text,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE src uuid; dst uuid;
BEGIN
 PERFORM aub_private.require_owner(); PERFORM aub_private.require_currency(p_currency);
 IF length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'DECISION_REASON_REQUIRED'; END IF;
 SELECT id INTO src FROM public.aub_money_accounts WHERE kind='treasury' AND currency=p_currency;
 SELECT a.id INTO dst FROM public.aub_money_accounts a JOIN public.aub_profiles p ON p.id=a.owner_id WHERE a.owner_id=p_user AND a.kind='customer' AND a.currency=p_currency AND p.status='approved';
 RETURN aub_private.money_post(src,dst,p_amount,'allocation',p_reason,p_key);
END; $$;
CREATE OR REPLACE FUNCTION public.aub_money_decide_request(p_request uuid,p_decision text,p_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; r public.aub_money_requests; src uuid; dst uuid; tx uuid;
BEGIN
 actor:=aub_private.require_owner();
 IF p_decision NOT IN('approved','declined') OR length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'DECISION_REASON_REQUIRED'; END IF;
 SELECT * INTO r FROM public.aub_money_requests WHERE id=p_request FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'REQUEST_NOT_FOUND'; END IF;
 IF r.status IN('settled','declined') OR (r.status='approved' AND p_decision='approved') THEN RETURN r.transaction_id; END IF;
 IF r.status='approved' AND r.kind<>'withdrawal' THEN RETURN r.transaction_id; END IF;
 SELECT a.id INTO dst FROM public.aub_money_accounts a JOIN public.aub_profiles p ON p.id=a.owner_id WHERE p.id=r.user_id AND p.status='approved' AND a.kind='customer' AND a.currency=r.currency;
 IF p_decision='approved' AND dst IS NULL THEN RAISE EXCEPTION 'ACCOUNT_APPROVAL_REQUIRED'; END IF;
 IF p_decision='declined' AND r.kind='withdrawal' THEN UPDATE public.aub_money_accounts SET held=held-r.amount WHERE owner_id=r.user_id AND kind='customer' AND currency=r.currency;
 ELSIF p_decision='approved' AND r.kind<>'withdrawal' THEN
  SELECT id INTO src FROM public.aub_money_accounts WHERE kind='treasury' AND currency=r.currency;
  tx:=aub_private.money_post(src,dst,r.amount,r.kind,p_reason,r.id);
  IF r.kind='advance' THEN INSERT INTO public.aub_money_advances(user_id,request_id,currency,principal,outstanding) VALUES(r.user_id,r.id,r.currency,r.amount,r.amount); END IF;
 END IF;
 UPDATE public.aub_money_requests SET status=p_decision,decision_reason=left(p_reason,500),transaction_id=tx,decided_by=actor,decided_at=now() WHERE id=r.id;
 PERFORM aub_private.write_audit('money.request.'||p_decision,r.id::text,jsonb_build_object('currency',r.currency,'reason',p_reason,'paid',false));
 RETURN tx;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_money_settle(p_request uuid,p_method text,p_reference text,p_test_confirmation boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.aub_money_requests; src public.aub_money_accounts; dst uuid; tx uuid;
BEGIN
 PERFORM aub_private.require_owner();
 IF p_test_confirmation IS DISTINCT FROM true OR p_method NOT IN('Evaluation cash counter','Evaluation external channel') OR length(trim(coalesce(p_reference,'')))<5 THEN RAISE EXCEPTION 'TEST_SETTLEMENT_CONFIRMATION_REQUIRED'; END IF;
 SELECT * INTO r FROM public.aub_money_requests WHERE id=p_request FOR UPDATE;
 IF r.id IS NULL OR r.kind<>'withdrawal' THEN RAISE EXCEPTION 'REQUEST_NOT_FOUND'; END IF;
 IF r.status='settled' THEN RETURN r.transaction_id; END IF;
 IF r.status<>'approved' THEN RAISE EXCEPTION 'WITHDRAWAL_APPROVAL_REQUIRED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.aub_profiles WHERE id=r.user_id AND status='approved') THEN RAISE EXCEPTION 'ACCOUNT_APPROVAL_REQUIRED'; END IF;
 SELECT * INTO src FROM public.aub_money_accounts WHERE owner_id=r.user_id AND kind='customer' AND currency=r.currency FOR UPDATE;
 IF src.held<r.amount OR src.balance<r.amount THEN RAISE EXCEPTION 'INSUFFICIENT_AVAILABLE_FUNDS'; END IF;
 SELECT id INTO dst FROM public.aub_money_accounts WHERE kind='treasury' AND currency=r.currency;
 UPDATE public.aub_money_accounts SET held=held-r.amount WHERE id=src.id;
 tx:=aub_private.money_post(src.id,dst,r.amount,'test_withdrawal',p_reference,r.id);
 UPDATE public.aub_money_requests SET status='settled',transaction_id=tx,settlement_method=p_method,settlement_reference=p_reference,settled_at=now() WHERE id=r.id;
 RETURN tx;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_money_repay(p_advance uuid,p_amount numeric,p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid; a public.aub_money_advances; prior uuid; old_tx public.aub_money_transactions; src uuid; dst uuid;
BEGIN
 uid:=aub_private.require_customer(); PERFORM aub_private.check_writes();
 SELECT * INTO a FROM public.aub_money_advances WHERE id=p_advance AND user_id=uid FOR UPDATE;
 IF a.id IS NULL THEN RAISE EXCEPTION 'INVALID_REPAYMENT'; END IF;
 SELECT * INTO old_tx FROM public.aub_money_transactions WHERE actor_id=uid AND idempotency_key=p_key;
 IF old_tx.id IS NOT NULL THEN
  IF old_tx.kind<>'repayment' OR old_tx.currency<>a.currency OR old_tx.amount<>p_amount OR old_tx.note<>'Evaluation advance repayment '||a.id::text THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT'; END IF;
  RETURN old_tx.id;
 END IF;
 IF p_amount>a.outstanding THEN RAISE EXCEPTION 'INVALID_REPAYMENT'; END IF;
 SELECT id INTO src FROM public.aub_money_accounts WHERE owner_id=uid AND kind='customer' AND currency=a.currency;
 SELECT id INTO dst FROM public.aub_money_accounts WHERE kind='treasury' AND currency=a.currency;
 prior:=aub_private.money_post(src,dst,p_amount,'repayment','Evaluation advance repayment '||a.id::text,p_key);
 UPDATE public.aub_money_advances SET outstanding=outstanding-p_amount WHERE id=a.id; RETURN prior;
END; $$;
CREATE OR REPLACE FUNCTION public.aub_currency_customer_snapshot() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid;
BEGIN
 uid:=aub_private.require_customer(true);
 RETURN jsonb_build_object('currency_ready',true,'profile',(SELECT to_jsonb(p) FROM public.aub_profiles p WHERE id=uid),
 'wallets',coalesce((SELECT jsonb_agg(to_jsonb(a)||jsonb_build_object('balance',a.balance::text,'held',a.held::text,'available',(a.balance-a.held)::text) ORDER BY currency) FROM public.aub_money_accounts a WHERE owner_id=uid AND kind='customer'),'[]'::jsonb),
 'transactions',coalesce((SELECT jsonb_agg(x ORDER BY created_at DESC) FROM (SELECT t.id,t.reference,t.actor_id,t.currency,t.kind,t.amount::text AS amount,t.note,t.created_at,e.delta::text AS delta FROM public.aub_money_transactions t JOIN public.aub_money_entries e ON e.transaction_id=t.id JOIN public.aub_money_accounts a ON a.id=e.account_id WHERE a.owner_id=uid ORDER BY t.created_at DESC LIMIT 100)x),'[]'::jsonb),
 'requests',coalesce((SELECT jsonb_agg(r ORDER BY created_at DESC) FROM public.aub_money_requests r WHERE user_id=uid),'[]'::jsonb),
 'advances',coalesce((SELECT jsonb_agg(a) FROM public.aub_money_advances a WHERE user_id=uid),'[]'::jsonb),
 'tickets',coalesce((SELECT jsonb_agg(t ORDER BY created_at DESC) FROM public.aub_tickets t WHERE user_id=uid),'[]'::jsonb),
 'legacy_records_preserved',EXISTS(SELECT 1 FROM public.aub_wallets WHERE owner_id=uid));
END; $$;
CREATE OR REPLACE FUNCTION public.aub_currency_admin_snapshot() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM aub_private.require_owner();
 RETURN jsonb_build_object('currency_ready',true,
 'customers',coalesce((SELECT jsonb_agg(to_jsonb(p)||jsonb_build_object('email_verified',u.email_confirmed_at IS NOT NULL) ORDER BY p.created_at DESC) FROM public.aub_profiles p JOIN auth.users u ON u.id=p.id WHERE p.role='customer'),'[]'::jsonb),
 'wallets',coalesce((SELECT jsonb_agg(to_jsonb(a)||jsonb_build_object('balance',a.balance::text,'held',a.held::text,'available',(a.balance-a.held)::text)) FROM public.aub_money_accounts a WHERE kind<>'issuance'),'[]'::jsonb),
 'transactions',coalesce((SELECT jsonb_agg(t ORDER BY created_at DESC) FROM(SELECT id,reference,actor_id,idempotency_key,currency,kind,amount::text AS amount,note,created_at FROM public.aub_money_transactions ORDER BY created_at DESC LIMIT 500)t),'[]'::jsonb),
 'requests',coalesce((SELECT jsonb_agg(r ORDER BY created_at DESC) FROM public.aub_money_requests r),'[]'::jsonb),
 'advances',coalesce((SELECT jsonb_agg(a) FROM public.aub_money_advances a),'[]'::jsonb),
 'audit',coalesce((SELECT jsonb_agg(a ORDER BY at DESC) FROM(SELECT * FROM public.aub_audit ORDER BY at DESC LIMIT 500)a),'[]'::jsonb),
 'tickets',coalesce((SELECT jsonb_agg(t ORDER BY created_at DESC) FROM public.aub_tickets t),'[]'::jsonb),
 'settings',(SELECT to_jsonb(s)-'owner_email' FROM aub_private.settings s WHERE id),
 'legacy_records_preserved',true);
END; $$;
CREATE OR REPLACE FUNCTION public.aub_health() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('schema_version',2,'registration_open',registration_open,'maintenance',maintenance,'announcement',announcement,'unit','GHS / USD','currencies',jsonb_build_array('GHS','USD'),'cash_value',false,'test_funds',true,'owner_allocation_cap',NULL) FROM aub_private.settings WHERE id;
$$;
CREATE OR REPLACE FUNCTION aub_private.can_read_money_tx(p_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT aub_private.owner_access() OR EXISTS(SELECT 1 FROM public.aub_money_entries e JOIN public.aub_money_accounts a ON a.id=e.account_id WHERE e.transaction_id=p_id AND a.owner_id=auth.uid() AND a.kind='customer');
$$;
ALTER TABLE public.aub_money_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_money_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_money_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_money_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aub_money_advances ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS aub_money_account_read ON public.aub_money_accounts;
CREATE POLICY aub_money_account_read ON public.aub_money_accounts FOR SELECT TO authenticated USING(kind<>'issuance' AND((owner_id=auth.uid() AND kind='customer') OR aub_private.owner_access()));
DROP POLICY IF EXISTS aub_money_tx_read ON public.aub_money_transactions;
CREATE POLICY aub_money_tx_read ON public.aub_money_transactions FOR SELECT TO authenticated USING(aub_private.can_read_money_tx(id));
DROP POLICY IF EXISTS aub_money_entry_read ON public.aub_money_entries;
CREATE POLICY aub_money_entry_read ON public.aub_money_entries FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.aub_money_accounts WHERE id=account_id AND owner_id=auth.uid() AND kind='customer') OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_money_request_read ON public.aub_money_requests;
CREATE POLICY aub_money_request_read ON public.aub_money_requests FOR SELECT TO authenticated USING(user_id=auth.uid() OR aub_private.owner_access());
DROP POLICY IF EXISTS aub_money_advance_read ON public.aub_money_advances;
CREATE POLICY aub_money_advance_read ON public.aub_money_advances FOR SELECT TO authenticated USING(user_id=auth.uid() OR aub_private.owner_access());
REVOKE ALL ON public.aub_money_accounts,public.aub_money_transactions,public.aub_money_entries,public.aub_money_requests,public.aub_money_advances FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.aub_money_accounts,public.aub_money_transactions,public.aub_money_entries,public.aub_money_requests,public.aub_money_advances TO authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA aub_private FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION aub_private.owner_access(),aub_private.can_read_transaction(uuid),aub_private.can_read_money_tx(uuid) TO authenticated;
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND (p.proname LIKE 'aub_money_%' OR p.proname LIKE 'aub_currency_%') LOOP
  EXECUTE 'REVOKE ALL ON FUNCTION '||f.sig||' FROM PUBLIC,anon,authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION '||f.sig||' TO authenticated';
 END LOOP;
END; $$;
COMMIT;
NOTIFY pgrst, 'reload schema';


-- Run in your own authenticated Supabase SQL Editor.
-- Opens customer signup only. Email confirmation, owner approval, MFA and RLS remain unchanged.
-- This does not activate real-money banking, cash collection, foreign exchange or payouts.
BEGIN;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM aub_private.settings WHERE id = true) THEN
    RAISE EXCEPTION 'Install the AAUB database setup first.';
  END IF;
  IF NOT (SELECT registration_open FROM aub_private.settings WHERE id = true) THEN
    UPDATE aub_private.settings SET registration_open = true WHERE id = true;
    INSERT INTO public.aub_audit (actor_id, action, target, details)
    VALUES (NULL, 'settings.registration_opened', 'system',
      jsonb_build_object('source', 'Authenticated project SQL Editor', 'registration_open', true));
  END IF;
END;
$$;
COMMIT;
SELECT public.aub_health() AS registration_status;
