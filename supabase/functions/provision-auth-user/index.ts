import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://www.riskora.me',
  'https://riskora.me',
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

async function userHasAllowedRole(userId: string) {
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
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    if (req.method !== 'POST') {
      return jsonResponse(req, 405, { success: false, error: 'Method not allowed' });
    }

    if (!supabaseAdmin) {
      return jsonResponse(req, 500, { success: false, error: 'Function misconfigured' });
    }

    const user = await getRequestUser(req);
    if (!user || !(await userHasAllowedRole(user.id))) {
      return jsonResponse(req, 403, { success: false, error: 'Forbidden' });
    }

    if (!checkRateLimit(`provision-user:${user.id}`, 10, 60_000)) {
      return jsonResponse(req, 429, { success: false, error: 'Too many requests' });
    }

    const body = await req.json();
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
    const allowExisting = body?.allowExisting !== false;

    if (!email || !email.includes('@')) {
      return jsonResponse(req, 400, { success: false, error: 'Valid email is required' });
    }

    if (!password || password.length < 8) {
      return jsonResponse(req, 400, { success: false, error: 'Password must be at least 8 characters' });
    }

    const { data: existingProfile, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('user_id')
      .ilike('email', email)
      .maybeSingle();

    if (profileErr && profileErr.code !== 'PGRST116') {
      return jsonResponse(req, 500, { success: false, error: 'Profile lookup failed' });
    }

    if (existingProfile?.user_id) {
      if (!allowExisting) {
        return jsonResponse(req, 409, { success: false, error: 'Email already registered' });
      }
      return jsonResponse(req, 200, {
        success: true,
        userId: existingProfile.user_id,
        created: false,
      });
    }

    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
      },
    });

    if (createErr || !created?.user?.id) {
      return jsonResponse(req, 400, {
        success: false,
        error: createErr?.message || 'Unable to create user',
      });
    }

    return jsonResponse(req, 200, {
      success: true,
      userId: created.user.id,
      created: true,
    });
  } catch (error) {
    console.error('provision-auth-user error:', error);
    return jsonResponse(req, 400, { success: false, error: 'Invalid request' });
  }
});
