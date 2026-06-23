-- Scenario-based permissions for client accounts.
-- Rules:
-- 1) assisted: consult details/evaluations; can delete only non-finalized evaluations or suppliers without finalized evaluations.
-- 2) full_managed: can create/update like consultant, but cannot delete.

CREATE OR REPLACE FUNCTION public.can_manage_client_records(_client_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.clients c
    WHERE c.id = _client_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR (
          c.auth_user_id = auth.uid()
          AND COALESCE(c.service_scenario, 'assisted') IN ('full_managed', 'assisted')
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_manage_supplier_records(_supplier_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.suppliers s
    JOIN public.clients c ON c.id = s.client_id
    WHERE s.id = _supplier_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR (
          c.auth_user_id = auth.uid()
          AND COALESCE(c.service_scenario, 'assisted') IN ('full_managed', 'assisted')
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_manage_assessment_records(_supplier_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.suppliers s
    JOIN public.clients c ON c.id = s.client_id
    WHERE s.id = _supplier_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR (
          c.auth_user_id = auth.uid()
          AND COALESCE(c.service_scenario, 'assisted') = 'full_managed'
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_delete_supplier_record(_supplier_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.suppliers s
    JOIN public.clients c ON c.id = s.client_id
    WHERE s.id = _supplier_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR (
          c.auth_user_id = auth.uid()
          AND COALESCE(c.service_scenario, 'assisted') = 'assisted'
          AND NOT EXISTS (
            SELECT 1
            FROM public.supplier_assessments sa
            WHERE sa.supplier_id = s.id
              AND sa.status::text IN ('completed', 'approved', 'rejected', 'escalated')
          )
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_delete_assessment_record(_assessment_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.supplier_assessments sa
    JOIN public.suppliers s ON s.id = sa.supplier_id
    JOIN public.clients c ON c.id = s.client_id
    WHERE sa.id = _assessment_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR (
          c.auth_user_id = auth.uid()
          AND COALESCE(c.service_scenario, 'assisted') = 'assisted'
          AND sa.status::text NOT IN ('completed', 'approved', 'rejected', 'escalated')
        )
      )
  )
$$;

DROP POLICY IF EXISTS "Consultants can create suppliers for their clients" ON public.suppliers;
DROP POLICY IF EXISTS "Consultants can update suppliers of their clients" ON public.suppliers;
DROP POLICY IF EXISTS "Consultants can delete suppliers of their clients" ON public.suppliers;

CREATE POLICY "Consultants can create suppliers for their clients"
ON public.suppliers
FOR INSERT
WITH CHECK (public.can_manage_client_records(client_id));

CREATE POLICY "Consultants can update suppliers of their clients"
ON public.suppliers
FOR UPDATE
USING (public.can_manage_supplier_records(id))
WITH CHECK (public.can_manage_client_records(client_id));

CREATE POLICY "Consultants can delete suppliers of their clients"
ON public.suppliers
FOR DELETE
USING (public.can_delete_supplier_record(id));

DROP POLICY IF EXISTS "Consultants can create assessments for their suppliers" ON public.supplier_assessments;
DROP POLICY IF EXISTS "Consultants can update assessments of their suppliers" ON public.supplier_assessments;
DROP POLICY IF EXISTS "Consultants can delete assessments of their suppliers" ON public.supplier_assessments;

CREATE POLICY "Consultants can create assessments for their suppliers"
ON public.supplier_assessments
FOR INSERT
WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Consultants can update assessments of their suppliers"
ON public.supplier_assessments
FOR UPDATE
USING (public.can_manage_assessment_records(supplier_id))
WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Consultants can delete assessments of their suppliers"
ON public.supplier_assessments
FOR DELETE
USING (public.can_delete_assessment_record(id));

DROP POLICY IF EXISTS "Consultants can create questionnaire responses for their suppliers" ON public.questionnaire_responses;
DROP POLICY IF EXISTS "Consultants can update questionnaire responses of their suppliers" ON public.questionnaire_responses;

CREATE POLICY "Consultants can create questionnaire responses for their suppliers"
ON public.questionnaire_responses
FOR INSERT
WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Consultants can update questionnaire responses of their suppliers"
ON public.questionnaire_responses
FOR UPDATE
USING (public.can_manage_assessment_records(supplier_id))
WITH CHECK (public.can_manage_assessment_records(supplier_id));