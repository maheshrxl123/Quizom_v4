-- Quizom Phase 1 - Migration 000007: Revoke anon/public EXECUTE on SECURITY DEFINER functions and separate anon RLS policies
-- Rollback note: Re-grant EXECUTE on functions if needed.

-- Split anon vs authenticated SELECT policies on public-readable tables so anon never invokes admin helper functions
DROP POLICY IF EXISTS settings_select ON public.settings;
CREATE POLICY settings_select_anon ON public.settings FOR SELECT TO anon USING (is_public = true);
CREATE POLICY settings_select_auth ON public.settings FOR SELECT TO authenticated
  USING (is_public = true OR public.is_super_admin() OR public.has_admin_scope('content') OR public.has_admin_scope('support'));

DROP POLICY IF EXISTS categories_select ON public.categories;
CREATE POLICY categories_select_anon ON public.categories FOR SELECT TO anon USING (is_active = true);
CREATE POLICY categories_select_auth ON public.categories FOR SELECT TO authenticated USING (is_active = true OR public.has_admin_scope('content'));

DROP POLICY IF EXISTS subcategories_select ON public.subcategories;
CREATE POLICY subcategories_select_anon ON public.subcategories FOR SELECT TO anon USING (is_active = true);
CREATE POLICY subcategories_select_auth ON public.subcategories FOR SELECT TO authenticated USING (is_active = true OR public.has_admin_scope('content'));

DROP POLICY IF EXISTS exams_select ON public.exams;
CREATE POLICY exams_select_anon ON public.exams FOR SELECT TO anon USING (is_active = true);
CREATE POLICY exams_select_auth ON public.exams FOR SELECT TO authenticated USING (is_active = true OR public.has_admin_scope('content'));

DROP POLICY IF EXISTS subjects_select ON public.subjects;
CREATE POLICY subjects_select_anon ON public.subjects FOR SELECT TO anon USING (is_active = true);
CREATE POLICY subjects_select_auth ON public.subjects FOR SELECT TO authenticated USING (is_active = true OR public.has_admin_scope('content'));

DROP POLICY IF EXISTS chapters_select ON public.chapters;
CREATE POLICY chapters_select_anon ON public.chapters FOR SELECT TO anon USING (is_active = true);
CREATE POLICY chapters_select_auth ON public.chapters FOR SELECT TO authenticated USING (is_active = true OR public.has_admin_scope('content'));

DROP POLICY IF EXISTS topics_select ON public.topics;
CREATE POLICY topics_select_anon ON public.topics FOR SELECT TO anon USING (is_active = true);
CREATE POLICY topics_select_auth ON public.topics FOR SELECT TO authenticated USING (is_active = true OR public.has_admin_scope('content'));

DROP POLICY IF EXISTS subtopics_select ON public.subtopics;
CREATE POLICY subtopics_select_anon ON public.subtopics FOR SELECT TO anon USING (is_active = true);
CREATE POLICY subtopics_select_auth ON public.subtopics FOR SELECT TO authenticated USING (is_active = true OR public.has_admin_scope('content'));

-- Revoke EXECUTE from PUBLIC and anon on ALL public functions
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (
    SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
  ) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC, anon;', r.proname, r.args);
  END LOOP;
END $$;

-- Also revoke authenticated execute on trigger-only / internal functions
REVOKE ALL ON FUNCTION public.handle_new_user() FROM authenticated;
REVOKE ALL ON FUNCTION public.guard_profile_protected_columns() FROM authenticated;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM authenticated;
REVOKE ALL ON FUNCTION public.deny_mutation() FROM authenticated;
REVOKE ALL ON FUNCTION public.write_audit(text, text, text, jsonb, text) FROM authenticated;
REVOKE ALL ON FUNCTION public.require_module(text) FROM authenticated;

-- Explicitly grant EXECUTE to authenticated on client-callable RPCs and RLS helper predicates
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_admin_scope(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_module_state(text, boolean, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.change_user_handle(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_onboarding(text, text, uuid, uuid, date, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_account_deletion() TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_account_deletion() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_manage_student(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_manage_delegated_admin(uuid, text, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_invitation(text, text, text[], text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_invitation(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_install_exam_pack(text, jsonb, jsonb, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_exam_config(uuid, integer, numeric, numeric, numeric, boolean, boolean, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_upsert_question(uuid, uuid, uuid, uuid, uuid, uuid, text, text, boolean, integer, text, text, text, text[], text[], text[], text[], integer[], numeric, numeric, text, text, text, text, numeric, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_transition_question_status(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_publish_test(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_practice_session(text, text, uuid, uuid, uuid, uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_practice_answer(uuid, uuid, integer[], numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_practice_session(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_attempt(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_answer(uuid, uuid, integer[], numeric, boolean, boolean, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_attempt(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_attempt_result(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_attempt_solutions(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_mistake_state(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_bookmark(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_analytics() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_export_content() TO authenticated;
