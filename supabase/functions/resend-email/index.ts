import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

const GMAIL_USER = Deno.env.get('GMAIL_USER');
const GMAIL_APP_PASSWORD = Deno.env.get('GMAIL_APP_PASSWORD');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://www.riskora.me',
  'https://riskora.me',
  ...(Deno.env.get('ALLOWED_ORIGINS') || '').split(',').map((o: string) => o.trim()).filter(Boolean),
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

function normalizeRecipients(to: unknown): string[] {
  if (!Array.isArray(to)) return [];
  return to
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v.includes('@'))
    .slice(0, 5);
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    if (req.method !== 'POST') {
      return jsonResponse(req, 405, { success: false, error: 'Method not allowed' });
    }

    if (!GMAIL_USER || !GMAIL_APP_PASSWORD || !supabaseAdmin) {
      return jsonResponse(req, 500, { success: false, error: 'Function misconfigured' });
    }

    const user = await getRequestUser(req);
    if (!user || !(await userHasAllowedRole(user.id))) {
      return jsonResponse(req, 403, { success: false, error: 'Forbidden' });
    }

    if (!checkRateLimit(`email:${user.id}`, 20, 60_000)) {
      return jsonResponse(req, 429, { success: false, error: 'Too many requests' });
    }

    const { to, subject, html, attachments, replyTo, fromName } = await req.json();
    const recipients = normalizeRecipients(to);

    if (!subject || !html || recipients.length === 0) {
      return jsonResponse(req, 400, { success: false, error: 'Missing required fields: to, subject, html' });
    }

    // Build the From display name: "Jean Dupont via Riskora" when consultant name provided
    const displayName = fromName ? `${fromName} via Riskora` : 'Riskora';

    console.log('📧 Sending email via Gmail:', { userId: user.id, to: recipients, subject, replyTo });

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: GMAIL_USER,
        pass: GMAIL_APP_PASSWORD,
      },
    });

    const mailOptions: Record<string, unknown> = {
      from: `${displayName} <${GMAIL_USER}>`,
      to: recipients.join(', '),
      subject,
      html,
      // Reply-To routes supplier replies directly to the consultant's inbox
      ...(replyTo ? { replyTo } : {}),
    };

    if (attachments && attachments.length > 0) {
      mailOptions.attachments = attachments.map((a: { filename: string; content: string }) => ({
        filename: a.filename,
        content: Buffer.from(a.content, 'base64'),
        encoding: 'base64',
      }));
    }

    const info = await transporter.sendMail(mailOptions);
    console.log('✅ Email sent via Gmail:', info.messageId);

    return jsonResponse(req, 200, { success: true, messageId: info.messageId });
  } catch (error) {
    console.error('Error in email function:', error);
    return jsonResponse(req, 400, { success: false, error: String(error) });
  }
});
