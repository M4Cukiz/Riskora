/**
 * scrape-website Edge Function
 *
 * Server-side fetching for supplier OSINT — no CORS proxy needed.
 * Handles two modes:
 *
 *   HTML mode (default):
 *     POST body: { url: string }
 *     Returns:   { html: string, finalUrl: string }
 *
 *   JSON proxy mode:
 *     POST body: { url: string, mode: "json" }
 *     Returns:   { data: unknown, finalUrl: string }
 *
 * Use the JSON proxy mode for any third-party API that blocks browser CORS
 * (e.g. OpenCorporates). No API keys are forwarded — only public endpoints.
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:8080',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:8080',
  'https://www.riskora.me',
  'https://riskora.me',
  ...(Deno.env.get('ALLOWED_ORIGINS') || '').split(',').map((o: string) => o.trim()).filter(Boolean),
];

const MAX_BODY_BYTES = 512 * 1024; // 512 KB cap — we only need meta tags and links
const FETCH_TIMEOUT_MS = 10_000;

function corsHeaders(req: Request) {
  const origin = req.headers.get('origin') ?? '';
  const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

function json(req: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(req) },
  });
}

/** Normalise and validate URL — only http/https, no localhost/private IPs */
function validateUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
  } catch {
    throw new Error('Invalid URL');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http/https URLs are allowed');
  }

  // Block SSRF: no private/loopback addresses
  const host = url.hostname.toLowerCase();
  const blocked = [
    /^localhost$/,
    /^127\./,
    /^10\./,
    /^192\.168\./,
    /^172\.(1[6-9]|2\d|3[01])\./,
    /^::1$/,
    /^0\.0\.0\.0$/,
  ];
  if (blocked.some((re) => re.test(host))) {
    throw new Error('Private/loopback addresses are not allowed');
  }

  return url.toString();
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return json(req, 405, { error: 'Method not allowed' });
  }

  let body: { url?: string; mode?: string };
  try {
    body = await req.json();
  } catch {
    return json(req, 400, { error: 'Invalid JSON body' });
  }

  if (!body.url || typeof body.url !== 'string') {
    return json(req, 400, { error: 'Missing required field: url' });
  }

  let targetUrl: string;
  try {
    targetUrl = validateUrl(body.url);
  } catch (e) {
    return json(req, 400, { error: (e as Error).message });
  }

  const isJsonMode = body.mode === 'json';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    const response = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Riskora/1.0; +https://riskora.me)',
        'Accept': isJsonMode
          ? 'application/json, */*;q=0.8'
          : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en,fr;q=0.8',
      },
      redirect: 'follow',
    });

    clearTimeout(timer);

    if (!response.ok) {
      return json(req, 502, { error: `Upstream returned ${response.status}` });
    }

    // ── JSON proxy mode ──────────────────────────────────────────────────────
    if (isJsonMode) {
      let data: unknown;
      try {
        data = await response.json();
      } catch {
        return json(req, 502, { error: 'Upstream did not return valid JSON' });
      }
      return json(req, 200, { data, finalUrl: response.url });
    }

    // ── HTML mode ────────────────────────────────────────────────────────────
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      return json(req, 415, { error: 'URL does not return HTML content' });
    }

    // Read up to MAX_BODY_BYTES — we only need meta tags and link elements
    const reader = response.body?.getReader();
    if (!reader) return json(req, 502, { error: 'Empty response body' });

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      totalBytes += value.byteLength;
      if (totalBytes >= MAX_BODY_BYTES) break;
    }

    reader.cancel().catch(() => {});

    const html = new TextDecoder().decode(
      chunks.reduce((acc, chunk) => {
        const merged = new Uint8Array(acc.length + chunk.length);
        merged.set(acc);
        merged.set(chunk, acc.length);
        return merged;
      }, new Uint8Array(0))
    );

    return json(req, 200, { html, finalUrl: response.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Fetch failed';
    if (message.includes('aborted') || message.includes('timed out')) {
      return json(req, 504, { error: 'Request timed out' });
    }
    return json(req, 502, { error: message });
  }
});
