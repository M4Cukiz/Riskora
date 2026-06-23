-- Backfill and default service_scenario for legacy clients.
-- This prevents UI/permission ambiguity for accounts created before scenario rollout.

ALTER TABLE public.clients
ALTER COLUMN service_scenario SET DEFAULT 'assisted';

UPDATE public.clients
SET service_scenario = 'assisted'
WHERE service_scenario IS NULL;
