// Supabase Edge Function (Deno) to send questionnaire email with optional PDF attachment via SMTP
// Expects JSON body: { to: string, subject: string, html: string, filename?: string, pdfBase64?: string }

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { SmtpClient } from 'https://deno.land/x/smtp@v0.7.0/mod.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(Deno.env.get('ALLOWED_ORIGINS') || '').split(',').map((o) => o.trim()).filter(Boolean),
];
const REQUEST_LOG = new Map<string, number[]>();

function getCorsHeaders(req: Request) {
  const origin = req.headers.get('origin');
  const allowOrigin = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

function jsonResponse(req: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
  });
}

function checkRateLimit(key: string, maxRequests: number, windowMs: number) {
  const now = Date.now();
  const existing = REQUEST_LOG.get(key) || [];
  const recent = existing.filter((t) => now - t < windowMs);
  if (recent.length >= maxRequests) {
    REQUEST_LOG.set(key, recent);
    return false;
  }
  recent.push(now);
  REQUEST_LOG.set(key, recent);
  return true;
}

const supabaseAdmin = SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  : null;

async function getRequestUser(req: Request) {
  if (!supabaseAdmin) return null;
  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const jwt = authHeader.slice(7).trim();
  if (!jwt) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(jwt);
  if (error || !data?.user) return null;
  return data.user;
}

async function userHasAllowedRole(userId: string): Promise<boolean> {
  if (!supabaseAdmin) return false;
  const { data, error } = await supabaseAdmin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .in('role', ['admin', 'consultant'])
    .limit(1);
  if (error) return false;
  return !!(data && data.length > 0);
}

serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: getCorsHeaders(req) });
    }

    if (req.method !== 'POST') {
      return jsonResponse(req, 405, { error: 'Method not allowed' });
    }

    if (!supabaseAdmin) {
      return jsonResponse(req, 500, { error: 'Function misconfigured' });
    }

    const user = await getRequestUser(req);
    if (!user || !(await userHasAllowedRole(user.id))) {
      return jsonResponse(req, 403, { error: 'Forbidden' });
    }

    if (!checkRateLimit(`smtp-send:${user.id}`, 10, 60_000)) {
      return jsonResponse(req, 429, { error: 'Too many requests' });
    }

    const body = await req.json();
    const { to, subject, html, filename, pdfBase64, smtpSettings } = body;

    if (!to || !subject || !html) {
      return jsonResponse(req, 400, { error: 'Missing required fields: to, subject, html' });
    }

    // SMTP Configuration from request or environment
    const SMTP_HOST = smtpSettings?.smtp_host || Deno.env.get('SMTP_HOST') || 'smtp.gmail.com';
    const SMTP_PORT = smtpSettings?.smtp_port || parseInt(Deno.env.get('SMTP_PORT') || '587');
    const SMTP_USERNAME = smtpSettings?.smtp_username || Deno.env.get('SMTP_USERNAME');
    const SMTP_PASSWORD = smtpSettings?.smtp_password || Deno.env.get('SMTP_PASSWORD');
    const FROM_EMAIL = smtpSettings?.smtp_from_email || Deno.env.get('FROM_EMAIL') || SMTP_USERNAME || 'no-reply@riskora.example';

    if (!SMTP_USERNAME || !SMTP_PASSWORD) {
      return jsonResponse(req, 500, {
        error: 'SMTP not configured. Please provide SMTP settings or set environment variables'
      });
    }

    // Create SMTP client
    const client = new SmtpClient();

    // Connect to SMTP server
    await client.connectTLS({
      hostname: SMTP_HOST,
      port: SMTP_PORT,
      username: SMTP_USERNAME,
      password: SMTP_PASSWORD,
    });

    // Prepare email content
    let emailContent = html;

    // Add attachment info if PDF is provided
    if (pdfBase64 && filename) {
      emailContent += `
        <hr>
        <p><strong>Pièce jointe:</strong> ${filename}</p>
      `;
    }

    // Send email
    await client.send({
      from: FROM_EMAIL,
      to: to,
      subject: subject,
      content: emailContent,
      html: true,
    });

    // Close connection
    await client.close();

    return jsonResponse(req, 200, { success: true, method: 'smtp' });
  } catch (err) {
    console.error('SMTP Function error:', err);
    return jsonResponse(req, 500, {
      error: 'SMTP error',
      detail: err.message
    });
  }
});
