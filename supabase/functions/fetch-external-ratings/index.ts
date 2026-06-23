// @ts-nocheck
/**
 * fetch-external-ratings — Supabase Edge Function
 *
 * Queries Shodan for a supplier domain and computes an "external exposure"
 * score (0–100, higher = safer). The score is stored in external_ratings
 * and can be used as a 5th scoring pillar in the risk algorithm.
 *
 * POST /functions/v1/fetch-external-ratings
 * Body: { "supplier_id": "<uuid>", "domain": "<optional override>" }
 *
 * Scoring formula:
 *   base = 100
 *   - 2 per open port  (max deduction 40)
 *   - 8 per CVE        (max deduction 40)
 *   - 10 if any critical CVE (CVSS >= 9)
 *   clamped to [0, 100]
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL              = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SHODAN_API_KEY            = Deno.env.get('SHODAN_API_KEY') ?? '';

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

// ── Shodan helpers ────────────────────────────────────────────────────────────

interface ShodanHostResult {
  open_ports: number[];
  vulns?: Record<string, { cvss?: number }>;
  total_results?: number;
}

async function queryShodan(domain: string): Promise<ShodanHostResult | null> {
  if (!SHODAN_API_KEY) return null;

  // Use Shodan DNS resolve first to get IPs
  const resolveUrl = `https://api.shodan.io/dns/resolve?hostnames=${encodeURIComponent(domain)}&key=${SHODAN_API_KEY}`;
  const resolveRes = await fetch(resolveUrl);
  if (!resolveRes.ok) return null;

  const ips: Record<string, string> = await resolveRes.json();
  const ip = ips[domain];
  if (!ip) return null;

  // Query host info
  const hostUrl = `https://api.shodan.io/shodan/host/${ip}?key=${SHODAN_API_KEY}`;
  const hostRes = await fetch(hostUrl);
  if (!hostRes.ok) return null;

  const data = await hostRes.json();
  const ports: number[] = data.ports ?? [];
  const vulns: Record<string, { cvss?: number }> = data.vulns ?? {};
  return { open_ports: ports, vulns };
}

// ── Score computation ─────────────────────────────────────────────────────────

function computeExposureScore(result: ShodanHostResult | null): {
  score: number;
  open_ports: number;
  vulnerability_count: number;
} {
  if (!result) {
    // No Shodan data — return neutral score
    return { score: 50, open_ports: 0, vulnerability_count: 0 };
  }

  const portCount = result.open_ports.length;
  const vulnEntries = Object.entries(result.vulns ?? {});
  const vulnCount = vulnEntries.length;
  const hasCritical = vulnEntries.some(([, v]) => (v.cvss ?? 0) >= 9.0);

  let score = 100;
  score -= Math.min(portCount * 2, 40);
  score -= Math.min(vulnCount * 8, 40);
  if (hasCritical) score -= 10;

  return {
    score: Math.max(0, Math.min(100, score)),
    open_ports: portCount,
    vulnerability_count: vulnCount,
  };
}

// ── Main handler ──────────────────────────────────────────────────────────────

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const body = await req.json().catch(() => ({}));
  const { supplier_id, domain: domainOverride } = body;

  if (!supplier_id) return json({ error: 'supplier_id required' }, 400);

  // Load supplier to get domain if not provided
  const { data: supplier, error: suppErr } = await db
    .from('suppliers')
    .select('id, name, website')
    .eq('id', supplier_id)
    .single();

  if (suppErr || !supplier) return json({ error: 'Supplier not found' }, 404);

  // Derive domain from website URL or use override
  let domain = domainOverride ?? null;
  if (!domain && supplier.website) {
    try {
      const url = new URL(
        supplier.website.startsWith('http') ? supplier.website : `https://${supplier.website}`
      );
      domain = url.hostname.replace(/^www\./, '');
    } catch {
      domain = null;
    }
  }

  // Query Shodan (returns null if no key or domain)
  const shodanResult = domain ? await queryShodan(domain) : null;
  const { score, open_ports, vulnerability_count } = computeExposureScore(shodanResult);

  // Upsert rating — one row per supplier (replace latest)
  const { error: upsertErr } = await db
    .from('external_ratings')
    .upsert(
      {
        supplier_id,
        provider: 'shodan',
        domain,
        open_ports,
        vulnerability_count,
        exposure_score: score,
        raw_data: shodanResult ?? { note: domain ? 'no_shodan_key' : 'no_domain' },
        fetched_at: new Date().toISOString(),
      },
      { onConflict: 'supplier_id,provider' }
    );

  if (upsertErr) {
    // onConflict only works if there's a unique constraint — fall back to delete+insert
    await db.from('external_ratings')
      .delete()
      .eq('supplier_id', supplier_id)
      .eq('provider', 'shodan');

    await db.from('external_ratings').insert({
      supplier_id,
      provider: 'shodan',
      domain,
      open_ports,
      vulnerability_count,
      exposure_score: score,
      raw_data: shodanResult ?? { note: domain ? 'no_shodan_key' : 'no_domain' },
      fetched_at: new Date().toISOString(),
    });
  }

  return json({
    supplier_id,
    domain,
    open_ports,
    vulnerability_count,
    exposure_score: score,
    shodan_available: !!SHODAN_API_KEY && !!domain,
  });
});
