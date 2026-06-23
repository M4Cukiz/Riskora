// @ts-nocheck
/**
 * threat-intel-lookup — Supabase Edge Function
 *
 * Server-side proxy that holds API keys for:
 *   • VirusTotal v3    — domain reputation
 *   • HaveIBeenPwned v3 — breach lookup by domain
 *   • IntelOwl          — multi-source threat intelligence aggregation
 *
 * Request body: { source: 'virustotal' | 'hibp' | 'intelowl', domain: string }
 * Auth: requires valid consultant/admin JWT.
 *
 * Environment secrets to set in Supabase Dashboard:
 *   VT_API_KEY          — VirusTotal API key
 *   HIBP_API_KEY        — HaveIBeenPwned enterprise key
 *   INTELOWL_URL        — Base URL of your IntelOwl instance (e.g. https://intelowl.example.com)
 *   INTELOWL_API_TOKEN  — API token from IntelOwl dashboard
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL              = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const VT_API_KEY                = Deno.env.get('VT_API_KEY');
const HIBP_API_KEY              = Deno.env.get('HIBP_API_KEY');
const INTELOWL_URL              = Deno.env.get('INTELOWL_URL');
const INTELOWL_API_TOKEN        = Deno.env.get('INTELOWL_API_TOKEN');

const CORS_HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

async function getRequestUser(req: Request) {
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.toLowerCase().startsWith('bearer ')) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(auth.slice(7).trim());
  if (error || !data?.user) return null;
  return data.user;
}

async function userHasAllowedRole(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .in('role', ['admin', 'consultant'])
    .limit(1);
  return !!(data && data.length > 0);
}

// ── VirusTotal domain report ─────────────────────────────────

async function vtDomainLookup(domain: string) {
  if (!VT_API_KEY) return null;
  const res = await fetch(`https://www.virustotal.com/api/v3/domains/${encodeURIComponent(domain)}`, {
    headers: { 'x-apikey': VT_API_KEY },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const body = await res.json();
  const stats = body?.data?.attributes?.last_analysis_stats ?? {};
  return {
    malicious:          stats.malicious    ?? 0,
    suspicious:         stats.suspicious   ?? 0,
    harmless:           stats.harmless     ?? 0,
    undetected:         stats.undetected   ?? 0,
    reputation:         body?.data?.attributes?.reputation ?? 0,
    categories:         Object.values(body?.data?.attributes?.categories ?? {}),
    last_analysis_date: body?.data?.attributes?.last_analysis_date
      ? new Date(body.data.attributes.last_analysis_date * 1000).toISOString()
      : null,
  };
}

// ── HaveIBeenPwned domain breach lookup ──────────────────────

async function hibpDomainLookup(domain: string) {
  if (!HIBP_API_KEY) return null;
  const res = await fetch(`https://haveibeenpwned.com/api/v3/breacheddomain/${encodeURIComponent(domain)}`, {
    headers: {
      'hibp-api-key': HIBP_API_KEY,
      'user-agent':   'Riskora-TPRM/1.0',
    },
    signal: AbortSignal.timeout(8_000),
  });
  if (res.status === 404) return [];
  if (!res.ok) return null;
  return res.json();
}

// ── IntelOwl domain analysis ─────────────────────────────────

async function intelOwlSubmitJob(domain: string): Promise<number | null> {
  if (!INTELOWL_URL || !INTELOWL_API_TOKEN) return null;
  try {
    const res = await fetch(`${INTELOWL_URL}/api/jobs/analyze_observable`, {
      method: 'POST',
      headers: {
        'Authorization': `Token ${INTELOWL_API_TOKEN}`,
        'Content-Type':  'application/json',
      },
      body: JSON.stringify({
        observable_name:           domain,
        observable_classification: 'domain',
        playbooks_requested:       ['FREE_TO_USE_ANALYZERS'],
        tlp:                       'CLEAR',
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.job_id ?? data?.id ?? null;
  } catch {
    return null;
  }
}

async function intelOwlPollJob(jobId: number, maxWaitMs = 20_000): Promise<any | null> {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const res = await fetch(`${INTELOWL_URL}/api/jobs/${jobId}/`, {
        headers: { 'Authorization': `Token ${INTELOWL_API_TOKEN}` },
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (['reported', 'failed', 'killed'].includes(data.status)) return data;
    } catch { /* keep polling */ }
    await new Promise(r => setTimeout(r, 2_000));
  }
  return null;
}

