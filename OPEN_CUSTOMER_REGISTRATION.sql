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
