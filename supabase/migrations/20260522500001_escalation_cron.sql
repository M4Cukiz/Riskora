-- Schedule daily escalation check at 09:00 UTC
-- Requires pg_cron and pg_net extensions (enabled by default on Supabase)

SELECT cron.schedule(
  'escalation-check-daily',
  '0 9 * * *',
  $$
  SELECT net.http_post(
    url     := current_setting('app.supabase_url') || '/functions/v1/escalation-check',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || current_setting('app.service_role_key'),
      'Content-Type',  'application/json'
    ),
    body    := '{}'::jsonb
  ) AS request_id;
  $$
);
