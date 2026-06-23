-- ============================================================
-- Switch cron-triggered Edge Function calls from GUC-based
-- current_setting() to Supabase Vault secrets.
--
-- ALTER DATABASE postgres SET app.* requires superuser
-- privileges that are not available on the Supabase
-- managed Postgres connection (even via the Dashboard SQL
-- Editor), so the original GUC-based approach in
-- 20260521100001_cron_jobs.sql / 20260522500001_escalation_cron.sql
-- cannot be configured. Vault is accessible to the `postgres`
-- role on every plan and is Supabase's documented alternative.
--
-- After this migration, set the real values once per project:
--   SELECT vault.create_secret('https://<PROJECT_REF>.supabase.co', 'app_supabase_url');
--   SELECT vault.create_secret('<SERVICE_ROLE_KEY>', 'app_service_role_key');
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'app_supabase_url') THEN
    PERFORM vault.create_secret('https://example.supabase.co', 'app_supabase_url', 'Base URL for cron-triggered edge function calls');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'app_service_role_key') THEN
    PERFORM vault.create_secret('replace-me', 'app_service_role_key', 'Service role key for cron-triggered edge function calls');
  END IF;
END $$;

SELECT cron.unschedule(jobname)
FROM   cron.job
WHERE  jobname IN ('monitoring-scheduler', 'questionnaire-reminder', 'ingest-adverse-media', 'escalation-check-daily');

-- ── Job 1: Adverse media ingest — 06:00 UTC ─────────────────
SELECT cron.schedule(
  'ingest-adverse-media',
  '0 6 * * *',
  $$
  SELECT net.http_post(
     url     := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'app_supabase_url') || '/functions/v1/ingest-adverse-media',
     headers := jsonb_build_object(
       'Content-Type',      'application/json',
       'Authorization',     'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'app_service_role_key'),
       'x-cron-invocation', 'true'
     ),
     body    := '{}'::jsonb
   );
  $$
);

-- ── Job 2: Daily reassessment digest — 08:00 UTC ─────────────
SELECT cron.schedule(
  'monitoring-scheduler',
  '0 8 * * *',
  $$
  SELECT net.http_post(
     url     := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'app_supabase_url') || '/functions/v1/monitoring-scheduler',
     headers := jsonb_build_object(
       'Content-Type',      'application/json',
       'Authorization',     'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'app_service_role_key'),
       'x-cron-invocation', 'true'
     ),
     body    := '{}'::jsonb
   );
  $$
);

-- ── Job 3: Questionnaire reminders — 09:00 UTC ───────────────
SELECT cron.schedule(
  'questionnaire-reminder',
  '0 9 * * *',
  $$
  SELECT net.http_post(
     url     := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'app_supabase_url') || '/functions/v1/questionnaire-reminder',
     headers := jsonb_build_object(
       'Content-Type',      'application/json',
       'Authorization',     'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'app_service_role_key'),
       'x-cron-invocation', 'true'
     ),
     body    := '{}'::jsonb
   );
  $$
);

-- ── Job 4: Escalation check — 09:00 UTC ──────────────────────
SELECT cron.schedule(
  'escalation-check-daily',
  '0 9 * * *',
  $$
  SELECT net.http_post(
    url     := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'app_supabase_url') || '/functions/v1/escalation-check',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'app_service_role_key'),
      'Content-Type',  'application/json'
    ),
    body    := '{}'::jsonb
  ) AS request_id;
  $$
);
