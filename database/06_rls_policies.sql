-- ============================================================================
-- Riskora — Complete Database Schema
-- Part 6: Row Level Security (RLS) Policies
-- ============================================================================

-- ═══════════════════════════════════════════════════════════════════════════
-- ENABLE RLS ON ALL TABLES
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE public.profiles                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_intelligence      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_assessments       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tprm_evaluations           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questionnaire_responses    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rejected_suppliers         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluations                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sanctions_watchlist         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.screening_results          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adverse_media              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_intelligence_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_announcements        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_requests            ENABLE ROW LEVEL SECURITY;

-- ═══════════════════════════════════════════════════════════════════════════
-- PROFILES
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all profiles"
  ON public.profiles FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all profiles"
  ON public.profiles FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete profiles"
  ON public.profiles FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can deactivate users"
  ON public.profiles FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'));

-- ═══════════════════════════════════════════════════════════════════════════
-- USER_ROLES
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Users can view their own roles"
  ON public.user_roles FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage all roles"
  ON public.user_roles FOR ALL USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can view all roles"
  ON public.user_roles FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert roles"
  ON public.user_roles FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update roles"
  ON public.user_roles FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete roles"
  ON public.user_roles FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- ═══════════════════════════════════════════════════════════════════════════
-- USER_SETTINGS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Users can view their own settings"
  ON public.user_settings FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own settings"
  ON public.user_settings FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own settings"
  ON public.user_settings FOR UPDATE USING (auth.uid() = user_id);

-- ═══════════════════════════════════════════════════════════════════════════
-- NOTIFICATIONS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Users can view their own notifications"
  ON public.notifications FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
  ON public.notifications FOR UPDATE USING (auth.uid() = user_id);

-- ═══════════════════════════════════════════════════════════════════════════
-- CLIENTS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Consultants can view their own clients"
  ON public.clients FOR SELECT USING (auth.uid() = consultant_id);

CREATE POLICY "Consultants can create their own clients"
  ON public.clients FOR INSERT WITH CHECK (auth.uid() = consultant_id);

CREATE POLICY "Consultants can update their own clients"
  ON public.clients FOR UPDATE USING (auth.uid() = consultant_id);

CREATE POLICY "Consultants can delete their own clients"
  ON public.clients FOR DELETE USING (auth.uid() = consultant_id);

CREATE POLICY "Clients can view their own record"
  ON public.clients FOR SELECT USING (auth.uid() = auth_user_id);

CREATE POLICY "Clients can update their own record"
  ON public.clients FOR UPDATE USING (auth.uid() = auth_user_id);

CREATE POLICY "Admins can view all clients"
  ON public.clients FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert clients"
  ON public.clients FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all clients"
  ON public.clients FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all clients"
  ON public.clients FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- ═══════════════════════════════════════════════════════════════════════════
-- SUPPLIERS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Consultants can view suppliers of their clients"
  ON public.suppliers FOR SELECT USING (public.user_owns_client(client_id));

CREATE POLICY "Consultants can create suppliers for their clients"
  ON public.suppliers FOR INSERT WITH CHECK (public.can_manage_client_records(client_id));

CREATE POLICY "Consultants can update suppliers of their clients"
  ON public.suppliers FOR UPDATE
  USING (public.can_manage_supplier_records(id))
  WITH CHECK (public.can_manage_client_records(client_id));

CREATE POLICY "Consultants can delete suppliers of their clients"
  ON public.suppliers FOR DELETE USING (public.can_delete_supplier_record(id));

CREATE POLICY "Admins can view all suppliers"
  ON public.suppliers FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert suppliers"
  ON public.suppliers FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all suppliers"
  ON public.suppliers FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all suppliers"
  ON public.suppliers FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- ═══════════════════════════════════════════════════════════════════════════
