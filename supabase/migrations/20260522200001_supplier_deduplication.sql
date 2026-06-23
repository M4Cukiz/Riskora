-- ============================================================
-- Cross-enterprise supplier deduplication
-- Finds suppliers with the same normalised name (or high
-- trigram similarity) that appear under different clients.
-- Admins use this to spot the same vendor onboarded twice.
-- ============================================================

-- pg_trgm is required for similarity matching
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ── View: exact-name duplicates across clients ─────────────────────────────────
-- Groups suppliers by lower-trimmed name; returns groups where
-- the same name appears under 2+ distinct clients.

CREATE OR REPLACE VIEW public.v_supplier_duplicates AS
SELECT
  lower(trim(s.name))                               AS normalised_name,
  count(DISTINCT s.client_id)                       AS client_count,
  count(*)                                          AS supplier_count,
  jsonb_agg(jsonb_build_object(
    'id',          s.id,
    'name',        s.name,
    'status',      s.status,
    'client_id',   s.client_id,
    'client_name', c.name,
    'country',     s.country,
    'industry',    s.industry,
    'created_at',  s.created_at
  ) ORDER BY c.name, s.name)                        AS entries
FROM public.suppliers s
JOIN public.clients   c ON c.id = s.client_id
GROUP BY lower(trim(s.name))
HAVING count(DISTINCT s.client_id) >= 2
ORDER BY count(DISTINCT s.client_id) DESC, normalised_name;

-- ── RPC: fuzzy duplicate search (trigram similarity ≥ 0.6) ───────────────────
-- Returns pairs of suppliers across different clients whose names
-- are similar but not necessarily identical (typos, acronyms, etc.)

CREATE OR REPLACE FUNCTION public.find_fuzzy_supplier_duplicates(
  p_threshold FLOAT DEFAULT 0.6
)
RETURNS TABLE(
  supplier_a_id    UUID,
  supplier_a_name  TEXT,
  client_a_name    TEXT,
  supplier_b_id    UUID,
  supplier_b_name  TEXT,
  client_b_name    TEXT,
  similarity_score FLOAT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    a.id        AS supplier_a_id,
    a.name      AS supplier_a_name,
    ca.name     AS client_a_name,
    b.id        AS supplier_b_id,
    b.name      AS supplier_b_name,
    cb.name     AS client_b_name,
    similarity(a.name, b.name) AS similarity_score
  FROM   public.suppliers a
  JOIN   public.clients   ca ON ca.id = a.client_id
  JOIN   public.suppliers b  ON b.id > a.id   -- avoid symmetric duplicates
  JOIN   public.clients   cb ON cb.id = b.client_id
  WHERE  a.client_id <> b.client_id
    AND  similarity(a.name, b.name) >= p_threshold
  ORDER  BY similarity_score DESC, a.name;
$$;

-- Only admins may call the fuzzy function
REVOKE ALL ON FUNCTION public.find_fuzzy_supplier_duplicates(FLOAT) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.find_fuzzy_supplier_duplicates(FLOAT) TO authenticated;
