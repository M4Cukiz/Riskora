-- ============================================================================
-- Migration: enhance_admin_rls.sql
-- Description: Grants users with the 'admin' role full CRUD access to 
-- core application tables (clients, suppliers, assessments, intelligence). 
-- This is necessary so Admins can manage the system on behalf of consultants.
-- ============================================================================

-- ── 1. CLIENTS ─────────────────────────────────────────────────────────────
-- Note: 'Admins can view all clients' (SELECT) was already added previously.
CREATE POLICY "Admins can insert clients"
ON public.clients FOR INSERT
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all clients"
ON public.clients FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all clients"
ON public.clients FOR DELETE
USING (public.has_role(auth.uid(), 'admin'));

-- ── 2. SUPPLIERS ───────────────────────────────────────────────────────────
-- Note: 'Admins can view all suppliers' (SELECT) was already added previously.
CREATE POLICY "Admins can insert suppliers"
ON public.suppliers FOR INSERT
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all suppliers"
ON public.suppliers FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all suppliers"
ON public.suppliers FOR DELETE
USING (public.has_role(auth.uid(), 'admin'));

-- ── 3. SUPPLIER ASSESSMENTS ────────────────────────────────────────────────
-- Note: 'Admins can view all assessments' (SELECT) was already added previously.
CREATE POLICY "Admins can insert assessments"
ON public.supplier_assessments FOR INSERT
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all assessments"
ON public.supplier_assessments FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all assessments"
ON public.supplier_assessments FOR DELETE
USING (public.has_role(auth.uid(), 'admin'));

-- ── 4. QUESTIONNAIRE RESPONSES ─────────────────────────────────────────────
CREATE POLICY "Admins can view all questionnaire responses"
ON public.questionnaire_responses FOR SELECT
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert questionnaire responses"
ON public.questionnaire_responses FOR INSERT
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all questionnaire responses"
ON public.questionnaire_responses FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all questionnaire responses"
ON public.questionnaire_responses FOR DELETE
USING (public.has_role(auth.uid(), 'admin'));

-- ── 5. SUPPLIER INTELLIGENCE ───────────────────────────────────────────────
CREATE POLICY "Admins can view all intelligence"
ON public.supplier_intelligence FOR SELECT
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert intelligence"
ON public.supplier_intelligence FOR INSERT
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all intelligence"
ON public.supplier_intelligence FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all intelligence"
ON public.supplier_intelligence FOR DELETE
USING (public.has_role(auth.uid(), 'admin'));
