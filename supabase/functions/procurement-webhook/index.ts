// @ts-nocheck
/**
 * procurement-webhook — Supabase Edge Function
 *
 * POST /functions/v1/procurement-webhook
 *   X-Api-Key: <raw_api_key>          (issued via admin UI)
 *   Content-Type: application/json
 *
 * Body (SAP / Coupa / Oracle compatible subset):
 * {
 *   "name":          "Acme Supplies SAS",          // required
 *   "website":       "https://acme.com",            // optional
 *   "contact_name":  "Jean Dupont",                 // optional
 *   "contact_email": "jean@acme.com",               // optional
 *   "country":       "France",                      // optional (default: France)
 *   "industry":      "Logistics",                   // optional
 *   "size":          "pme",                         // optional: startup|pme|eti|grande_entreprise
 *   "is_it_supplier": false,                        // optional
 *   "notes":         "Auto-created via SAP S4/HANA" // optional
 * }
 *
 * On success returns:
 *   201 { supplier_id, action: "created"|"already_exists" }
 *
 * Authentication:
 *   The raw key is SHA-256 hashed and compared against webhook_api_keys.key_hash.
 *   If valid, client_id and consultant_id are resolved from the key row.
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHash } from 'node:crypto';

const SUPABASE_URL              = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'X-Api-Key, Content-Type',
};

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  // ── Authenticate via API key ─────────────────────────────────────────────
  const rawKey = req.headers.get('X-Api-Key') ?? '';
  if (!rawKey) return json({ error: 'Missing X-Api-Key header' }, 401);

  const keyHash = createHash('sha256').update(rawKey).digest('hex');

  const { data: keyRow, error: keyErr } = await db
    .from('webhook_api_keys')
    .select('id, client_id, consultant_id, label')
    .eq('key_hash', keyHash)
    .eq('active', true)
    .single();

  if (keyErr || !keyRow) {
    return json({ error: 'Invalid or inactive API key' }, 401);
  }

  // ── Parse body ───────────────────────────────────────────────────────────
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const name = (body.name as string | undefined)?.trim();
  if (!name) return json({ error: '"name" is required' }, 400);

  const VALID_SIZES = ['startup', 'pme', 'eti', 'grande_entreprise'];
  const size = VALID_SIZES.includes(body.size as string) ? body.size as string : 'pme';

  // ── Idempotency: return existing supplier if same name + client ──────────
  const { data: existing } = await db
    .from('suppliers')
    .select('id')
    .eq('client_id', keyRow.client_id)
    .ilike('name', name)
    .maybeSingle();

  if (existing) {
    await db.from('webhook_api_keys')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', keyRow.id);
    return json({ supplier_id: existing.id, action: 'already_exists' }, 200);
  }

  // ── Create supplier ──────────────────────────────────────────────────────
  const { data: newSupplier, error: insertErr } = await db
    .from('suppliers')
    .insert({
      client_id:       keyRow.client_id,
      name,
      website:         (body.website as string | null) || null,
      contact_name:    (body.contact_name as string | null) || null,
      contact_email:   (body.contact_email as string | null) || null,
      country:         (body.country as string | null) || 'France',
      industry:        (body.industry as string | null) || null,
      size,
      is_it_supplier:  body.is_it_supplier === true,
      supplier_type:   'new',
      status:          'pending',
      notes:           (body.notes as string | null) || `Auto-créé via webhook (${keyRow.label})`,
    })
    .select('id')
    .single();

  if (insertErr) {
    console.error('[procurement-webhook] insert failed:', insertErr.message);
    return json({ error: 'Failed to create supplier', detail: insertErr.message }, 500);
  }

  // Log activity
  await db.from('activity_logs').insert({
    user_id:     keyRow.consultant_id,
    user_email:  `webhook:${keyRow.label}`,
    action:      'supplier.created',
    entity_type: 'supplier',
    entity_id:   newSupplier.id,
    entity_name: name,
    details:     { source: 'procurement_webhook', key_label: keyRow.label },
  });

  // Update last_used_at on the key
  await db.from('webhook_api_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', keyRow.id);

  return json({ supplier_id: newSupplier.id, action: 'created' }, 201);
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}
