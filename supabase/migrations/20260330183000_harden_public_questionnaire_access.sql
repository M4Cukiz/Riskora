-- Harden public questionnaire token access.
-- Replaces broad row policies with token-scoped RPCs.

DROP POLICY IF EXISTS "Suppliers can view their questionnaire via token" ON public.questionnaire_responses;
DROP POLICY IF EXISTS "Suppliers can update their questionnaire via token" ON public.questionnaire_responses;

CREATE OR REPLACE FUNCTION public.get_public_questionnaire(p_token TEXT)
RETURNS TABLE (
  id UUID,
  supplier_id UUID,
  supplier_sector TEXT,
  supplier_scenario TEXT,
  service_type TEXT,
  responses JSONB,
  status TEXT,
  expires_at TIMESTAMPTZ,
  supplier_name TEXT,
  supplier_contact_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_token IS NULL OR btrim(p_token) = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    qr.id,
    qr.supplier_id,
    qr.supplier_sector,
    qr.supplier_scenario,
    qr.service_type,
    qr.responses,
    qr.status,
    qr.expires_at,
    s.name AS supplier_name,
    s.contact_name AS supplier_contact_name
  FROM public.questionnaire_responses qr
  LEFT JOIN public.suppliers s ON s.id = qr.supplier_id
  WHERE qr.token = p_token
    AND (qr.expires_at IS NULL OR qr.expires_at > now())
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_public_questionnaire_progress(
  p_token TEXT,
  p_responses JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_count INTEGER;
BEGIN
  IF p_token IS NULL OR btrim(p_token) = '' THEN
    RETURN FALSE;
  END IF;

  UPDATE public.questionnaire_responses qr
  SET
    responses = COALESCE(p_responses, '{}'::jsonb),
    updated_at = now()
  WHERE qr.token = p_token
    AND (qr.expires_at IS NULL OR qr.expires_at > now())
    AND qr.status <> 'completed';

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_public_questionnaire(
  p_token TEXT,
  p_responses JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_count INTEGER;
BEGIN
  IF p_token IS NULL OR btrim(p_token) = '' THEN
    RETURN FALSE;
  END IF;

  UPDATE public.questionnaire_responses qr
  SET
    responses = COALESCE(p_responses, '{}'::jsonb),
    status = 'completed',
    submitted_at = now(),
    updated_at = now()
  WHERE qr.token = p_token
    AND (qr.expires_at IS NULL OR qr.expires_at > now())
    AND qr.status <> 'completed';

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_questionnaire(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_public_questionnaire_progress(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_public_questionnaire(TEXT, JSONB) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_public_questionnaire(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_public_questionnaire_progress(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_public_questionnaire(TEXT, JSONB) TO anon, authenticated;
