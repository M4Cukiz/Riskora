/**
 * Threat Intelligence Service
 *
 * Provides a unified interface over multiple live threat intel feeds.
 * Each source is optional — gracefully skipped when API keys are absent.
 *
 * Supported feeds:
 *   • VirusTotal (domain/IP reputation via Edge Function proxy)
 *   • HIBP (HaveIBeenPwned — data breach lookup by domain)
 *   • IntelOwl (self-hosted multi-source threat aggregation platform)
 *   • Ingest-adverse-media Edge Function (Google News + SerpAPI)
 */

import { supabase } from 'integrations/supabase/client';

export type ThreatLevel = 'critical' | 'high' | 'medium' | 'low' | 'clean' | 'unknown';

export interface IntelOwlResult {
  job_id:          number;
  status:          string;
  observable:      string;
  total_analyzers: number;
  malicious_count: number;
  threat_score:    number;
  verdict:         'malicious' | 'clean';
  findings:        Array<{ analyzer: string; verdict: string; detail: string }>;
}

export interface ThreatIntelResult {
  supplier_id:     string;
  supplier_name:   string;
  domain:          string | null;
  checked_at:      string;
  overall_level:   ThreatLevel;
  sources: {
    virustotal?:    VirusTotalResult;
    hibp?:          HibpResult;
    intelowl?:      IntelOwlResult;
    adverse_media?: AdverseMediaSummary;
  };
  findings:        ThreatFinding[];
}

export interface VirusTotalResult {
  malicious:    number;
  suspicious:   number;
  harmless:     number;
  undetected:   number;
  reputation:   number;
  categories:   string[];
  last_analysis: string | null;
}

export interface HibpResult {
  breach_count: number;
  breaches:     Array<{ name: string; date: string; data_classes: string[] }>;
}

export interface AdverseMediaSummary {
  total_open:    number;
  critical:      number;
  high:          number;
}

export interface ThreatFinding {
  source:      string;
  level:       ThreatLevel;
  title:       string;
  description: string;
}

function domainFromUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

function scoreToLevel(malicious: number, suspicious: number): ThreatLevel {
  if (malicious >= 5)              return 'critical';
  if (malicious >= 2)              return 'high';
  if (malicious >= 1 || suspicious >= 3) return 'medium';
  if (suspicious >= 1)             return 'low';
  return 'clean';
}

// ── VirusTotal via Edge Function proxy ───────────────────────
// The proxy edge function holds the VT_API_KEY secret server-side.

async function checkVirusTotal(domain: string): Promise<VirusTotalResult | null> {
  try {
    const { data, error } = await supabase.functions.invoke('threat-intel-lookup', {
      body: { source: 'virustotal', domain },
    });
    if (error || !data?.virustotal) return null;
    const vt = data.virustotal;
    return {
      malicious:    vt.malicious    ?? 0,
      suspicious:   vt.suspicious   ?? 0,
      harmless:     vt.harmless     ?? 0,
      undetected:   vt.undetected   ?? 0,
      reputation:   vt.reputation   ?? 0,
      categories:   vt.categories   ?? [],
      last_analysis: vt.last_analysis_date ?? null,
    };
  } catch {
    return null;
  }
}

// ── HIBP via Edge Function proxy ─────────────────────────────

async function checkHibp(domain: string): Promise<HibpResult | null> {
  try {
    const { data, error } = await supabase.functions.invoke('threat-intel-lookup', {
      body: { source: 'hibp', domain },
    });
    if (error || !data?.hibp) return null;
    return {
      breach_count: data.hibp.length ?? 0,
      breaches: (data.hibp ?? []).map((b: any) => ({
        name:         b.Name        ?? '',
        date:         b.BreachDate  ?? '',
        data_classes: b.DataClasses ?? [],
      })),
    };
  } catch {
    return null;
  }
}

// ── IntelOwl via Edge Function proxy ────────────────────────

async function checkIntelOwl(domain: string): Promise<IntelOwlResult | null> {
  try {
    const { data, error } = await supabase.functions.invoke('threat-intel-lookup', {
      body: { source: 'intelowl', domain },
    });
    if (error || !data?.intelowl) return null;
    return data.intelowl as IntelOwlResult;
  } catch {
    return null;
  }
}

// ── Adverse media summary from DB ───────────────────────────

async function getAdverseMediaSummary(supplierId: string): Promise<AdverseMediaSummary> {
  const { data } = await supabase
    .from('adverse_media')
    .select('severity')
    .eq('supplier_id', supplierId)
    .eq('resolved', false)
    .eq('false_positive', false);

  const rows = data ?? [];
  return {
    total_open: rows.length,
    critical:   rows.filter(r => r.severity === 'critical').length,
    high:       rows.filter(r => r.severity === 'high').length,
  };
}

// ── Aggregate overall threat level ──────────────────────────

