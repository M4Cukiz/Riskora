-- ============================================================
-- Risk Assessment Batch
-- 1. contracts — lifecycle management per supplier
-- 2. external_ratings — Shodan exposure scores
-- 3. get_peer_benchmark() — sector-level benchmarking RPC
-- ============================================================

-- ── 1. Contract lifecycle ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.contracts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id   UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  label         TEXT NOT NULL,
  type          TEXT NOT NULL CHECK (type IN ('nda','dpa','msa','sla','other')),
  start_date    DATE,
  expiry_date   DATE,
  status        TEXT NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active','expired','pending_renewal','terminated')),
  clauses       JSONB  NOT NULL DEFAULT '{}',
  document_url  TEXT,
  created_by    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;

-- Consultants can manage contracts for their own suppliers
CREATE POLICY "consultant_manage_contracts"
  ON public.contracts FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      JOIN public.clients c ON c.id = s.client_id
      WHERE s.id = contracts.supplier_id
        AND c.consultant_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      JOIN public.clients c ON c.id = s.client_id
      WHERE s.id = contracts.supplier_id
        AND c.consultant_id = auth.uid()
    )
  );

-- Admins can view all contracts
CREATE POLICY "admin_view_contracts"
  ON public.contracts FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

-- Auto-set status to 'expired' when expiry_date is in the past
CREATE OR REPLACE FUNCTION public.auto_expire_contract()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.expiry_date IS NOT NULL AND NEW.expiry_date < CURRENT_DATE AND NEW.status = 'active' THEN
    NEW.status := 'expired';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS contracts_auto_expire ON public.contracts;
CREATE TRIGGER contracts_auto_expire
  BEFORE INSERT OR UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.auto_expire_contract();

DROP TRIGGER IF EXISTS contracts_updated_at ON public.contracts;
CREATE TRIGGER contracts_updated_at
  BEFORE UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── 2. External ratings (Shodan) ──────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.external_ratings (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id         UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  provider            TEXT NOT NULL DEFAULT 'shodan',
  domain              TEXT,
  open_ports          INTEGER NOT NULL DEFAULT 0,
  vulnerability_count INTEGER NOT NULL DEFAULT 0,
  exposure_score      INTEGER NOT NULL DEFAULT 50
                        CHECK (exposure_score BETWEEN 0 AND 100),
  raw_data            JSONB,
  fetched_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.external_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "consultant_view_external_ratings"
  ON public.external_ratings FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      JOIN public.clients c ON c.id = s.client_id
      WHERE s.id = external_ratings.supplier_id
        AND c.consultant_id = auth.uid()
    )
  );

CREATE POLICY "service_role_manage_external_ratings"
  ON public.external_ratings FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

CREATE POLICY "admin_view_external_ratings"
  ON public.external_ratings FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

-- ── 3. Peer benchmark RPC ─────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_peer_benchmark(p_supplier_id UUID)
RETURNS TABLE (
  supplier_score  FLOAT,
  sector_avg      FLOAT,
  sector_min      FLOAT,
  sector_max      FLOAT,
  sector_count    BIGINT,
  percentile      INT,
  industry        TEXT
) LANGUAGE sql STABLE SECURITY DEFINER AS $$
  WITH target AS (
    SELECT
      s.industry,
      rsh.inherent_score::FLOAT AS score
    FROM public.suppliers s
    CROSS JOIN LATERAL (
      SELECT inherent_score
      FROM public.risk_score_history
      WHERE supplier_id = s.id
      ORDER BY recorded_at DESC
      LIMIT 1
    ) rsh
    WHERE s.id = p_supplier_id
  ),
  peers AS (
    SELECT rsh.inherent_score::FLOAT AS score
    FROM public.suppliers s
    CROSS JOIN LATERAL (
      SELECT inherent_score
      FROM public.risk_score_history
      WHERE supplier_id = s.id
      ORDER BY recorded_at DESC
      LIMIT 1
    ) rsh
    WHERE s.industry = (SELECT industry FROM target)
      AND s.id != p_supplier_id
  )
  SELECT
    (SELECT score  FROM target),
    AVG(p.score),
    MIN(p.score),
    MAX(p.score),
    COUNT(*),
    CASE
      WHEN COUNT(*) = 0 THEN 50
      ELSE (
        ROUND(
          (SELECT COUNT(*) FROM peers p2 WHERE p2.score <= (SELECT score FROM target))::NUMERIC
          / (COUNT(*) + 1) * 100
        )::INT
      )
    END,
    (SELECT industry FROM target)
  FROM peers p;
$$;

GRANT EXECUTE ON FUNCTION public.get_peer_benchmark(UUID) TO authenticated;