function extractIntelOwlVerdict(job: any) {
  const reports: any[] = job?.analyzer_reports ?? [];
  let maliciousCount = 0;
  let totalAnalyzers = 0;
  const findings: Array<{ analyzer: string; verdict: string; detail: string }> = [];

  for (const r of reports) {
    if (r.status !== 'SUCCESS') continue;
    totalAnalyzers++;
    const rep = r.report ?? {};

    // Common patterns across IntelOwl analyzers
    const isMalicious =
      rep.malicious === true ||
      rep.positives > 0 ||
      (rep.data?.attributes?.last_analysis_stats?.malicious ?? 0) > 0 ||
      rep.is_abusive === true ||
      rep.abuse_confidence_score > 50 ||
      (rep.query_status === 'is_listed') ||
      (Array.isArray(rep.threat_types) && rep.threat_types.length > 0) ||
      (rep.score != null && rep.score < 20);   // some analyzers use inverse 0-100 score

    if (isMalicious) {
      maliciousCount++;
      findings.push({
        analyzer: r.name,
        verdict:  'malicious',
        detail:
          rep.verbose_msg ??
          rep.message ??
          JSON.stringify(rep).slice(0, 120),
      });
    }
  }

  const threatScore = totalAnalyzers > 0
    ? Math.round((maliciousCount / totalAnalyzers) * 100)
    : 0;

  return {
    job_id:          job.id,
    status:          job.status,
    observable:      job.observable_name,
    total_analyzers: totalAnalyzers,
    malicious_count: maliciousCount,
    threat_score:    threatScore,
    verdict:         maliciousCount > 0 ? 'malicious' : 'clean',
    findings,
  };
}

async function intelOwlDomainLookup(domain: string) {
  if (!INTELOWL_URL || !INTELOWL_API_TOKEN) return null;
  const jobId = await intelOwlSubmitJob(domain);
  if (!jobId) return null;
  const job = await intelOwlPollJob(jobId);
  if (!job) return { job_id: jobId, status: 'pending', message: 'Analysis still running — check back later.' };
  return extractIntelOwlVerdict(job);
}

// ── Handler ──────────────────────────────────────────────────

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST')    return json(405, { error: 'Method not allowed' });

  const user = await getRequestUser(req);
  if (!user || !(await userHasAllowedRole(user.id))) {
    return json(403, { error: 'Forbidden' });
  }

  const { source, domain } = await req.json().catch(() => ({}));

  if (!domain || typeof domain !== 'string') {
    return json(400, { error: 'domain is required' });
  }

  const cleanDomain = domain.replace(/^https?:\/\//, '').split('/')[0];

  if (source === 'virustotal') {
    const result = await vtDomainLookup(cleanDomain);
    if (!result) return json(503, { error: 'VirusTotal unavailable or not configured' });
    return json(200, { virustotal: result });
  }

  if (source === 'hibp') {
    const result = await hibpDomainLookup(cleanDomain);
    if (result === null) return json(503, { error: 'HIBP unavailable or not configured' });
    return json(200, { hibp: result });
  }

  if (source === 'intelowl') {
    const result = await intelOwlDomainLookup(cleanDomain);
    if (!result) return json(503, { error: 'IntelOwl unavailable or not configured' });
    return json(200, { intelowl: result });
  }

  return json(400, { error: 'source must be "virustotal", "hibp", or "intelowl"' });
});
