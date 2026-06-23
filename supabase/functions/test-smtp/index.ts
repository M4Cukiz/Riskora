// Supabase Edge Function to test SMTP connection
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

async function userIsAdmin(userId: string): Promise<boolean> {
  if (!supabaseAdmin) return false;
  const { data, error } = await supabaseAdmin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'admin')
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
      return jsonResponse(req, 405, { success: false, error: 'Method not allowed' });
    }

    if (!supabaseAdmin) {
      return jsonResponse(req, 500, { success: false, error: 'Function misconfigured' });
    }

    const user = await getRequestUser(req);
    if (!user || !(await userIsAdmin(user.id))) {
      return jsonResponse(req, 403, { success: false, error: 'Forbidden' });
    }

    if (!checkRateLimit(`smtp-test:${user.id}`, 5, 60_000)) {
      return jsonResponse(req, 429, { success: false, error: 'Too many requests' });
    }

    const smtpSettings = await req.json();
    const {
      smtp_host,
      smtp_port,
      smtp_username,
      smtp_password,
      smtp_secure
    } = smtpSettings;

    if (!smtp_host || !smtp_port || !smtp_username || !smtp_password) {
      return jsonResponse(req, 400, {
        success: false,
        error: 'Missing required SMTP settings'
      });
    }

    // Create SMTP client
    const client = new SmtpClient();

    try {
      // Test connection to SMTP server
      await client.connectTLS({
        hostname: smtp_host,
        port: smtp_port,
        username: smtp_username,
        password: smtp_password,
      });

      // Close connection (test successful)
      await client.close();

      return jsonResponse(req, 200, {
        success: true,
        message: 'SMTP connection successful'
      });

    } catch (connectionError) {
      console.error('SMTP connection failed:', connectionError);
      return jsonResponse(req, 500, {
        success: false,
        error: 'SMTP connection failed',
        detail: connectionError.message
      });
    }

  } catch (err) {
    console.error('Test SMTP Function error:', err);
    return jsonResponse(req, 500, {
      success: false,
      error: 'Internal server error',
      detail: err.message
    });
  }
});