-- SUPPLIER_INTELLIGENCE
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Consultants can view intelligence of their suppliers"
  ON public.supplier_intelligence FOR SELECT USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can create intelligence for their suppliers"
  ON public.supplier_intelligence FOR INSERT WITH CHECK (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can update intelligence of their suppliers"
  ON public.supplier_intelligence FOR UPDATE USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can delete intelligence of their suppliers"
  ON public.supplier_intelligence FOR DELETE USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Admins can view all intelligence"
  ON public.supplier_intelligence FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert intelligence"
  ON public.supplier_intelligence FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all intelligence"
  ON public.supplier_intelligence FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all intelligence"
  ON public.supplier_intelligence FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- ═══════════════════════════════════════════════════════════════════════════
-- SUPPLIER_ASSESSMENTS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Consultants can view assessments of their suppliers"
  ON public.supplier_assessments FOR SELECT USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can create assessments for their suppliers"
  ON public.supplier_assessments FOR INSERT WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Consultants can update assessments of their suppliers"
  ON public.supplier_assessments FOR UPDATE
  USING (public.can_manage_assessment_records(supplier_id))
  WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Consultants can delete assessments of their suppliers"
  ON public.supplier_assessments FOR DELETE USING (public.can_delete_assessment_record(id));

CREATE POLICY "Admins can view all assessments"
  ON public.supplier_assessments FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert assessments"
  ON public.supplier_assessments FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all assessments"
  ON public.supplier_assessments FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all assessments"
  ON public.supplier_assessments FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- ═══════════════════════════════════════════════════════════════════════════
-- TPRM_EVALUATIONS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Consultants manage own evaluations"
  ON public.tprm_evaluations FOR ALL
  USING (evaluator_id = auth.uid())
  WITH CHECK (evaluator_id = auth.uid());

-- ═══════════════════════════════════════════════════════════════════════════
-- QUESTIONNAIRE_RESPONSES
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Consultants can view questionnaire responses of their suppliers"
  ON public.questionnaire_responses FOR SELECT USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can create questionnaire responses for their suppliers"
  ON public.questionnaire_responses FOR INSERT WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Consultants can update questionnaire responses of their suppliers"
  ON public.questionnaire_responses FOR UPDATE
  USING (public.can_manage_assessment_records(supplier_id))
  WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Admins can view all questionnaire responses"
  ON public.questionnaire_responses FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert questionnaire responses"
  ON public.questionnaire_responses FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all questionnaire responses"
  ON public.questionnaire_responses FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all questionnaire responses"
  ON public.questionnaire_responses FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- ═══════════════════════════════════════════════════════════════════════════
-- REJECTED_SUPPLIERS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Consultants can view rejected suppliers of their clients"
  ON public.rejected_suppliers FOR SELECT USING (public.user_owns_client(client_id));

CREATE POLICY "Consultants can create rejected suppliers for their clients"
  ON public.rejected_suppliers FOR INSERT WITH CHECK (public.user_owns_client(client_id));

-- ═══════════════════════════════════════════════════════════════════════════
-- EVALUATIONS (legacy)
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Users can view their own evaluations"
  ON public.evaluations FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own evaluations"
  ON public.evaluations FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own evaluations"
  ON public.evaluations FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own evaluations"
  ON public.evaluations FOR DELETE USING (auth.uid() = user_id);

-- ═══════════════════════════════════════════════════════════════════════════
-- SANCTIONS_WATCHLIST
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Authenticated users can view sanctions watchlist"
  ON public.sanctions_watchlist FOR SELECT TO authenticated USING (true);

-- ═══════════════════════════════════════════════════════════════════════════
-- SCREENING_RESULTS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Users can view screening results for their clients"
  ON public.screening_results FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      INNER JOIN public.clients c ON s.client_id = c.id
      WHERE (screening_results.entity_id = s.id AND screening_results.entity_type = 'supplier')
         OR (screening_results.entity_id = c.id AND screening_results.entity_type = 'client')
    )
  );

CREATE POLICY "Users can insert screening results"
  ON public.screening_results FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = screened_by);

CREATE POLICY "Users can update their screening results"
  ON public.screening_results FOR UPDATE TO authenticated
  USING (auth.uid() = screened_by OR auth.uid() = reviewed_by);

-- ═══════════════════════════════════════════════════════════════════════════
-- ADVERSE_MEDIA
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Users can view adverse media for their entities"
  ON public.adverse_media FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      INNER JOIN public.clients c ON s.client_id = c.id
      WHERE (adverse_media.entity_id = s.id AND adverse_media.entity_type = 'supplier')
         OR (adverse_media.entity_id = c.id AND adverse_media.entity_type = 'client')
    )
  );

-- ═══════════════════════════════════════════════════════════════════════════
-- SUPPLIER_INTELLIGENCE_CACHE
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "All users can read supplier cache"
  ON public.supplier_intelligence_cache FOR SELECT TO authenticated USING (true);

CREATE POLICY "All users can insert supplier cache"
  ON public.supplier_intelligence_cache FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "All users can update supplier cache"
  ON public.supplier_intelligence_cache FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- ═══════════════════════════════════════════════════════════════════════════
-- ACTIVITY_LOGS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Admins can read all activity logs"
  ON public.activity_logs FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'));

CREATE POLICY "Authenticated users can insert activity logs"
  ON public.activity_logs FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- ═══════════════════════════════════════════════════════════════════════════
-- ADMIN_ANNOUNCEMENTS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Admins can insert announcements"
  ON public.admin_announcements FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'));

CREATE POLICY "Authenticated users can read announcements"
  ON public.admin_announcements FOR SELECT
  USING (auth.uid() IS NOT NULL AND (expires_at IS NULL OR expires_at > now()));

CREATE POLICY "Admins can delete announcements"
  ON public.admin_announcements FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'));

-- ═══════════════════════════════════════════════════════════════════════════
-- CLIENT_REQUESTS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE POLICY "Public can submit client requests"
  ON public.client_requests FOR INSERT WITH CHECK (true);

CREATE POLICY "Admins can view all client requests"
  ON public.client_requests FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update client requests"
  ON public.client_requests FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));
