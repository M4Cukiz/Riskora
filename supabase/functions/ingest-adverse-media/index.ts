// @ts-nocheck
/**
 * ingest-adverse-media — Supabase Edge Function
 *
 * Runs daily via pg_cron (06:00 UTC) and on-demand.
 * For each active supplier it:
 *   1. Queries Google News RSS for the supplier name
 *   2. Checks HaveIBeenPwned for breach data (if HIBP_API_KEY is set)
 *   3. Classifies articles with keyword-based severity rules
 *   4. Writes new adverse_media rows (deduplicating by headline + supplier)
 *   5. The DB trigger handles notifications and under_review flagging.
 *
 * External API keys (optional — gracefully skipped if absent):
 *   SERPAPI_KEY   — for richer news search (falls back to RSS)
 *   HIBP_API_KEY  — HaveIBeenPwned enterprise key
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL              = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SERPAPI_KEY               = Deno.env.get('SERPAPI_KEY');
const HIBP_API_KEY              = Deno.env.get('HIBP_API_KEY');
const INTELOWL_URL              = Deno.env.get('INTELOWL_URL');
const INTELOWL_API_TOKEN        = Deno.env.get('INTELOWL_API_TOKEN');

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// ── Keyword-based severity classifier ───────────────────────

const SEVERITY_RULES: Array<{ severity: 'critical' | 'high' | 'medium' | 'low'; keywords: string[] }> = [
  { severity: 'critical', keywords: ['data breach','ransomware','cyber attack','hack','compromised','espionage','criminal','fraud','indicted','arrested','bankruptcy','insolvency','liquidation'] },
  { severity: 'high',     keywords: ['sanction','penalty','fine','lawsuit','litigation','investigation','regulatory action','gdpr violation','data leak','security incident','vulnerability','exploit'] },
  { severity: 'medium',   keywords: ['warning','compliance','audit failure','breach of contract','dispute','risk','concern','allegation','probe','scrutiny'] },
  { severity: 'low',      keywords: ['acquisition','merger','layoff','restructuring','leadership change','ceo','executive','partnership'] },
];

const CATEGORY_MAP: Record<string, string> = {
  breach: 'breach', ransomware: 'breach', hack: 'breach', 'cyber attack': 'breach', exploit: 'breach',
  sanction: 'sanction', penalty: 'sanction', fine: 'sanction',
  lawsuit: 'litigation', litigation: 'litigation', indicted: 'litigation',
  bankruptcy: 'financial', insolvency: 'financial', merger: 'financial', acquisition: 'financial',
  gdpr: 'regulatory', compliance: 'regulatory', regulatory: 'regulatory',
};

function classify(text: string): { severity: 'critical' | 'high' | 'medium' | 'low' | 'info'; category: string } {
  const lower = text.toLowerCase();
  for (const rule of SEVERITY_RULES) {
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) {
        const category = Object.entries(CATEGORY_MAP).find(([k]) => lower.includes(k))?.[1] ?? 'other';
        return { severity: rule.severity, category };
      }
    }
  }
  return { severity: 'info', category: 'other' };
}

// ── Google News RSS fetch ────────────────────────────────────

interface NewsItem {
  title:       string;
  link:        string;
  pubDate:     string | null;
  description: string;
}

async function fetchGoogleNewsRss(query: string): Promise<NewsItem[]> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query + ' cybersecurity OR breach OR sanction OR fraud')}&hl=en-US&gl=US&ceid=US:en`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return [];
    const xml = await res.text();
    const items: NewsItem[] = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let m: RegExpExecArray | null;
    while ((m = itemRegex.exec(xml)) !== null && items.length < 10) {
      const block = m[1];
      const title    = (/<title><!\[CDATA\[(.*?)\]\]><\/title>/.exec(block) ?? /<title>(.*?)<\/title>/.exec(block))?.[1]?.trim() ?? '';
      const link     = (/<link>(.*?)<\/link>/.exec(block))?.[1]?.trim() ?? '';
      const pubDate  = (/<pubDate>(.*?)<\/pubDate>/.exec(block))?.[1]?.trim() ?? null;
      const desc     = (/<description><!\[CDATA\[(.*?)\]\]><\/description>/.exec(block) ?? /<description>(.*?)<\/description>/.exec(block))?.[1]?.trim() ?? '';
      if (title) items.push({ title, link, pubDate, description: desc });
    }
    return items;
  } catch {
    return [];
  }
}

// ── SerpAPI news fetch (richer, used when key available) ─────

async function fetchSerpApiNews(query: string): Promise<NewsItem[]> {
  if (!SERPAPI_KEY) return [];
  try {
    const url = `https://serpapi.com/search.json?engine=google_news&q=${encodeURIComponent(query)}&api_key=${SERPAPI_KEY}&num=10`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return [];
    const json = await res.json();
    return ((json.news_results ?? []) as any[]).map((r: any) => ({
      title:       r.title ?? '',
      link:        r.link  ?? '',
      pubDate:     r.date  ?? null,
      description: r.snippet ?? '',
    }));
  } catch {
    return [];
  }
}

// ── IntelOwl domain enrichment ───────────────────────────────

async function checkIntelOwl(domain: string): Promise<NewsItem[]> {
  if (!INTELOWL_URL || !INTELOWL_API_TOKEN || !domain) return [];
  try {
    // Submit analysis job
    const submitRes = await fetch(`${INTELOWL_URL}/api/jobs/analyze_observable`, {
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
    if (!submitRes.ok) return [];
    const { job_id, id } = await submitRes.json();
    const jobId = job_id ?? id;
    if (!jobId) return [];

    // Poll for result (max 20s — IntelOwl is self-hosted so should be fast)
    const start = Date.now();
    let job: any = null;
    while (Date.now() - start < 20_000) {
      await new Promise(r => setTimeout(r, 2_000));
      const pollRes = await fetch(`${INTELOWL_URL}/api/jobs/${jobId}/`, {
        headers: { 'Authorization': `Token ${INTELOWL_API_TOKEN}` },
        signal: AbortSignal.timeout(5_000),
      });
      if (!pollRes.ok) break;
      const data = await pollRes.json();
      if (['reported', 'failed', 'killed'].includes(data.status)) { job = data; break; }
    }
    if (!job || job.status !== 'reported') return [];

    // Collect malicious findings across analyzer reports
    const items: NewsItem[] = [];
    for (const r of (job.analyzer_reports ?? []) as any[]) {
      if (r.status !== 'SUCCESS') continue;
      const rep = r.report ?? {};
      const isMalicious =
        rep.malicious === true ||
        (rep.positives ?? 0) > 0 ||
        (rep.data?.attributes?.last_analysis_stats?.malicious ?? 0) > 0 ||
        rep.is_abusive === true ||
        (rep.abuse_confidence_score ?? 0) > 50 ||
        rep.query_status === 'is_listed' ||
        (Array.isArray(rep.threat_types) && rep.threat_types.length > 0);

      if (isMalicious) {
        const detail = rep.verbose_msg ?? rep.message ?? JSON.stringify(rep).slice(0, 200);
        items.push({
          title:       `IntelOwl [${r.name}]: Threat detected on ${domain}`,
          link:        `${INTELOWL_URL}/jobs/${jobId}/visualizer`,
          pubDate:     new Date().toISOString(),
          description: detail,
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

// ── HIBP breach check ────────────────────────────────────────

async function checkHibp(domain: string): Promise<NewsItem[]> {
  if (!HIBP_API_KEY || !domain) return [];
  try {
    const url = `https://haveibeenpwned.com/api/v3/breacheddomain/${encodeURIComponent(domain)}`;
    const res = await fetch(url, {
      headers: { 'hibp-api-key': HIBP_API_KEY, 'user-agent': 'Riskora-TPRM/1.0' },
      signal: AbortSignal.timeout(8_000),
    });
    if (res.status === 404) return [];
    if (!res.ok) return [];
    const breaches: any[] = await res.json();
    return breaches.map((b: any) => ({
      title:       `HIBP: Data breach — ${b.Name ?? domain}`,
      link:        `https://haveibeenpwned.com/PwnedWebsites#${b.Name ?? ''}`,
      pubDate:     b.BreachDate ?? null,
      description: b.Description ?? `${b.DataClasses?.join(', ')} data exposed`,
    }));
  } catch {
    return [];
  }
}

// ── Main handler ─────────────────────────────────────────────

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS });
  }

  const authHeader    = req.headers.get('authorization') || '';
  const isCron        = req.headers.get('x-cron-invocation') === 'true';
  const isServiceRole = authHeader.includes(SUPABASE_SERVICE_ROLE_KEY);
  const hasJwt        = authHeader.toLowerCase().startsWith('bearer ');

  if (!isCron && !isServiceRole && !hasJwt) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });
  }

  // Optional: narrow to a single supplier from request body
  let supplierFilter: string | null = null;
  try {
    const body = await req.json().catch(() => ({}));
    supplierFilter = body?.supplier_id ?? null;
  } catch { /* no body */ }

  const stats = { suppliers: 0, articles_found: 0, new_events: 0, errors: [] as string[] };

  // Load active suppliers (with websites for HIBP)
  const query = supabase
    .from('suppliers')
    .select('id, name, website')
    .in('status', ['pending','approved','under_review']);

  if (supplierFilter) query.eq('id', supplierFilter);

  const { data: suppliers, error: suppErr } = await query;
  if (suppErr || !suppliers) {
    return new Response(JSON.stringify({ ok: false, error: String(suppErr) }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  for (const supplier of suppliers) {
    stats.suppliers++;
    const newsItems: NewsItem[] = [];

    // Fetch news (SerpAPI preferred, RSS fallback)
    const serpItems = await fetchSerpApiNews(supplier.name);
    if (serpItems.length > 0) {
      newsItems.push(...serpItems);
    } else {
      newsItems.push(...await fetchGoogleNewsRss(supplier.name));
    }

    // HIBP + IntelOwl checks on domain
    if (supplier.website) {
      const domain = supplier.website.replace(/^https?:\/\//, '').split('/')[0];
      newsItems.push(...await checkHibp(domain));
      newsItems.push(...await checkIntelOwl(domain));
    }

    stats.articles_found += newsItems.length;

    for (const item of newsItems) {
      if (!item.title) continue;

      // Skip if already ingested (same headline for this supplier)
      const { data: existing } = await supabase
        .from('adverse_media')
        .select('id')
        .eq('supplier_id', supplier.id)
        .eq('headline', item.title)
        .limit(1);

      if (existing && existing.length > 0) continue;

      const { severity, category } = classify(item.title + ' ' + item.description);

      try {
        await supabase.from('adverse_media').insert({
          supplier_id:  supplier.id,
          source_url:   item.link || null,
          source_name:  item.title.startsWith('IntelOwl')
            ? 'IntelOwl'
            : item.title.startsWith('HIBP')
              ? 'HaveIBeenPwned'
              : SERPAPI_KEY ? 'SerpAPI/Google News' : 'Google News RSS',
          headline:     item.title,
          content:      item.description || null,
          severity,
          category,
          published_at: item.pubDate ? new Date(item.pubDate).toISOString() : null,
          created_by:   null, // system-ingested
        });
        stats.new_events++;
      } catch (insertErr) {
        stats.errors.push(`Insert failed for "${item.title}": ${String(insertErr)}`);
      }
    }
  }

  return new Response(
    JSON.stringify({ ok: true, ...stats }),
    { headers: { ...CORS, 'Content-Type': 'application/json' } },
  );
});
