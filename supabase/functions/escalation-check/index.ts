// @ts-nocheck
/**
 * escalation-check — Supabase Edge Function
 *
 * Invoked by pg_cron daily at 09:00 UTC.
 * Calls run_escalation_check() which:
 *   - Finds remediation actions that are overdue + high/critical priority
 *   - Increments their escalation_level
 *   - Inserts an in-app notification for the action creator
 *
 * Also callable manually:
 *   POST /functions/v1/escalation-check
 *   Authorization: Bearer <service_role_key>
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL              = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, x-client-info, apikey',
};

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  const { data, error } = await db.rpc('run_escalation_check');
  if (error) return json({ error: error.message }, 500);

  return json({ escalated: data, timestamp: new Date().toISOString() });
});
