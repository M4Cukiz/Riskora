-- ============================================================================
-- Riskora — Complete Database Schema
-- Part 5: Triggers
-- ============================================================================

-- ─── Auto-update timestamps ────────────────────────────────────────────────
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_supplier_assessments_updated_at
  BEFORE UPDATE ON public.supplier_assessments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_questionnaire_responses_updated_at
  BEFORE UPDATE ON public.questionnaire_responses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_client_requests_updated_at
  BEFORE UPDATE ON public.client_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_sanctions_watchlist_updated_at
  BEFORE UPDATE ON public.sanctions_watchlist
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trigger_update_supplier_cache_timestamp
  BEFORE UPDATE ON public.supplier_intelligence_cache
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER tprm_evaluations_updated_at
  BEFORE UPDATE ON public.tprm_evaluations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ─── Auth event triggers ───────────────────────────────────────────────────
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER on_auth_user_created_role
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

-- ─── Admin notification trigger ────────────────────────────────────────────
CREATE TRIGGER on_client_request_inserted
  AFTER INSERT ON public.client_requests
  FOR EACH ROW EXECUTE PROCEDURE public.notify_admins_on_new_request();
