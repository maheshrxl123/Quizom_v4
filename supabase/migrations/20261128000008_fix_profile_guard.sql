-- Quizom Phase 1 - Migration 000008: Fix guard_profile_protected_columns to SECURITY INVOKER so authenticated role cannot bypass column guard
-- Rollback note: Restore previous guard_profile_protected_columns definition if needed.

CREATE OR REPLACE FUNCTION public.guard_profile_protected_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
BEGIN
  -- Allow only service_role API calls or trusted SECURITY DEFINER RPCs (where current_user is postgres/supabase_admin)
  IF v_jwt_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF NEW.role_key IS DISTINCT FROM OLD.role_key THEN
    RAISE EXCEPTION 'Direct role_key modification is prohibited' USING ERRCODE = '42501';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Direct status modification is prohibited' USING ERRCODE = '42501';
  END IF;
  IF NEW.handle IS DISTINCT FROM OLD.handle THEN
    RAISE EXCEPTION 'Use change_user_handle() or complete_onboarding() to set handle' USING ERRCODE = '42501';
  END IF;
  IF NEW.last_handle_changed_at IS DISTINCT FROM OLD.last_handle_changed_at THEN
    RAISE EXCEPTION 'Direct last_handle_changed_at modification is prohibited' USING ERRCODE = '42501';
  END IF;
  IF NEW.deletion_requested_at IS DISTINCT FROM OLD.deletion_requested_at THEN
    RAISE EXCEPTION 'Use request_account_deletion() to request deletion' USING ERRCODE = '42501';
  END IF;
  IF NEW.deletion_scheduled_at IS DISTINCT FROM OLD.deletion_scheduled_at THEN
    RAISE EXCEPTION 'Use request_account_deletion() to schedule deletion' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_profile_protected_columns() FROM PUBLIC, anon, authenticated;
