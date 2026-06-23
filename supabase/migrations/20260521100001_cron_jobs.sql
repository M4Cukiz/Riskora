-- ============================================================
-- pg_cron job registration
--
-- Requires the pg_cron extension to be enabled in the Supabase
-- dashboard: Database → Extensions → pg_cron.
--
-- Two jobs are registered:
--   • monitoring-scheduler  : runs daily at 08:00 UTC
--   • questionnaire-reminder: runs daily at 09:00 UTC
--
-- The jobs call the Edge Functions via pg_net (HTTP).
-- Replace <PROJECT_REF> and <SERVICE_ROLE_KEY> with the real
-- values, or set them as Supabase secrets and reference them
-- via vault.decrypted_secrets.
-- ============================================================

-- PRE-REQUISITE (run once in Supabase Dashboard → SQL Editor):
--   Extensions must be enabled before this migration runs:
--     Database → Extensions → enable "pg_cron"
--     Database → Extensions → enable "pg_net"
--
--   Then set the GUC values once:
--     ALTER DATABASE postgres SET app.supabase_url = 'https://<REF>.supabase.co';
--     ALTER DATABASE postgres SET app.service_role_key = '<SERVICE_ROLE_KEY>';

-- Remove stale versions of these jobs before re-registering
SELECT cron.unschedule(jobname)
FROM   cron.job
WHERE  jobname IN ('monitoring-scheduler', 'questionnaire-reminder', 'ingest-adverse-media');

-- ── Job 1: Adverse media ingest — 06:00 UTC ─────────────────
SELECT cron.schedule(
  'ingest-adverse-media',
  '0 6 * * *',
  'SELECT net.http_post(
     url     := current_setting(''app.supabase_url'') || ''/functions/v1/ingest-adverse-media'',
     headers := jsonb_build_object(
       ''Content-Type'',      ''application/json'',
       ''Authorization'',     ''Bearer '' || current_setting(''app.service_role_key''),
       ''x-cron-invocation'', ''true''
     ),
     body    := ''{}''::jsonb
   );'
);

-- ── Job 2: Daily reassessment digest — 08:00 UTC ─────────────
SELECT cron.schedule(
  'monitoring-scheduler',
  '0 8 * * *',
  'SELECT net.http_post(
     url     := current_setting(''app.supabase_url'') || ''/functions/v1/monitoring-scheduler'',
     headers := jsonb_build_object(
       ''Content-Type'',      ''application/json'',
       ''Authorization'',     ''Bearer '' || current_setting(''app.service_role_key''),
       ''x-cron-invocation'', ''true''
     ),
     body    := ''{}''::jsonb
   );'
);

-- ── Job 3: Questionnaire reminders — 09:00 UTC ───────────────
SELECT cron.schedule(
  'questionnaire-reminder',
  '0 9 * * *',
  'SELECT net.http_post(
     url     := current_setting(''app.supabase_url'') || ''/functions/v1/questionnaire-reminder'',
     headers := jsonb_build_object(
       ''Content-Type'',      ''application/json'',
       ''Authorization'',     ''Bearer '' || current_setting(''app.service_role_key''),
       ''x-cron-invocation'', ''true''
     ),
     body    := ''{}''::jsonb
   );'
);

-- ── How to set the required GUC values ──────────────────────
-- Run once in the SQL editor (replace with real values):
--
--   ALTER DATABASE postgres
--     SET app.supabase_url  = 'https://<PROJECT_REF>.supabase.co';
--
--   ALTER DATABASE postgres
--     SET app.service_role_key = '<SERVICE_ROLE_KEY>';
--
-- Or use Vault secrets (recommended for production):
--
--   SELECT vault.create_secret('<SERVICE_ROLE_KEY>', 'service_role_key');
-- ────────────────────────────────────────────────────────────
