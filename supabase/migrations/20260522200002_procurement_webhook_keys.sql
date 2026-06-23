-- ============================================================
-- Procurement webhook API keys
-- Admins issue API keys to ERP systems (SAP, Coupa, Oracle).
-- Each key is scoped to one client and one consultant.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.webhook_api_keys (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash      TEXT NOT NULL UNIQUE,   -- SHA-256 hex of the raw key
  label         TEXT NOT NULL,          -- e.g. "SAP S/4HANA – Acme Corp"
  client_id     UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  consultant_id UUID NOT NULL,          -- owner consultant
  active        BOOLEAN NOT NULL DEFAULT true,
  last_used_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.webhook_api_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage webhook keys"
  ON public.webhook_api_keys FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS idx_webhook_api_keys_hash
  ON public.webhook_api_keys(key_hash)
  WHERE active = true;

COMMENT ON TABLE public.webhook_api_keys IS
  'API keys issued to ERP/procurement systems for the procurement inbound webhook.';