function aggregateLevel(sources: ThreatIntelResult['sources']): ThreatLevel {
  const levels: ThreatLevel[] = [];

  if (sources.virustotal) {
    levels.push(scoreToLevel(sources.virustotal.malicious, sources.virustotal.suspicious));
  }
  if (sources.hibp && sources.hibp.breach_count > 0) {
    levels.push(sources.hibp.breach_count >= 3 ? 'high' : 'medium');
  }
  if (sources.intelowl) {
    const s = sources.intelowl.threat_score;
    if (s >= 75)      levels.push('critical');
    else if (s >= 50) levels.push('high');
    else if (s >= 25) levels.push('medium');
    else if (s > 0)   levels.push('low');
    else              levels.push('clean');
  }
  if (sources.adverse_media) {
    if (sources.adverse_media.critical > 0) levels.push('critical');
    else if (sources.adverse_media.high > 0) levels.push('high');
  }

  if (levels.includes('critical')) return 'critical';
  if (levels.includes('high'))     return 'high';
  if (levels.includes('medium'))   return 'medium';
  if (levels.includes('low'))      return 'low';
  if (levels.includes('clean'))    return 'clean';
  return 'unknown';
}

// ── Public API ───────────────────────────────────────────────

export async function runThreatIntelCheck(supplier: {
  id:      string;
  name:    string;
  website: string | null;
}): Promise<ThreatIntelResult> {
  const domain = domainFromUrl(supplier.website);

  const [vtResult, hibpResult, intelOwlResult, amSummary] = await Promise.all([
    domain ? checkVirusTotal(domain) : Promise.resolve(null),
    domain ? checkHibp(domain)       : Promise.resolve(null),
    domain ? checkIntelOwl(domain)   : Promise.resolve(null),
    getAdverseMediaSummary(supplier.id),
  ]);

  const sources: ThreatIntelResult['sources'] = {};
  if (vtResult)        sources.virustotal  = vtResult;
  if (hibpResult)      sources.hibp        = hibpResult;
  if (intelOwlResult)  sources.intelowl    = intelOwlResult;
  sources.adverse_media = amSummary;

  const findings: ThreatFinding[] = [];

  if (vtResult && vtResult.malicious > 0) {
    findings.push({
      source:      'VirusTotal',
      level:       scoreToLevel(vtResult.malicious, vtResult.suspicious),
      title:       `${vtResult.malicious} vendor engine(s) flagged this domain as malicious`,
      description: `Domain: ${domain}. Categories: ${vtResult.categories.join(', ') || 'none'}`,
    });
  }

  if (hibpResult && hibpResult.breach_count > 0) {
    findings.push({
      source:      'HaveIBeenPwned',
      level:       hibpResult.breach_count >= 3 ? 'high' : 'medium',
      title:       `${hibpResult.breach_count} data breach(es) detected for ${domain}`,
      description: hibpResult.breaches
        .slice(0, 3)
        .map(b => `${b.name} (${b.date}) — ${b.data_classes.slice(0, 3).join(', ')}`)
        .join('; '),
    });
  }

  if (intelOwlResult && intelOwlResult.verdict === 'malicious') {
    const level: ThreatLevel =
      intelOwlResult.threat_score >= 75 ? 'critical' :
      intelOwlResult.threat_score >= 50 ? 'high'     :
      intelOwlResult.threat_score >= 25 ? 'medium'   : 'low';
    findings.push({
      source:      'IntelOwl',
      level,
      title:       `IntelOwl: ${intelOwlResult.malicious_count}/${intelOwlResult.total_analyzers} analyzer(s) flagged ${domain} (score ${intelOwlResult.threat_score}%)`,
      description: intelOwlResult.findings
        .slice(0, 3)
        .map(f => `[${f.analyzer}] ${f.detail}`)
        .join(' | '),
    });
  }

  if (amSummary.critical > 0) {
    findings.push({
      source:      'Adverse Media',
      level:       'critical',
      title:       `${amSummary.critical} critical adverse media event(s) detected`,
      description: 'Review the Adverse Media tab for details and required actions.',
    });
  } else if (amSummary.high > 0) {
    findings.push({
      source:      'Adverse Media',
      level:       'high',
      title:       `${amSummary.high} high-severity adverse media event(s) detected`,
      description: 'Review the Adverse Media tab for details.',
    });
  }

  const result: ThreatIntelResult = {
    supplier_id:   supplier.id,
    supplier_name: supplier.name,
    domain,
    checked_at:    new Date().toISOString(),
    overall_level: aggregateLevel(sources),
    sources,
    findings,
  };

  // Persist to supplier_intelligence for history
  if (findings.length > 0) {
    await supabase.from('supplier_intelligence').insert({
      supplier_id:      supplier.id,
      source:           'threat_intel',
      data_type:        'threat_intel',
      title:            `Threat intel check — ${result.overall_level.toUpperCase()}`,
      content:          JSON.stringify(findings),
      confidence_score: 0.85,
      expires_at:       new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      metadata:         { domain, sources: Object.keys(sources), checked_at: result.checked_at },
    });
  }

  return result;
}
