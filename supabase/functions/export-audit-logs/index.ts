// @ts-nocheck
/**
 * export-audit-logs — Supabase Edge Function
 *
 * GET /functions/v1/export-audit-logs
 *   Authorization: Bearer <user_jwt>
 *
 * Query parameters:
 *   format       csv | json | cef          (default: csv)
 *   from         ISO date string           (default: 30 days ago)
 *   to           ISO date string           (default: now)
 *   entity_type  supplier|client|user|...  (default: all)
 *   action       e.g. supplier.created     (default: all)
 *   limit        max rows                  (default: 5000, max: 10000)
 *
 * Admins receive all logs; consultants/clients receive only their own
 * (enforced by RLS — the service-role client bypasses RLS but we
 * apply an explicit user_id filter for non-admin callers).
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL              = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SUPABASE_ANON_KEY         = Deno.env.get('SUPABASE_ANON_KEY')!;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  // ── Auth: identify caller role ──────────────────────────────────────────────
  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '');
  if (!jwt) {
    return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
      status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });

  const { data: { user }, error: authErr } = await userClient.auth.getUser();
  if (authErr || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const { data: roleRow } = await adminClient
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .single();

  const callerRole: string = roleRow?.role ?? 'unknown';
  const isAdmin = callerRole === 'admin';

  // ── Parse query params ──────────────────────────────────────────────────────
  const url    = new URL(req.url);
  const format = url.searchParams.get('format') ?? 'csv';
  const from   = url.searchParams.get('from')
    ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const to         = url.searchParams.get('to')          ?? new Date().toISOString();
  const entityType = url.searchParams.get('entity_type') ?? null;
  const action     = url.searchParams.get('action')      ?? null;
  const limit      = Math.min(parseInt(url.searchParams.get('limit') ?? '5000', 10), 10000);

  // ── Query ───────────────────────────────────────────────────────────────────
  let query = adminClient
    .from('activity_logs')
    .select('id, user_id, user_email, action, entity_type, entity_id, entity_name, details, ip_address, created_at')
    .gte('created_at', from)
    .lte('created_at', to)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (!isAdmin) {
    query = query.eq('user_id', user.id);
  }
  if (entityType) query = query.eq('entity_type', entityType);
  if (action)     query = query.eq('action', action);

  const { data: logs, error: queryErr } = await query;
  if (queryErr) {
    return new Response(JSON.stringify({ error: queryErr.message }), {
      status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const rows = logs ?? [];

  // ── Format ──────────────────────────────────────────────────────────────────

  if (format === 'json') {
    return new Response(JSON.stringify({ count: rows.length, logs: rows }), {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="audit_logs_${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  }

  if (format === 'cef') {
    // Common Event Format (ArcSight/SIEM compatible)
    // CEF:Version|Device Vendor|Device Product|Device Version|Signature ID|Name|Severity|Extension
    const cefLines = rows.map(r => {
      const sev = r.action?.includes('delete') ? '7' : r.action?.includes('create') ? '3' : '2';
      const ext = [
        `rt=${new Date(r.created_at).getTime()}`,
        r.user_email  ? `suser=${r.user_email.replace(/\s/g, '_')}` : '',
        r.ip_address  ? `src=${r.ip_address}` : '',
        r.entity_type ? `cs1=${r.entity_type} cs1Label=entityType` : '',
        r.entity_name ? `cs2=${r.entity_name.replace(/\|/g, '\\|')} cs2Label=entityName` : '',
        r.entity_id   ? `cs3=${r.entity_id} cs3Label=entityId` : '',
      ].filter(Boolean).join(' ');
      return `CEF:0|Riskora|Riskora|1.0|${r.action}|${r.action}|${sev}|${ext}`;
    }).join('\n');

    return new Response(cefLines, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="audit_logs_${new Date().toISOString().slice(0, 10)}.cef"`,
      },
    });
  }

  // Default: CSV
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['id', 'created_at', 'user_email', 'action', 'entity_type', 'entity_name', 'entity_id', 'ip_address', 'details'];
  const csvRows = rows.map(r => [
    escape(r.id),
    escape(r.created_at),
    escape(r.user_email),
    escape(r.action),
    escape(r.entity_type),
    escape(r.entity_name),
    escape(r.entity_id),
    escape(r.ip_address),
    escape(JSON.stringify(r.details ?? {})),
  ].join(','));

  const csv = [header.map(escape).join(','), ...csvRows].join('\n');

  return new Response(csv, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="audit_logs_${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
});
