-- ============================================================
-- Notification on remediation action assignment
-- Fires an in-app notification to the creator (consultant)
-- whenever a remediation action is created with assigned_to set,
-- or whenever assigned_to changes on an update.
-- ============================================================

CREATE OR REPLACE FUNCTION public.notify_remediation_assigned()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_supplier_name TEXT;
BEGIN
  -- On INSERT: notify only when assigned_to is provided
  IF TG_OP = 'INSERT' THEN
    IF NEW.assigned_to IS NULL OR NEW.assigned_to = '' THEN
      RETURN NEW;
    END IF;
  END IF;

  -- On UPDATE: notify only when assigned_to actually changed
  IF TG_OP = 'UPDATE' THEN
    IF NEW.assigned_to IS NOT DISTINCT FROM OLD.assigned_to THEN
      RETURN NEW;
    END IF;
    IF NEW.assigned_to IS NULL OR NEW.assigned_to = '' THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT name INTO v_supplier_name
  FROM   public.suppliers
  WHERE  id = NEW.supplier_id;

  INSERT INTO public.notifications (user_id, title, message, is_read)
  VALUES (
    NEW.created_by,
    'Action assignée : ' || NEW.title,
    'L''action "' || NEW.title || '" pour ' || COALESCE(v_supplier_name, 'fournisseur inconnu')
      || ' a été assignée à ' || NEW.assigned_to || '.'
      || CASE WHEN NEW.due_date IS NOT NULL
              THEN ' Échéance : ' || to_char(NEW.due_date, 'DD Mon YYYY') || '.'
              ELSE '' END,
    false
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_remediation_assigned ON public.remediation_actions;
CREATE TRIGGER trg_notify_remediation_assigned
  AFTER INSERT OR UPDATE OF assigned_to ON public.remediation_actions
  FOR EACH ROW EXECUTE FUNCTION public.notify_remediation_assigned();
