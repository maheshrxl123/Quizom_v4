-- Quizom Phase 1 - Migration 000005: Server-authoritative RPC functions
-- Rollback note: Drop all RPC functions created in this migration.

-- ---------------------------------------------------------------------------
-- 1. Module switching (Super Admin only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.toggle_module_state(
  p_key text,
  p_enabled boolean,
  p_enable_deps boolean DEFAULT false
)
RETURNS public.modules_state
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_mod public.modules_state;
  v_dep text;
  v_dep_row public.modules_state;
  v_dependent text[];
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Only Super Admin can switch modules' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_mod FROM public.modules_state WHERE key = p_key FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Module "%" not found', p_key USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_mod.is_switchable AND p_enabled = false THEN
    RAISE EXCEPTION 'Module "%" is always on and cannot be disabled', p_key USING ERRCODE = '42501';
  END IF;

  IF p_enabled = true THEN
    FOREACH v_dep IN ARRAY v_mod.depends_on LOOP
      SELECT * INTO v_dep_row FROM public.modules_state WHERE key = v_dep;
      IF FOUND AND NOT v_dep_row.is_enabled THEN
        IF p_enable_deps THEN
          UPDATE public.modules_state
          SET is_enabled = true, updated_by = (SELECT auth.uid()), updated_at = pg_catalog.now()
          WHERE key = v_dep;
        ELSE
          RAISE EXCEPTION 'Module "%" depends on disabled module "%"', p_key, v_dep USING ERRCODE = 'P0001';
        END IF;
      END IF;
    END LOOP;
  ELSE
    SELECT array_agg(key) INTO v_dependent
    FROM public.modules_state
    WHERE is_enabled = true AND p_key = ANY(depends_on);

    IF v_dependent IS NOT NULL AND array_length(v_dependent, 1) > 0 THEN
      RAISE EXCEPTION 'Cannot disable "%"; active modules depend on it: %',
        p_key, array_to_string(v_dependent, ', ') USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE public.modules_state
  SET is_enabled = p_enabled, updated_by = (SELECT auth.uid()), updated_at = pg_catalog.now()
  WHERE key = p_key
  RETURNING * INTO v_mod;

  PERFORM public.write_audit(
    'module.toggled',
    'module',
    p_key,
    jsonb_build_object('enabled', p_enabled, 'enable_deps', p_enable_deps)
  );

  RETURN v_mod;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Handle rules, onboarding, and account deletion lifecycle
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.change_user_handle(p_new_handle text)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_clean text := lower(trim(COALESCE(p_new_handle, '')));
  v_prof public.profiles;
  v_cooldown_days integer := 90;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Active authenticated user required' USING ERRCODE = '42501';
  END IF;

  IF v_clean !~ '^[a-z0-9_]{3,24}$' THEN
    RAISE EXCEPTION 'Handle must be 3-24 characters using a-z, 0-9, or _' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.reserved_handles WHERE handle = v_clean) THEN
    RAISE EXCEPTION 'Handle "%" is reserved', v_clean USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF v_prof.handle = v_clean THEN
    RETURN v_prof;
  END IF;

  SELECT COALESCE((value ->> 'days')::integer, 90) INTO v_cooldown_days
  FROM public.settings WHERE key = 'auth.handle_cooldown_days';

  IF v_prof.last_handle_changed_at IS NOT NULL
     AND NOT public.is_super_admin()
     AND v_prof.last_handle_changed_at + (v_cooldown_days || ' days')::interval > pg_catalog.now() THEN
    RAISE EXCEPTION 'Handle can only be changed once every % days', v_cooldown_days USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE handle = v_clean AND id <> v_uid) THEN
    RAISE EXCEPTION 'Handle "%" is already taken', v_clean USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.handle_history (user_id, old_handle, new_handle, changed_by)
  VALUES (v_uid, v_prof.handle, v_clean, v_uid);

  UPDATE public.profiles
  SET handle = v_clean,
      last_handle_changed_at = CASE WHEN v_prof.handle IS NULL THEN last_handle_changed_at ELSE pg_catalog.now() END,
      updated_at = pg_catalog.now()
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  PERFORM public.write_audit('profile.handle_changed', 'profile', v_uid::text, jsonb_build_object('new_handle', v_clean));
  RETURN v_prof;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_onboarding(
  p_full_name text,
  p_handle text,
  p_target_category_id uuid,
  p_target_exam_id uuid,
  p_exam_date date DEFAULT NULL,
  p_daily_goal integer DEFAULT 20,
  p_language text DEFAULT 'en'
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_prof public.profiles;
  v_lang text := CASE WHEN p_language = 'hi' THEN 'hi' ELSE 'en' END;
  v_goal integer := GREATEST(1, LEAST(500, COALESCE(p_daily_goal, 20)));
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Active authenticated user required' USING ERRCODE = '42501';
  END IF;

  IF p_handle IS NOT NULL AND trim(p_handle) <> '' THEN
    PERFORM public.change_user_handle(p_handle);
  END IF;

  UPDATE public.profiles
  SET full_name = NULLIF(trim(COALESCE(p_full_name, full_name)), ''),
      target_category_id = p_target_category_id,
      target_exam_id = p_target_exam_id,
      exam_date = p_exam_date,
      daily_goal_questions = v_goal,
      language = v_lang,
      onboarding_completed = true,
      updated_at = pg_catalog.now()
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  PERFORM public.write_audit('profile.onboarding_completed', 'profile', v_uid::text, jsonb_build_object('target_exam_id', p_target_exam_id));
  RETURN v_prof;
END;
$$;

CREATE OR REPLACE FUNCTION public.request_account_deletion()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_grace_days integer := 14;
  v_prof public.profiles;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Authenticated user required' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE((value ->> 'days')::integer, 14) INTO v_grace_days
  FROM public.settings WHERE key = 'auth.deletion_grace_days';

  UPDATE public.profiles
  SET status = 'DELETION_REQUESTED',
      deletion_requested_at = pg_catalog.now(),
      deletion_scheduled_at = pg_catalog.now() + (v_grace_days || ' days')::interval,
      updated_at = pg_catalog.now()
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  PERFORM public.write_audit('account.deletion_requested', 'profile', v_uid::text, jsonb_build_object('grace_days', v_grace_days));
  RETURN v_prof;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_account_deletion()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_prof public.profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated user required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.profiles
  SET status = 'ACTIVE',
      deletion_requested_at = NULL,
      deletion_scheduled_at = NULL,
      updated_at = pg_catalog.now()
  WHERE id = v_uid AND status = 'DELETION_REQUESTED'
  RETURNING * INTO v_prof;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active deletion request found' USING ERRCODE = 'P0002';
  END IF;

  PERFORM public.write_audit('account.deletion_cancelled', 'profile', v_uid::text, '{}'::jsonb);
  RETURN v_prof;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Admin user/role/invitation management
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_manage_student(
  p_user_id uuid,
  p_status text,
  p_reason text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_target public.profiles;
BEGIN
  IF NOT public.has_admin_scope('support') THEN
    RAISE EXCEPTION 'Support scope required' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('ACTIVE', 'SUSPENDED') THEN
    RAISE EXCEPTION 'Invalid status: %', p_status USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.role_key = 'super_admin' THEN
    RAISE EXCEPTION 'Cannot suspend or modify Super Admin via student management' USING ERRCODE = '42501';
  END IF;

  UPDATE public.profiles
  SET status = p_status, updated_at = pg_catalog.now()
  WHERE id = p_user_id
  RETURNING * INTO v_target;

  PERFORM public.write_audit('admin.student_status_changed', 'profile', p_user_id::text, jsonb_build_object('status', p_status, 'reason', p_reason));
  RETURN v_target;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_manage_delegated_admin(
  p_user_id uuid,
  p_role_key text,
  p_scopes text[] DEFAULT '{}'
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_target public.profiles;
  v_super_count integer;
  v_scope text;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Only Super Admin can manage roles and scopes' USING ERRCODE = '42501';
  END IF;

  IF p_role_key NOT IN ('student', 'delegated_admin', 'super_admin', 'tutor') THEN
    RAISE EXCEPTION 'Invalid role_key: %', p_role_key USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.role_key = 'super_admin' AND p_role_key <> 'super_admin' THEN
    SELECT count(*) INTO v_super_count FROM public.profiles WHERE role_key = 'super_admin' AND status = 'ACTIVE';
    IF v_super_count <= 1 THEN
      RAISE EXCEPTION 'Cannot demote the last active Super Admin' USING ERRCODE = '42501';
    END IF;
  END IF;

  UPDATE public.profiles
  SET role_key = p_role_key, updated_at = pg_catalog.now()
  WHERE id = p_user_id
  RETURNING * INTO v_target;

  DELETE FROM public.admin_scopes WHERE user_id = p_user_id;
  IF p_role_key = 'delegated_admin' AND p_scopes IS NOT NULL THEN
    FOREACH v_scope IN ARRAY p_scopes LOOP
      INSERT INTO public.admin_scopes (user_id, scope, granted_by)
      VALUES (p_user_id, v_scope, (SELECT auth.uid()))
      ON CONFLICT (user_id, scope) DO NOTHING;
    END LOOP;
  END IF;

  PERFORM public.write_audit('admin.role_updated', 'profile', p_user_id::text, jsonb_build_object('role_key', p_role_key, 'scopes', p_scopes));
  RETURN v_target;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_invitation(
  p_email text,
  p_role_key text,
  p_scopes text[],
  p_token_hash text,
  p_expires_hours integer DEFAULT 48
)
RETURNS public.invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inv public.invitations;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Only Super Admin can create invitations' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.invitations (email, role_key, scopes, token_hash, invited_by, expires_at)
  VALUES (
    lower(trim(p_email)),
    p_role_key,
    COALESCE(p_scopes, '{}'),
    p_token_hash,
    (SELECT auth.uid()),
    pg_catalog.now() + (GREATEST(1, LEAST(720, COALESCE(p_expires_hours, 48))) || ' hours')::interval
  )
  RETURNING * INTO v_inv;

  PERFORM public.write_audit('admin.invitation_created', 'invitation', v_inv.id::text, jsonb_build_object('email', v_inv.email, 'role_key', p_role_key, 'scopes', p_scopes));
  RETURN v_inv;
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_invitation(p_token_hash text)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_inv public.invitations;
  v_email text;
  v_scope text;
  v_prof public.profiles;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Authenticated active user required' USING ERRCODE = '42501';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;

  SELECT * INTO v_inv FROM public.invitations WHERE token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid invitation token' USING ERRCODE = 'P0002';
  END IF;

  IF v_inv.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Invitation is no longer active (%)' , v_inv.status USING ERRCODE = '42501';
  END IF;

  IF v_inv.expires_at < pg_catalog.now() THEN
    UPDATE public.invitations SET status = 'EXPIRED' WHERE id = v_inv.id;
    RAISE EXCEPTION 'Invitation has expired' USING ERRCODE = '42501';
  END IF;

  IF lower(trim(COALESCE(v_email, ''))) <> lower(trim(v_inv.email)) THEN
    RAISE EXCEPTION 'Invitation email does not match signed-in account' USING ERRCODE = '42501';
  END IF;

  UPDATE public.invitations
  SET status = 'ACCEPTED', accepted_by = v_uid, accepted_at = pg_catalog.now()
  WHERE id = v_inv.id;

  UPDATE public.profiles SET role_key = v_inv.role_key, updated_at = pg_catalog.now()
  WHERE id = v_uid
  RETURNING * INTO v_prof;

  DELETE FROM public.admin_scopes WHERE user_id = v_uid;
  IF v_inv.role_key = 'delegated_admin' THEN
    FOREACH v_scope IN ARRAY v_inv.scopes LOOP
      INSERT INTO public.admin_scopes (user_id, scope, granted_by)
      VALUES (v_uid, v_scope, v_inv.invited_by)
      ON CONFLICT (user_id, scope) DO NOTHING;
    END LOOP;
  END IF;

  PERFORM public.write_audit('admin.invitation_accepted', 'invitation', v_inv.id::text, jsonb_build_object('user_id', v_uid, 'role_key', v_inv.role_key));
  RETURN v_prof;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Exam Packs installation & exam rules config (structure & rules only, never content)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_install_exam_pack(
  p_pack_key text,
  p_category jsonb,
  p_subcategory jsonb,
  p_exams jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_cat_id uuid;
  v_subcat_id uuid;
  v_exam jsonb;
  v_exam_id uuid;
  v_cfg_id uuid;
  v_subj jsonb;
  v_subj_id uuid;
  v_sec jsonb;
  v_installed_exams integer := 0;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Only Super Admin can install Exam Packs' USING ERRCODE = '42501';
  END IF;

  PERFORM public.require_module('taxonomy');

  INSERT INTO public.categories (key, name_en, name_hi, description_en, description_hi, sort_order, created_by)
  VALUES (
    p_category ->> 'key',
    p_category ->> 'name_en',
    p_category ->> 'name_hi',
    p_category ->> 'description_en',
    p_category ->> 'description_hi',
    COALESCE((p_category ->> 'sort_order')::integer, 0),
    v_uid
  )
  ON CONFLICT (key) DO UPDATE SET
    name_en = EXCLUDED.name_en,
    name_hi = EXCLUDED.name_hi,
    is_active = true
  RETURNING id INTO v_cat_id;

  INSERT INTO public.subcategories (category_id, key, name_en, name_hi, sort_order, created_by)
  VALUES (
    v_cat_id,
    p_subcategory ->> 'key',
    p_subcategory ->> 'name_en',
    p_subcategory ->> 'name_hi',
    COALESCE((p_subcategory ->> 'sort_order')::integer, 0),
    v_uid
  )
  ON CONFLICT (key) DO UPDATE SET
    category_id = EXCLUDED.category_id,
    name_en = EXCLUDED.name_en,
    name_hi = EXCLUDED.name_hi,
    is_active = true
  RETURNING id INTO v_subcat_id;

  FOR v_exam IN SELECT * FROM jsonb_array_elements(p_exams) LOOP
    INSERT INTO public.exams (subcategory_id, pack_key, key, name_en, name_hi, description_en, description_hi, is_active, created_by)
    VALUES (
      v_subcat_id,
      p_pack_key,
      v_exam ->> 'key',
      v_exam ->> 'name_en',
      v_exam ->> 'name_hi',
      v_exam ->> 'description_en',
      v_exam ->> 'description_hi',
      true,
      v_uid
    )
    ON CONFLICT (key) DO UPDATE SET
      subcategory_id = EXCLUDED.subcategory_id,
      pack_key = EXCLUDED.pack_key,
      name_en = EXCLUDED.name_en,
      name_hi = EXCLUDED.name_hi,
      is_active = true
    RETURNING id INTO v_exam_id;

    INSERT INTO public.exam_configs (
      exam_id, pack_key, duration_minutes, default_marks, default_negative_marks,
      passing_percent, supported_question_types, sectional_timing_enabled, allow_section_switch, navigation_mode, rules, updated_by
    )
    VALUES (
      v_exam_id,
      p_pack_key,
      COALESCE((v_exam -> 'config' ->> 'duration_minutes')::integer, 60),
      COALESCE((v_exam -> 'config' ->> 'default_marks')::numeric, 1.00),
      COALESCE((v_exam -> 'config' ->> 'default_negative_marks')::numeric, 0.25),
      COALESCE((v_exam -> 'config' ->> 'passing_percent')::numeric, 35.00),
      COALESCE(ARRAY(SELECT jsonb_array_elements_text(v_exam -> 'config' -> 'supported_question_types')), '{single_mcq,multi_mcq,numeric,statement_mcq}'),
      COALESCE((v_exam -> 'config' ->> 'sectional_timing_enabled')::boolean, false),
      COALESCE((v_exam -> 'config' ->> 'allow_section_switch')::boolean, true),
      COALESCE(v_exam -> 'config' ->> 'navigation_mode', 'free'),
      COALESCE(v_exam -> 'config' -> 'rules', '{}'::jsonb),
      v_uid
    )
    ON CONFLICT (exam_id) DO UPDATE SET
      pack_key = EXCLUDED.pack_key,
      duration_minutes = EXCLUDED.duration_minutes,
      default_marks = EXCLUDED.default_marks,
      default_negative_marks = EXCLUDED.default_negative_marks,
      passing_percent = EXCLUDED.passing_percent,
      supported_question_types = EXCLUDED.supported_question_types,
      sectional_timing_enabled = EXCLUDED.sectional_timing_enabled,
      allow_section_switch = EXCLUDED.allow_section_switch,
      navigation_mode = EXCLUDED.navigation_mode,
      rules = EXCLUDED.rules,
      updated_by = v_uid
    RETURNING id INTO v_cfg_id;

    IF v_exam ? 'subjects' THEN
      FOR v_subj IN SELECT * FROM jsonb_array_elements(v_exam -> 'subjects') LOOP
        INSERT INTO public.subjects (exam_id, key, name_en, name_hi, sort_order, created_by)
        VALUES (
          v_exam_id,
          v_subj ->> 'key',
          v_subj ->> 'name_en',
          v_subj ->> 'name_hi',
          COALESCE((v_subj ->> 'sort_order')::integer, 0),
          v_uid
        )
        ON CONFLICT (exam_id, key) DO UPDATE SET
          name_en = EXCLUDED.name_en,
          name_hi = EXCLUDED.name_hi,
          sort_order = EXCLUDED.sort_order
        RETURNING id INTO v_subj_id;
      END LOOP;
    END IF;

    IF v_exam ? 'sections' THEN
      FOR v_sec IN SELECT * FROM jsonb_array_elements(v_exam -> 'sections') LOOP
        SELECT id INTO v_subj_id
        FROM public.subjects
        WHERE exam_id = v_exam_id AND key = (v_sec ->> 'subject_key');

        INSERT INTO public.exam_sections (
          exam_config_id, subject_id, key, name_en, name_hi, sort_order,
          question_count, duration_minutes, marks_per_question, negative_marks, cutoff_percent
        )
        VALUES (
          v_cfg_id,
          v_subj_id,
          v_sec ->> 'key',
          v_sec ->> 'name_en',
          v_sec ->> 'name_hi',
          COALESCE((v_sec ->> 'sort_order')::integer, 0),
          COALESCE((v_sec ->> 'question_count')::integer, 25),
          (v_sec ->> 'duration_minutes')::integer,
          COALESCE((v_sec ->> 'marks_per_question')::numeric, 1.00),
          COALESCE((v_sec ->> 'negative_marks')::numeric, 0.25),
          (v_sec ->> 'cutoff_percent')::numeric
        )
        ON CONFLICT (exam_config_id, key) DO UPDATE SET
          subject_id = EXCLUDED.subject_id,
          name_en = EXCLUDED.name_en,
          name_hi = EXCLUDED.name_hi,
          sort_order = EXCLUDED.sort_order,
          question_count = EXCLUDED.question_count,
          duration_minutes = EXCLUDED.duration_minutes,
          marks_per_question = EXCLUDED.marks_per_question,
          negative_marks = EXCLUDED.negative_marks,
          cutoff_percent = EXCLUDED.cutoff_percent;
      END LOOP;
    END IF;

    v_installed_exams := v_installed_exams + 1;
  END LOOP;

  PERFORM public.write_audit('exam_pack.installed', 'exam_pack', p_pack_key, jsonb_build_object('exams_count', v_installed_exams));
  RETURN jsonb_build_object('pack_key', p_pack_key, 'category_id', v_cat_id, 'subcategory_id', v_subcat_id, 'exams_installed', v_installed_exams);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_exam_config(
  p_exam_id uuid,
  p_duration_minutes integer,
  p_default_marks numeric,
  p_default_negative_marks numeric,
  p_passing_percent numeric,
  p_sectional_timing_enabled boolean,
  p_allow_section_switch boolean,
  p_navigation_mode text,
  p_sections jsonb DEFAULT NULL
)
RETURNS public.exam_configs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_cfg public.exam_configs;
  v_sec jsonb;
BEGIN
  IF NOT (public.is_super_admin() OR public.has_admin_scope('content')) THEN
    RAISE EXCEPTION 'Content or Super Admin permission required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.exam_configs
  SET duration_minutes = p_duration_minutes,
      default_marks = p_default_marks,
      default_negative_marks = p_default_negative_marks,
      passing_percent = p_passing_percent,
      sectional_timing_enabled = p_sectional_timing_enabled,
      allow_section_switch = p_allow_section_switch,
      navigation_mode = p_navigation_mode,
      updated_by = v_uid,
      updated_at = pg_catalog.now()
  WHERE exam_id = p_exam_id
  RETURNING * INTO v_cfg;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam config not found for exam %', p_exam_id USING ERRCODE = 'P0002';
  END IF;

  IF p_sections IS NOT NULL THEN
    FOR v_sec IN SELECT * FROM jsonb_array_elements(p_sections) LOOP
      UPDATE public.exam_sections
      SET question_count = COALESCE((v_sec ->> 'question_count')::integer, question_count),
          duration_minutes = CASE WHEN v_sec ? 'duration_minutes' THEN (v_sec ->> 'duration_minutes')::integer ELSE duration_minutes END,
          marks_per_question = COALESCE((v_sec ->> 'marks_per_question')::numeric, marks_per_question),
          negative_marks = COALESCE((v_sec ->> 'negative_marks')::numeric, negative_marks),
          cutoff_percent = CASE WHEN v_sec ? 'cutoff_percent' THEN (v_sec ->> 'cutoff_percent')::numeric ELSE cutoff_percent END,
          updated_at = pg_catalog.now()
      WHERE id = (v_sec ->> 'id')::uuid AND exam_config_id = v_cfg.id;
    END LOOP;
  END IF;

  PERFORM public.write_audit('exam_config.updated', 'exam', p_exam_id::text, jsonb_build_object('duration_minutes', p_duration_minutes));
  RETURN v_cfg;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Question bank upsert (with versioning) and status lifecycle
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_upsert_question(
  p_question_id uuid DEFAULT NULL,
  p_exam_id uuid DEFAULT NULL,
  p_subject_id uuid DEFAULT NULL,
  p_chapter_id uuid DEFAULT NULL,
  p_topic_id uuid DEFAULT NULL,
  p_subtopic_id uuid DEFAULT NULL,
  p_difficulty text DEFAULT 'medium',
  p_question_type text DEFAULT 'single_mcq',
  p_is_pyq boolean DEFAULT false,
  p_pyq_year integer DEFAULT NULL,
  p_pyq_source text DEFAULT NULL,
  p_stem_en text DEFAULT '',
  p_stem_hi text DEFAULT NULL,
  p_statements_en text[] DEFAULT NULL,
  p_statements_hi text[] DEFAULT NULL,
  p_options_en text[] DEFAULT '{}',
  p_options_hi text[] DEFAULT '{}',
  p_correct_indexes integer[] DEFAULT '{}',
  p_numeric_answer numeric DEFAULT NULL,
  p_numeric_tolerance numeric DEFAULT 0,
  p_explanation_en text DEFAULT NULL,
  p_explanation_hi text DEFAULT NULL,
  p_solution_en text DEFAULT NULL,
  p_solution_hi text DEFAULT NULL,
  p_marks numeric DEFAULT 1.00,
  p_negative_marks numeric DEFAULT 0.25,
  p_source_name text DEFAULT NULL,
  p_source_licence text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_qid uuid;
  v_qver_id uuid;
  v_existing public.questions;
  v_next_ver integer := 1;
  v_i integer;
  v_opt_count integer;
BEGIN
  IF NOT public.has_admin_scope('content') THEN
    RAISE EXCEPTION 'Content scope required' USING ERRCODE = '42501';
  END IF;

  PERFORM public.require_module('question_bank');

  IF trim(COALESCE(p_stem_en, '')) = '' THEN
    RAISE EXCEPTION 'Question stem (English) is required' USING ERRCODE = '22023';
  END IF;

  IF p_question_id IS NULL THEN
    INSERT INTO public.questions (
      exam_id, subject_id, chapter_id, topic_id, subtopic_id,
      difficulty, question_type, status, current_version,
      is_pyq, pyq_year, pyq_source, marks, negative_marks, created_by
    )
    VALUES (
      p_exam_id, p_subject_id, p_chapter_id, p_topic_id, p_subtopic_id,
      p_difficulty, p_question_type, 'DRAFT', 1,
      COALESCE(p_is_pyq, false), p_pyq_year, p_pyq_source, COALESCE(p_marks, 1.00), COALESCE(p_negative_marks, 0.25), v_uid
    )
    RETURNING id INTO v_qid;

    v_next_ver := 1;
  ELSE
    SELECT * INTO v_existing FROM public.questions WHERE id = p_question_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Question not found' USING ERRCODE = 'P0002';
    END IF;
    v_qid := v_existing.id;

    IF v_existing.status IN ('PUBLISHED', 'ARCHIVED') THEN
      v_next_ver := v_existing.current_version + 1;
    ELSE
      v_next_ver := v_existing.current_version;
    END IF;

    UPDATE public.questions
    SET exam_id = p_exam_id,
        subject_id = p_subject_id,
        chapter_id = p_chapter_id,
        topic_id = p_topic_id,
        subtopic_id = p_subtopic_id,
        difficulty = p_difficulty,
        question_type = p_question_type,
        status = 'DRAFT',
        current_version = v_next_ver,
        is_pyq = COALESCE(p_is_pyq, false),
        pyq_year = p_pyq_year,
        pyq_source = p_pyq_source,
        marks = COALESCE(p_marks, 1.00),
        negative_marks = COALESCE(p_negative_marks, 0.25),
        updated_at = pg_catalog.now()
    WHERE id = v_qid;
  END IF;

  INSERT INTO public.question_versions (
    question_id, version, stem_en, stem_hi, statements_en, statements_hi,
    difficulty, question_type, marks, negative_marks, created_by
  )
  VALUES (
    v_qid, v_next_ver, p_stem_en, p_stem_hi, p_statements_en, p_statements_hi,
    p_difficulty, p_question_type, COALESCE(p_marks, 1.00), COALESCE(p_negative_marks, 0.25), v_uid
  )
  ON CONFLICT (question_id, version) DO UPDATE SET
    stem_en = EXCLUDED.stem_en,
    stem_hi = EXCLUDED.stem_hi,
    statements_en = EXCLUDED.statements_en,
    statements_hi = EXCLUDED.statements_hi,
    difficulty = EXCLUDED.difficulty,
    question_type = EXCLUDED.question_type,
    marks = EXCLUDED.marks,
    negative_marks = EXCLUDED.negative_marks
  RETURNING id INTO v_qver_id;

  DELETE FROM public.question_options WHERE question_version_id = v_qver_id;
  v_opt_count := COALESCE(array_length(p_options_en, 1), 0);
  IF v_opt_count > 0 THEN
    FOR v_i IN 1..v_opt_count LOOP
      INSERT INTO public.question_options (question_version_id, option_index, label_en, label_hi)
      VALUES (
        v_qver_id,
        v_i - 1,
        p_options_en[v_i],
        CASE WHEN p_options_hi IS NOT NULL AND array_length(p_options_hi, 1) >= v_i THEN p_options_hi[v_i] ELSE NULL END
      );
    END LOOP;
  END IF;

  INSERT INTO public.question_answer_keys (question_version_id, correct_indexes, numeric_answer, numeric_tolerance)
  VALUES (v_qver_id, COALESCE(p_correct_indexes, '{}'), p_numeric_answer, COALESCE(p_numeric_tolerance, 0))
  ON CONFLICT (question_version_id) DO UPDATE SET
    correct_indexes = EXCLUDED.correct_indexes,
    numeric_answer = EXCLUDED.numeric_answer,
    numeric_tolerance = EXCLUDED.numeric_tolerance,
    updated_at = pg_catalog.now();

  INSERT INTO public.solutions (question_version_id, explanation_en, explanation_hi, solution_en, solution_hi)
  VALUES (v_qver_id, p_explanation_en, p_explanation_hi, p_solution_en, p_solution_hi)
  ON CONFLICT (question_version_id) DO UPDATE SET
    explanation_en = EXCLUDED.explanation_en,
    explanation_hi = EXCLUDED.explanation_hi,
    solution_en = EXCLUDED.solution_en,
    solution_hi = EXCLUDED.solution_hi,
    updated_at = pg_catalog.now();

  IF p_source_name IS NOT NULL AND trim(p_source_name) <> '' THEN
    INSERT INTO public.question_sources (question_id, source_name, licence, created_by)
    VALUES (v_qid, trim(p_source_name), p_source_licence, v_uid);
  END IF;

  PERFORM public.write_audit('question.upserted', 'question', v_qid::text, jsonb_build_object('version', v_next_ver));
  RETURN v_qid;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_transition_question_status(
  p_question_id uuid,
  p_next_status text,
  p_note text DEFAULT NULL
)
RETURNS public.questions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_q public.questions;
BEGIN
  IF p_next_status NOT IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED') THEN
    RAISE EXCEPTION 'Invalid status: %', p_next_status USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_q FROM public.questions WHERE id = p_question_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_next_status = 'REVIEW' THEN
    IF NOT public.has_admin_scope('content') THEN
      RAISE EXCEPTION 'Content scope required to submit for review' USING ERRCODE = '42501';
    END IF;
    IF v_q.status NOT IN ('DRAFT', 'REVIEW') THEN
      RAISE EXCEPTION 'Only DRAFT questions can be submitted to REVIEW' USING ERRCODE = '22023';
    END IF;
  ELSIF p_next_status IN ('PUBLISHED', 'ARCHIVED') THEN
    IF NOT (public.has_admin_scope('review') OR public.is_super_admin()) THEN
      RAISE EXCEPTION 'Review scope or Super Admin required to publish/archive' USING ERRCODE = '42501';
    END IF;
  ELSIF p_next_status = 'DRAFT' THEN
    IF NOT (public.has_admin_scope('review') OR public.has_admin_scope('content')) THEN
      RAISE EXCEPTION 'Content or Review scope required' USING ERRCODE = '42501';
    END IF;
  END IF;

  UPDATE public.questions
  SET status = p_next_status,
      review_note = COALESCE(p_note, review_note),
      reviewed_by = CASE WHEN p_next_status IN ('PUBLISHED', 'ARCHIVED') THEN v_uid ELSE reviewed_by END,
      published_at = CASE WHEN p_next_status = 'PUBLISHED' THEN COALESCE(published_at, pg_catalog.now()) ELSE published_at END,
      updated_at = pg_catalog.now()
  WHERE id = p_question_id
  RETURNING * INTO v_q;

  PERFORM public.write_audit('question.status_changed', 'question', p_question_id::text, jsonb_build_object('status', p_next_status, 'note', p_note));
  RETURN v_q;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_publish_test(
  p_test_id uuid,
  p_next_status text
)
RETURNS public.tests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_test public.tests;
  v_qcount integer;
  v_unpub integer;
  v_total_marks numeric(8,2);
BEGIN
  IF p_next_status NOT IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED') THEN
    RAISE EXCEPTION 'Invalid test status: %', p_next_status USING ERRCODE = '22023';
  END IF;

  IF p_next_status IN ('PUBLISHED', 'ARCHIVED') AND NOT (public.has_admin_scope('review') OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'Review scope or Super Admin required to publish/archive tests' USING ERRCODE = '42501';
  ELSIF NOT (public.has_admin_scope('content') OR public.has_admin_scope('review')) THEN
    RAISE EXCEPTION 'Content or Review scope required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_test FROM public.tests WHERE id = p_test_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT count(*), COALESCE(sum(tq.marks), 0)
  INTO v_qcount, v_total_marks
  FROM public.test_questions tq
  WHERE tq.test_id = p_test_id;

  IF p_next_status = 'PUBLISHED' THEN
    IF v_qcount = 0 THEN
      RAISE EXCEPTION 'Cannot publish an empty test' USING ERRCODE = '22023';
    END IF;
    SELECT count(*) INTO v_unpub
    FROM public.test_questions tq
    JOIN public.questions q ON q.id = tq.question_id
    WHERE tq.test_id = p_test_id AND q.status <> 'PUBLISHED';
    IF v_unpub > 0 THEN
      RAISE EXCEPTION 'All questions in a published test must be PUBLISHED (% unpublished)', v_unpub USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.tests
  SET status = p_next_status,
      total_marks = v_total_marks,
      reviewed_by = CASE WHEN p_next_status = 'PUBLISHED' THEN v_uid ELSE reviewed_by END,
      published_at = CASE WHEN p_next_status = 'PUBLISHED' THEN COALESCE(published_at, pg_catalog.now()) ELSE published_at END,
      updated_at = pg_catalog.now()
  WHERE id = p_test_id
  RETURNING * INTO v_test;

  PERFORM public.write_audit('test.status_changed', 'test', p_test_id::text, jsonb_build_object('status', p_next_status, 'total_marks', v_total_marks));
  RETURN v_test;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Practice RPCs (no early answer-key leakage)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_practice_session(
  p_mode text,
  p_feedback_mode text DEFAULT 'learning',
  p_exam_id uuid DEFAULT NULL,
  p_subject_id uuid DEFAULT NULL,
  p_chapter_id uuid DEFAULT NULL,
  p_topic_id uuid DEFAULT NULL,
  p_difficulty text DEFAULT NULL,
  p_limit integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_lim integer := GREATEST(1, LEAST(100, COALESCE(p_limit, 20)));
  v_qids uuid[];
  v_session public.practice_sessions;
  v_questions jsonb;
BEGIN
  PERFORM public.require_module('practice');
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Active user required' USING ERRCODE = '42501';
  END IF;

  IF p_mode IN ('mistake', 'retest') THEN
    SELECT array_agg(sub.id) INTO v_qids
    FROM (
      SELECT q.id
      FROM public.mistakes m
      JOIN public.questions q ON q.id = m.question_id
      WHERE m.user_id = v_uid
        AND m.status = 'ACTIVE'
        AND q.status = 'PUBLISHED'
        AND (p_exam_id IS NULL OR q.exam_id = p_exam_id)
        AND (p_subject_id IS NULL OR q.subject_id = p_subject_id)
        AND (p_topic_id IS NULL OR q.topic_id = p_topic_id)
      ORDER BY m.last_missed_at DESC
      LIMIT v_lim
    ) sub;
  ELSE
    SELECT array_agg(sub.id) INTO v_qids
    FROM (
      SELECT q.id
      FROM public.questions q
      WHERE q.status = 'PUBLISHED'
        AND (p_exam_id IS NULL OR q.exam_id = p_exam_id)
        AND (p_subject_id IS NULL OR q.subject_id = p_subject_id)
        AND (p_chapter_id IS NULL OR q.chapter_id = p_chapter_id)
        AND (p_topic_id IS NULL OR q.topic_id = p_topic_id)
        AND (p_difficulty IS NULL OR p_difficulty = '' OR q.difficulty = p_difficulty)
        AND (p_mode <> 'pyq' OR q.is_pyq = true)
      ORDER BY q.created_at DESC
      LIMIT v_lim
    ) sub;
  END IF;

  v_qids := COALESCE(v_qids, '{}');

  INSERT INTO public.practice_sessions (
    user_id, mode, feedback_mode, exam_id, subject_id, chapter_id, topic_id, difficulty,
    question_ids, total_questions
  )
  VALUES (
    v_uid, p_mode, CASE WHEN p_feedback_mode = 'test' THEN 'test' ELSE 'learning' END,
    p_exam_id, p_subject_id, p_chapter_id, p_topic_id, p_difficulty,
    v_qids, COALESCE(array_length(v_qids, 1), 0)
  )
  RETURNING * INTO v_session;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'question_id', q.id,
      'question_version_id', qv.id,
      'version', qv.version,
      'difficulty', qv.difficulty,
      'question_type', qv.question_type,
      'marks', qv.marks,
      'negative_marks', qv.negative_marks,
      'is_pyq', q.is_pyq,
      'pyq_year', q.pyq_year,
      'pyq_source', q.pyq_source,
      'stem_en', qv.stem_en,
      'stem_hi', qv.stem_hi,
      'statements_en', qv.statements_en,
      'statements_hi', qv.statements_hi,
      'options', (
        SELECT COALESCE(jsonb_agg(
          jsonb_build_object('option_index', qo.option_index, 'label_en', qo.label_en, 'label_hi', qo.label_hi)
          ORDER BY qo.option_index
        ), '[]'::jsonb)
        FROM public.question_options qo WHERE qo.question_version_id = qv.id
      )
    )
    ORDER BY array_position(v_qids, q.id)
  ), '[]'::jsonb) INTO v_questions
  FROM public.questions q
  JOIN public.question_versions qv ON qv.question_id = q.id AND qv.version = q.current_version
  WHERE q.id = ANY(v_qids);

  RETURN jsonb_build_object(
    'session', to_jsonb(v_session),
    'questions', v_questions
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_practice_answer(
  p_session_id uuid,
  p_question_id uuid,
  p_selected_indexes integer[] DEFAULT '{}',
  p_numeric_answer numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_sess public.practice_sessions;
  v_q public.questions;
  v_qv public.question_versions;
  v_key public.question_answer_keys;
  v_sol public.solutions;
  v_sel integer[];
  v_corr integer[];
  v_is_correct boolean := false;
  v_answers jsonb;
BEGIN
  PERFORM public.require_module('practice');
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Active user required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_sess FROM public.practice_sessions WHERE id = p_session_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Practice session not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_sess.status = 'COMPLETED' THEN
    RAISE EXCEPTION 'Practice session already completed' USING ERRCODE = '42501';
  END IF;

  IF NOT (p_question_id = ANY(v_sess.question_ids)) THEN
    RAISE EXCEPTION 'Question does not belong to this session' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_q FROM public.questions WHERE id = p_question_id;
  SELECT * INTO v_qv FROM public.question_versions WHERE question_id = v_q.id AND version = v_q.current_version;
  SELECT * INTO v_key FROM public.question_answer_keys WHERE question_version_id = v_qv.id;
  SELECT * INTO v_sol FROM public.solutions WHERE question_version_id = v_qv.id;

  IF v_qv.question_type = 'numeric' THEN
    v_is_correct := p_numeric_answer IS NOT NULL AND v_key.numeric_answer IS NOT NULL
      AND abs(p_numeric_answer - v_key.numeric_answer) <= COALESCE(v_key.numeric_tolerance, 0);
  ELSE
    SELECT COALESCE(array_agg(x ORDER BY x), '{}') INTO v_sel FROM (SELECT DISTINCT unnest(COALESCE(p_selected_indexes, '{}')) AS x) s;
    SELECT COALESCE(array_agg(x ORDER BY x), '{}') INTO v_corr FROM (SELECT DISTINCT unnest(COALESCE(v_key.correct_indexes, '{}')) AS x) c;
    v_is_correct := array_length(v_sel, 1) IS NOT NULL AND v_sel = v_corr;
  END IF;

  v_answers := v_sess.answers || jsonb_build_object(
    p_question_id::text,
    jsonb_build_object(
      'question_version_id', v_qv.id,
      'selected_indexes', COALESCE(p_selected_indexes, '{}'),
      'numeric_answer', p_numeric_answer,
      'is_correct', v_is_correct,
      'answered_at', pg_catalog.now()
    )
  );

  UPDATE public.practice_sessions
  SET answers = v_answers, updated_at = pg_catalog.now()
  WHERE id = v_sess.id;

  IF v_sess.feedback_mode = 'learning' THEN
    IF NOT v_is_correct THEN
      INSERT INTO public.mistakes (user_id, question_id, question_version_id, chosen_indexes, chosen_numeric, status, times_missed, last_missed_at)
      VALUES (v_uid, v_q.id, v_qv.id, COALESCE(p_selected_indexes, '{}'), p_numeric_answer, 'ACTIVE', 1, pg_catalog.now())
      ON CONFLICT (user_id, question_id) DO UPDATE SET
        question_version_id = EXCLUDED.question_version_id,
        chosen_indexes = EXCLUDED.chosen_indexes,
        chosen_numeric = EXCLUDED.chosen_numeric,
        status = 'ACTIVE',
        times_missed = public.mistakes.times_missed + 1,
        last_missed_at = pg_catalog.now();

      INSERT INTO public.revision_items (user_id, question_id, due_at, status)
      VALUES (v_uid, v_q.id, pg_catalog.now(), 'DUE')
      ON CONFLICT (user_id, question_id) DO UPDATE SET status = 'DUE', due_at = pg_catalog.now();
    END IF;

    IF v_q.topic_id IS NOT NULL THEN
      INSERT INTO public.topic_mastery (user_id, topic_id, attempts_count, correct_count, accuracy_percent, updated_at)
      VALUES (v_uid, v_q.topic_id, 1, CASE WHEN v_is_correct THEN 1 ELSE 0 END, CASE WHEN v_is_correct THEN 100 ELSE 0 END, pg_catalog.now())
      ON CONFLICT (user_id, topic_id) DO UPDATE SET
        attempts_count = public.topic_mastery.attempts_count + 1,
        correct_count = public.topic_mastery.correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END,
        accuracy_percent = round(((public.topic_mastery.correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END)::numeric / (public.topic_mastery.attempts_count + 1)) * 100, 2),
        updated_at = pg_catalog.now();
    END IF;

    RETURN jsonb_build_object(
      'feedback_mode', 'learning',
      'is_correct', v_is_correct,
      'correct_indexes', COALESCE(v_key.correct_indexes, '{}'),
      'numeric_answer', v_key.numeric_answer,
      'explanation_en', v_sol.explanation_en,
      'explanation_hi', v_sol.explanation_hi,
      'solution_en', v_sol.solution_en,
      'solution_hi', v_sol.solution_hi
    );
  END IF;

  RETURN jsonb_build_object('feedback_mode', 'test', 'saved', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_practice_session(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_sess public.practice_sessions;
  v_qid uuid;
  v_q public.questions;
  v_qv public.question_versions;
  v_key public.question_answer_keys;
  v_sol public.solutions;
  v_ans jsonb;
  v_is_correct boolean;
  v_correct_count integer := 0;
  v_score numeric(10,2) := 0;
  v_review jsonb := '[]'::jsonb;
  v_sel integer[];
  v_num numeric;
BEGIN
  PERFORM public.require_module('practice');
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Active user required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_sess FROM public.practice_sessions WHERE id = p_session_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Practice session not found' USING ERRCODE = 'P0002';
  END IF;

  FOREACH v_qid IN ARRAY v_sess.question_ids LOOP
    SELECT * INTO v_q FROM public.questions WHERE id = v_qid;
    SELECT * INTO v_qv FROM public.question_versions WHERE question_id = v_q.id AND version = v_q.current_version;
    SELECT * INTO v_key FROM public.question_answer_keys WHERE question_version_id = v_qv.id;
    SELECT * INTO v_sol FROM public.solutions WHERE question_version_id = v_qv.id;

    v_ans := v_sess.answers -> v_qid::text;
    v_is_correct := COALESCE((v_ans ->> 'is_correct')::boolean, false);
    v_sel := COALESCE(ARRAY(SELECT (jsonb_array_elements_text(v_ans -> 'selected_indexes'))::integer), '{}');
    v_num := (v_ans ->> 'numeric_answer')::numeric;

    IF v_ans IS NOT NULL THEN
      IF v_is_correct THEN
        v_correct_count := v_correct_count + 1;
        v_score := v_score + v_qv.marks;
      ELSE
        v_score := v_score - CASE WHEN v_sess.feedback_mode = 'test' THEN v_qv.negative_marks ELSE 0 END;
        IF v_sess.status <> 'COMPLETED' AND v_sess.feedback_mode = 'test' THEN
          INSERT INTO public.mistakes (user_id, question_id, question_version_id, chosen_indexes, chosen_numeric, status, times_missed, last_missed_at)
          VALUES (v_uid, v_q.id, v_qv.id, v_sel, v_num, 'ACTIVE', 1, pg_catalog.now())
          ON CONFLICT (user_id, question_id) DO UPDATE SET
            question_version_id = EXCLUDED.question_version_id,
            chosen_indexes = EXCLUDED.chosen_indexes,
            chosen_numeric = EXCLUDED.chosen_numeric,
            status = 'ACTIVE',
            times_missed = public.mistakes.times_missed + 1,
            last_missed_at = pg_catalog.now();

          INSERT INTO public.revision_items (user_id, question_id, due_at, status)
          VALUES (v_uid, v_q.id, pg_catalog.now(), 'DUE')
          ON CONFLICT (user_id, question_id) DO UPDATE SET status = 'DUE', due_at = pg_catalog.now();
        END IF;
      END IF;

      IF v_sess.status <> 'COMPLETED' AND v_sess.feedback_mode = 'test' AND v_q.topic_id IS NOT NULL THEN
        INSERT INTO public.topic_mastery (user_id, topic_id, attempts_count, correct_count, accuracy_percent, updated_at)
        VALUES (v_uid, v_q.topic_id, 1, CASE WHEN v_is_correct THEN 1 ELSE 0 END, CASE WHEN v_is_correct THEN 100 ELSE 0 END, pg_catalog.now())
        ON CONFLICT (user_id, topic_id) DO UPDATE SET
          attempts_count = public.topic_mastery.attempts_count + 1,
          correct_count = public.topic_mastery.correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END,
          accuracy_percent = round(((public.topic_mastery.correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END)::numeric / (public.topic_mastery.attempts_count + 1)) * 100, 2),
          updated_at = pg_catalog.now();
      END IF;
    END IF;

    v_review := v_review || jsonb_build_array(jsonb_build_object(
      'question_id', v_q.id,
      'stem_en', v_qv.stem_en,
      'stem_hi', v_qv.stem_hi,
      'question_type', v_qv.question_type,
      'selected_indexes', v_sel,
      'numeric_answer', v_num,
      'is_answered', v_ans IS NOT NULL,
      'is_correct', v_is_correct,
      'correct_indexes', COALESCE(v_key.correct_indexes, '{}'),
      'correct_numeric', v_key.numeric_answer,
      'explanation_en', v_sol.explanation_en,
      'explanation_hi', v_sol.explanation_hi,
      'solution_en', v_sol.solution_en,
      'solution_hi', v_sol.solution_hi
    ));
  END LOOP;

  IF v_sess.status <> 'COMPLETED' THEN
    UPDATE public.practice_sessions
    SET status = 'COMPLETED',
        score = v_score,
        correct_count = v_correct_count,
        completed_at = pg_catalog.now(),
        updated_at = pg_catalog.now()
    WHERE id = v_sess.id
    RETURNING * INTO v_sess;
  END IF;

  RETURN jsonb_build_object(
    'session', to_jsonb(v_sess),
    'review', v_review
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Server-authoritative CBT Attempt state machine, timer, save, finalize & snapshots
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_attempt(
  p_test_id uuid,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_test public.tests;
  v_attempt public.attempts;
  v_sections jsonb;
  v_questions jsonb;
  v_answers jsonb;
BEGIN
  PERFORM public.require_module('cbt');
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Active user required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_test FROM public.tests WHERE id = p_test_id;
  IF NOT FOUND OR v_test.status <> 'PUBLISHED' THEN
    RAISE EXCEPTION 'Published test not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_idempotency_key IS NOT NULL AND trim(p_idempotency_key) <> '' THEN
    SELECT * INTO v_attempt
    FROM public.attempts
    WHERE user_id = v_uid AND idempotency_key = p_idempotency_key;
  END IF;

  IF NOT FOUND THEN
    SELECT * INTO v_attempt
    FROM public.attempts
    WHERE user_id = v_uid AND test_id = p_test_id AND status = 'IN_PROGRESS'
    ORDER BY created_at DESC
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    INSERT INTO public.attempts (
      user_id, test_id, mode, status, idempotency_key,
      started_at, expires_at, duration_seconds, config_snapshot
    )
    VALUES (
      v_uid,
      p_test_id,
      'cbt',
      'IN_PROGRESS',
      NULLIF(trim(COALESCE(p_idempotency_key, '')), ''),
      pg_catalog.now(),
      pg_catalog.now() + (v_test.duration_minutes || ' minutes')::interval,
      v_test.duration_minutes * 60,
      jsonb_build_object(
        'test_id', v_test.id,
        'title_en', v_test.title_en,
        'title_hi', v_test.title_hi,
        'duration_minutes', v_test.duration_minutes,
        'total_marks', v_test.total_marks,
        'passing_percent', v_test.passing_percent,
        'sectional_timing_enabled', v_test.sectional_timing_enabled,
        'allow_section_switch', v_test.allow_section_switch,
        'test_version', v_test.version
      )
    )
    RETURNING * INTO v_attempt;
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', ts.id,
      'title_en', ts.title_en,
      'title_hi', ts.title_hi,
      'sort_order', ts.sort_order,
      'duration_minutes', ts.duration_minutes,
      'marks_per_question', ts.marks_per_question,
      'negative_marks', ts.negative_marks
    ) ORDER BY ts.sort_order
  ), '[]'::jsonb) INTO v_sections
  FROM public.test_sections ts WHERE ts.test_id = p_test_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'question_id', q.id,
      'question_version_id', qv.id,
      'test_section_id', tq.test_section_id,
      'sort_order', tq.sort_order,
      'marks', tq.marks,
      'negative_marks', tq.negative_marks,
      'question_type', qv.question_type,
      'difficulty', qv.difficulty,
      'stem_en', qv.stem_en,
      'stem_hi', qv.stem_hi,
      'statements_en', qv.statements_en,
      'statements_hi', qv.statements_hi,
      'options', (
        SELECT COALESCE(jsonb_agg(
          jsonb_build_object('option_index', qo.option_index, 'label_en', qo.label_en, 'label_hi', qo.label_hi)
          ORDER BY qo.option_index
        ), '[]'::jsonb)
        FROM public.question_options qo WHERE qo.question_version_id = qv.id
      )
    ) ORDER BY ts.sort_order, tq.sort_order
  ), '[]'::jsonb) INTO v_questions
  FROM public.test_questions tq
  JOIN public.test_sections ts ON ts.id = tq.test_section_id
  JOIN public.questions q ON q.id = tq.question_id
  JOIN public.question_versions qv ON qv.id = tq.question_version_id
  WHERE tq.test_id = p_test_id;

  SELECT COALESCE(jsonb_agg(to_jsonb(aa)), '[]'::jsonb) INTO v_answers
  FROM public.attempt_answers aa WHERE aa.attempt_id = v_attempt.id;

  RETURN jsonb_build_object(
    'attempt', to_jsonb(v_attempt),
    'server_now', pg_catalog.now(),
    'test', to_jsonb(v_test),
    'sections', v_sections,
    'questions', v_questions,
    'saved_answers', v_answers
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.save_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_selected_indexes integer[] DEFAULT '{}',
  p_numeric_answer numeric DEFAULT NULL,
  p_is_marked boolean DEFAULT false,
  p_is_visited boolean DEFAULT true,
  p_answer_version integer DEFAULT 1,
  p_time_spent_ms integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_attempt public.attempts;
  v_tq public.test_questions;
  v_existing public.attempt_answers;
  v_saved public.attempt_answers;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Active user required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_attempt FROM public.attempts WHERE id = p_attempt_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_attempt.status NOT IN ('CREATED', 'IN_PROGRESS') THEN
    RAISE EXCEPTION 'Attempt is already locked (%)' , v_attempt.status USING ERRCODE = '42501';
  END IF;

  IF v_attempt.expires_at IS NOT NULL AND pg_catalog.now() > v_attempt.expires_at THEN
    RETURN jsonb_build_object('expired', true, 'server_now', pg_catalog.now(), 'expires_at', v_attempt.expires_at);
  END IF;

  SELECT * INTO v_tq FROM public.test_questions WHERE test_id = v_attempt.test_id AND question_id = p_question_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question does not belong to this test attempt' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing FROM public.attempt_answers WHERE attempt_id = p_attempt_id AND question_id = p_question_id;
  IF FOUND AND p_answer_version < v_existing.answer_version THEN
    RETURN jsonb_build_object('stale', true, 'answer', to_jsonb(v_existing), 'server_now', pg_catalog.now());
  END IF;

  INSERT INTO public.attempt_answers (
    attempt_id, question_id, question_version_id, test_section_id,
    selected_indexes, numeric_answer, is_marked, is_visited, time_spent_ms, answer_version, updated_at
  )
  VALUES (
    p_attempt_id, p_question_id, v_tq.question_version_id, v_tq.test_section_id,
    COALESCE(p_selected_indexes, '{}'), p_numeric_answer, COALESCE(p_is_marked, false),
    COALESCE(p_is_visited, true), GREATEST(0, COALESCE(p_time_spent_ms, 0)),
    GREATEST(1, COALESCE(p_answer_version, 1)), pg_catalog.now()
  )
  ON CONFLICT (attempt_id, question_id) DO UPDATE SET
    selected_indexes = EXCLUDED.selected_indexes,
    numeric_answer = EXCLUDED.numeric_answer,
    is_marked = EXCLUDED.is_marked,
    is_visited = EXCLUDED.is_visited,
    time_spent_ms = GREATEST(public.attempt_answers.time_spent_ms, EXCLUDED.time_spent_ms),
    answer_version = GREATEST(public.attempt_answers.answer_version + 1, EXCLUDED.answer_version),
    updated_at = pg_catalog.now()
  RETURNING * INTO v_saved;

  RETURN jsonb_build_object('expired', false, 'answer', to_jsonb(v_saved), 'server_now', pg_catalog.now());
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_attempt(
  p_attempt_id uuid,
  p_idempotency_key text DEFAULT NULL
)
RETURNS public.attempt_results
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_attempt public.attempts;
  v_test public.tests;
  v_res public.attempt_results;
  v_final_status text;
  v_score numeric(10,2) := 0;
  v_max_score numeric(10,2) := 0;
  v_neg_total numeric(10,2) := 0;
  v_correct integer := 0;
  v_wrong integer := 0;
  v_unattempted integer := 0;
  v_total integer := 0;
  v_accuracy numeric(5,2) := 0;
  v_time_taken integer := 0;
  v_passed boolean := false;
  v_snapshot_items jsonb := '[]'::jsonb;
  v_section_breakdown jsonb := '[]'::jsonb;
  v_topic_breakdown jsonb := '[]'::jsonb;
  v_rec RECORD;
  v_sel integer[];
  v_corr integer[];
  v_is_attempted boolean;
  v_is_correct boolean;
  v_q_score numeric(10,2);
  v_opts jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Active user required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_attempt FROM public.attempts WHERE id = p_attempt_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found' USING ERRCODE = 'P0002';
  END IF;

  -- Idempotent return if already finalized
  IF v_attempt.status IN ('FINALIZED', 'EXPIRED_AUTO_SUBMITTED') THEN
    SELECT * INTO v_res FROM public.attempt_results WHERE attempt_id = p_attempt_id;
    RETURN v_res;
  END IF;

  SELECT * INTO v_test FROM public.tests WHERE id = v_attempt.test_id;

  IF v_attempt.expires_at IS NOT NULL AND pg_catalog.now() > v_attempt.expires_at THEN
    v_final_status := 'EXPIRED_AUTO_SUBMITTED';
    v_time_taken := GREATEST(0, EXTRACT(EPOCH FROM (v_attempt.expires_at - v_attempt.started_at))::integer);
  ELSE
    v_final_status := 'FINALIZED';
    v_time_taken := GREATEST(0, LEAST(v_attempt.duration_seconds, EXTRACT(EPOCH FROM (pg_catalog.now() - v_attempt.started_at))::integer));
  END IF;

  FOR v_rec IN
    SELECT
      tq.question_id,
      tq.question_version_id,
      tq.test_section_id,
      tq.sort_order,
      tq.marks,
      tq.negative_marks,
      ts.title_en AS section_title_en,
      ts.title_hi AS section_title_hi,
      q.topic_id,
      tp.name_en AS topic_name_en,
      tp.name_hi AS topic_name_hi,
      qv.stem_en,
      qv.stem_hi,
      qv.statements_en,
      qv.statements_hi,
      qv.question_type,
      qv.difficulty,
      k.correct_indexes,
      k.numeric_answer AS key_numeric,
      k.numeric_tolerance,
      s.explanation_en,
      s.explanation_hi,
      s.solution_en,
      s.solution_hi,
      aa.selected_indexes,
      aa.numeric_answer AS user_numeric,
      aa.is_marked,
      aa.time_spent_ms
    FROM public.test_questions tq
    JOIN public.test_sections ts ON ts.id = tq.test_section_id
    JOIN public.questions q ON q.id = tq.question_id
    JOIN public.question_versions qv ON qv.id = tq.question_version_id
    LEFT JOIN public.topics tp ON tp.id = q.topic_id
    LEFT JOIN public.question_answer_keys k ON k.question_version_id = qv.id
    LEFT JOIN public.solutions s ON s.question_version_id = qv.id
    LEFT JOIN public.attempt_answers aa ON aa.attempt_id = p_attempt_id AND aa.question_id = tq.question_id
    WHERE tq.test_id = v_attempt.test_id
    ORDER BY ts.sort_order, tq.sort_order
  LOOP
    v_total := v_total + 1;
    v_max_score := v_max_score + v_rec.marks;

    SELECT COALESCE(array_agg(x ORDER BY x), '{}') INTO v_sel
    FROM (SELECT DISTINCT unnest(COALESCE(v_rec.selected_indexes, '{}')) AS x) sub;

    SELECT COALESCE(array_agg(x ORDER BY x), '{}') INTO v_corr
    FROM (SELECT DISTINCT unnest(COALESCE(v_rec.correct_indexes, '{}')) AS x) sub;

    IF v_rec.question_type = 'numeric' THEN
      v_is_attempted := v_rec.user_numeric IS NOT NULL;
      v_is_correct := v_is_attempted AND v_rec.key_numeric IS NOT NULL
        AND abs(v_rec.user_numeric - v_rec.key_numeric) <= COALESCE(v_rec.numeric_tolerance, 0);
    ELSE
      v_is_attempted := array_length(v_sel, 1) IS NOT NULL AND array_length(v_sel, 1) > 0;
      v_is_correct := v_is_attempted AND v_sel = v_corr;
    END IF;

    IF NOT v_is_attempted THEN
      v_unattempted := v_unattempted + 1;
      v_q_score := 0;
    ELSIF v_is_correct THEN
      v_correct := v_correct + 1;
      v_q_score := v_rec.marks;
      v_score := v_score + v_rec.marks;
    ELSE
      v_wrong := v_wrong + 1;
      v_q_score := -v_rec.negative_marks;
      v_score := v_score - v_rec.negative_marks;
      v_neg_total := v_neg_total + v_rec.negative_marks;

      INSERT INTO public.mistakes (user_id, question_id, question_version_id, attempt_id, chosen_indexes, chosen_numeric, status, times_missed, last_missed_at)
      VALUES (v_uid, v_rec.question_id, v_rec.question_version_id, p_attempt_id, v_sel, v_rec.user_numeric, 'ACTIVE', 1, pg_catalog.now())
      ON CONFLICT (user_id, question_id) DO UPDATE SET
        question_version_id = EXCLUDED.question_version_id,
        attempt_id = EXCLUDED.attempt_id,
        chosen_indexes = EXCLUDED.chosen_indexes,
        chosen_numeric = EXCLUDED.chosen_numeric,
        status = 'ACTIVE',
        times_missed = public.mistakes.times_missed + 1,
        last_missed_at = pg_catalog.now();

      INSERT INTO public.revision_items (user_id, question_id, due_at, status)
      VALUES (v_uid, v_rec.question_id, pg_catalog.now(), 'DUE')
      ON CONFLICT (user_id, question_id) DO UPDATE SET status = 'DUE', due_at = pg_catalog.now();
    END IF;

    IF v_is_attempted AND v_rec.topic_id IS NOT NULL THEN
      INSERT INTO public.topic_mastery (user_id, topic_id, attempts_count, correct_count, accuracy_percent, updated_at)
      VALUES (v_uid, v_rec.topic_id, 1, CASE WHEN v_is_correct THEN 1 ELSE 0 END, CASE WHEN v_is_correct THEN 100 ELSE 0 END, pg_catalog.now())
      ON CONFLICT (user_id, topic_id) DO UPDATE SET
        attempts_count = public.topic_mastery.attempts_count + 1,
        correct_count = public.topic_mastery.correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END,
        accuracy_percent = round(((public.topic_mastery.correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END)::numeric / (public.topic_mastery.attempts_count + 1)) * 100, 2),
        updated_at = pg_catalog.now();
    END IF;

    IF v_is_attempted THEN
      INSERT INTO public.question_quality (question_id, attempts_count, correct_count, observed_accuracy, updated_at)
      VALUES (v_rec.question_id, 1, CASE WHEN v_is_correct THEN 1 ELSE 0 END, CASE WHEN v_is_correct THEN 100 ELSE 0 END, pg_catalog.now())
      ON CONFLICT (question_id) DO UPDATE SET
        attempts_count = public.question_quality.attempts_count + 1,
        correct_count = public.question_quality.correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END,
        observed_accuracy = round(((public.question_quality.correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END)::numeric / (public.question_quality.attempts_count + 1)) * 100, 2),
        updated_at = pg_catalog.now();
    END IF;

    SELECT COALESCE(jsonb_agg(
      jsonb_build_object('option_index', qo.option_index, 'label_en', qo.label_en, 'label_hi', qo.label_hi)
      ORDER BY qo.option_index
    ), '[]'::jsonb) INTO v_opts
    FROM public.question_options qo WHERE qo.question_version_id = v_rec.question_version_id;

    v_snapshot_items := v_snapshot_items || jsonb_build_array(jsonb_build_object(
      'question_id', v_rec.question_id,
      'question_version_id', v_rec.question_version_id,
      'test_section_id', v_rec.test_section_id,
      'section_title_en', v_rec.section_title_en,
      'section_title_hi', v_rec.section_title_hi,
      'topic_id', v_rec.topic_id,
      'topic_name_en', v_rec.topic_name_en,
      'topic_name_hi', v_rec.topic_name_hi,
      'question_type', v_rec.question_type,
      'difficulty', v_rec.difficulty,
      'stem_en', v_rec.stem_en,
      'stem_hi', v_rec.stem_hi,
      'statements_en', v_rec.statements_en,
      'statements_hi', v_rec.statements_hi,
      'options', v_opts,
      'marks', v_rec.marks,
      'negative_marks', v_rec.negative_marks,
      'selected_indexes', v_sel,
      'user_numeric', v_rec.user_numeric,
      'correct_indexes', v_corr,
      'key_numeric', v_rec.key_numeric,
      'numeric_tolerance', v_rec.numeric_tolerance,
      'is_attempted', v_is_attempted,
      'is_correct', v_is_correct,
      'score_delta', v_q_score,
      'time_spent_ms', COALESCE(v_rec.time_spent_ms, 0),
      'explanation_en', v_rec.explanation_en,
      'explanation_hi', v_rec.explanation_hi,
      'solution_en', v_rec.solution_en,
      'solution_hi', v_rec.solution_hi
    ));
  END LOOP;

  IF (v_correct + v_wrong) > 0 THEN
    v_accuracy := round((v_correct::numeric / (v_correct + v_wrong)) * 100, 2);
  END IF;

  IF v_max_score > 0 THEN
    v_passed := (v_score / v_max_score) * 100 >= COALESCE(v_test.passing_percent, 35);
  END IF;

  -- Build section breakdown from snapshot items
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'test_section_id', sec_id,
    'title_en', sec_title_en,
    'title_hi', sec_title_hi,
    'score', sec_score,
    'max_score', sec_max,
    'correct', sec_corr,
    'wrong', sec_wrong,
    'unattempted', sec_unatt,
    'accuracy_percent', CASE WHEN (sec_corr + sec_wrong) > 0 THEN round((sec_corr::numeric / (sec_corr + sec_wrong)) * 100, 2) ELSE 0 END,
    'time_spent_seconds', round(sec_time_ms / 1000.0)
  )), '[]'::jsonb) INTO v_section_breakdown
  FROM (
    SELECT
      item ->> 'test_section_id' AS sec_id,
      max(item ->> 'section_title_en') AS sec_title_en,
      max(item ->> 'section_title_hi') AS sec_title_hi,
      sum((item ->> 'score_delta')::numeric) AS sec_score,
      sum((item ->> 'marks')::numeric) AS sec_max,
      count(*) FILTER (WHERE (item ->> 'is_correct')::boolean) AS sec_corr,
      count(*) FILTER (WHERE (item ->> 'is_attempted')::boolean AND NOT (item ->> 'is_correct')::boolean) AS sec_wrong,
      count(*) FILTER (WHERE NOT (item ->> 'is_attempted')::boolean) AS sec_unatt,
      sum((item ->> 'time_spent_ms')::numeric) AS sec_time_ms
    FROM jsonb_array_elements(v_snapshot_items) AS item
    GROUP BY item ->> 'test_section_id'
  ) s;

  -- Build topic breakdown from snapshot items
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'topic_id', t_id,
    'topic_name_en', t_name_en,
    'topic_name_hi', t_name_hi,
    'correct', t_corr,
    'wrong', t_wrong,
    'total', t_total,
    'accuracy_percent', CASE WHEN (t_corr + t_wrong) > 0 THEN round((t_corr::numeric / (t_corr + t_wrong)) * 100, 2) ELSE 0 END
  )), '[]'::jsonb) INTO v_topic_breakdown
  FROM (
    SELECT
      item ->> 'topic_id' AS t_id,
      max(item ->> 'topic_name_en') AS t_name_en,
      max(item ->> 'topic_name_hi') AS t_name_hi,
      count(*) FILTER (WHERE (item ->> 'is_correct')::boolean) AS t_corr,
      count(*) FILTER (WHERE (item ->> 'is_attempted')::boolean AND NOT (item ->> 'is_correct')::boolean) AS t_wrong,
      count(*) AS t_total
    FROM jsonb_array_elements(v_snapshot_items) AS item
    WHERE item ->> 'topic_id' IS NOT NULL
    GROUP BY item ->> 'topic_id'
  ) t;

  UPDATE public.attempts
  SET status = v_final_status,
      submitted_at = COALESCE(submitted_at, pg_catalog.now()),
      finalized_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  WHERE id = p_attempt_id;

  INSERT INTO public.attempt_snapshots (attempt_id, user_id, snapshot_data)
  VALUES (p_attempt_id, v_uid, jsonb_build_object(
    'test', v_attempt.config_snapshot,
    'final_status', v_final_status,
    'questions', v_snapshot_items
  ));

  INSERT INTO public.attempt_results (
    attempt_id, user_id, test_id, score, max_score, correct_count, wrong_count,
    unattempted_count, total_questions, accuracy_percent, negative_marks_total,
    time_taken_seconds, passed, section_breakdown, topic_breakdown
  )
  VALUES (
    p_attempt_id, v_uid, v_attempt.test_id, v_score, v_max_score, v_correct, v_wrong,
    v_unattempted, v_total, v_accuracy, v_neg_total,
    v_time_taken, v_passed, v_section_breakdown, v_topic_breakdown
  )
  RETURNING * INTO v_res;

  PERFORM public.write_audit('attempt.finalized', 'attempt', p_attempt_id::text, jsonb_build_object('status', v_final_status, 'score', v_score, 'max_score', v_max_score));
  RETURN v_res;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_attempt_result(p_attempt_id uuid)
RETURNS public.attempt_results
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_res public.attempt_results;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated user required' USING ERRCODE = '42501';
  END IF;

  SELECT r.* INTO v_res
  FROM public.attempt_results r
  JOIN public.attempts a ON a.id = r.attempt_id
  WHERE r.attempt_id = p_attempt_id
    AND a.status IN ('FINALIZED', 'EXPIRED_AUTO_SUBMITTED')
    AND (r.user_id = v_uid OR public.has_admin_scope('analytics'));

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt result not available' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_res;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_attempt_solutions(p_attempt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_snap public.attempt_snapshots;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated user required' USING ERRCODE = '42501';
  END IF;

  SELECT s.* INTO v_snap
  FROM public.attempt_snapshots s
  JOIN public.attempts a ON a.id = s.attempt_id
  WHERE s.attempt_id = p_attempt_id
    AND a.status IN ('FINALIZED', 'EXPIRED_AUTO_SUBMITTED')
    AND (s.user_id = v_uid OR public.has_admin_scope('analytics'));

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt solutions not available until attempt is finalized' USING ERRCODE = '42501';
  END IF;

  RETURN v_snap.snapshot_data;
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Mistakes, Bookmarks, Analytics & Admin Summary/Export
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_mistake_state(
  p_mistake_id uuid,
  p_reason_key text DEFAULT NULL,
  p_status text DEFAULT NULL
)
RETURNS public.mistakes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_m public.mistakes;
BEGIN
  PERFORM public.require_module('mistakes');
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Active user required' USING ERRCODE = '42501';
  END IF;

  IF p_status IS NOT NULL AND p_status NOT IN ('ACTIVE', 'MASTERED', 'ARCHIVED') THEN
    RAISE EXCEPTION 'Invalid mistake status: %', p_status USING ERRCODE = '22023';
  END IF;

  UPDATE public.mistakes
  SET reason_key = CASE WHEN p_reason_key IS NOT NULL THEN NULLIF(p_reason_key, '') ELSE reason_key END,
      status = COALESCE(p_status, status),
      mastered_at = CASE WHEN p_status = 'MASTERED' THEN pg_catalog.now() ELSE mastered_at END,
      updated_at = pg_catalog.now()
  WHERE id = p_mistake_id AND user_id = v_uid
  RETURNING * INTO v_m;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mistake record not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_status IN ('MASTERED', 'ARCHIVED') THEN
    UPDATE public.revision_items SET status = 'DONE'
    WHERE user_id = v_uid AND question_id = v_m.question_id;
  END IF;

  RETURN v_m;
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_bookmark(
  p_target_type text,
  p_target_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_existing uuid;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Active user required' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_existing
  FROM public.bookmarks
  WHERE user_id = v_uid AND target_type = p_target_type AND target_id = p_target_id;

  IF FOUND THEN
    DELETE FROM public.bookmarks WHERE id = v_existing;
    RETURN jsonb_build_object('bookmarked', false);
  ELSE
    INSERT INTO public.bookmarks (user_id, target_type, target_id)
    VALUES (v_uid, p_target_type, p_target_id);
    RETURN jsonb_build_object('bookmarked', true);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_student_analytics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_total_tests integer := 0;
  v_total_practice integer := 0;
  v_avg_accuracy numeric(5,2) := 0;
  v_avg_time_sec integer := 0;
  v_today_questions integer := 0;
  v_mistakes_due integer := 0;
  v_weak_topics jsonb := '[]'::jsonb;
  v_recent_attempts jsonb := '[]'::jsonb;
BEGIN
  PERFORM public.require_module('analytics');
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated user required' USING ERRCODE = '42501';
  END IF;

  SELECT
    count(*),
    COALESCE(round(avg(accuracy_percent), 2), 0),
    COALESCE(round(avg(time_taken_seconds)), 0)
  INTO v_total_tests, v_avg_accuracy, v_avg_time_sec
  FROM public.attempt_results
  WHERE user_id = v_uid;

  -- Count answered keys across practice sessions
  SELECT COALESCE(sum(c), 0) INTO v_total_practice
  FROM (
    SELECT (SELECT count(*) FROM jsonb_object_keys(ps.answers)) AS c
    FROM public.practice_sessions ps
    WHERE ps.user_id = v_uid
  ) sub;

  SELECT
    COALESCE((SELECT sum(sub.c) FROM (SELECT (SELECT count(*) FROM jsonb_object_keys(ps.answers)) AS c FROM public.practice_sessions ps WHERE ps.user_id = v_uid AND ps.updated_at >= date_trunc('day', pg_catalog.now())) sub), 0)
    + COALESCE((SELECT sum(r.correct_count + r.wrong_count) FROM public.attempt_results r WHERE r.user_id = v_uid AND r.created_at >= date_trunc('day', pg_catalog.now())), 0)
  INTO v_today_questions;

  SELECT count(*) INTO v_mistakes_due
  FROM public.mistakes
  WHERE user_id = v_uid AND status = 'ACTIVE';

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'topic_id', tm.topic_id,
    'name_en', t.name_en,
    'name_hi', t.name_hi,
    'attempts_count', tm.attempts_count,
    'correct_count', tm.correct_count,
    'accuracy_percent', tm.accuracy_percent
  ) ORDER BY tm.accuracy_percent ASC, tm.attempts_count DESC), '[]'::jsonb)
  INTO v_weak_topics
  FROM public.topic_mastery tm
  JOIN public.topics t ON t.id = tm.topic_id
  WHERE tm.user_id = v_uid;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'attempt_id', r.attempt_id,
    'test_id', r.test_id,
    'test_title_en', t.title_en,
    'test_title_hi', t.title_hi,
    'score', r.score,
    'max_score', r.max_score,
    'accuracy_percent', r.accuracy_percent,
    'time_taken_seconds', r.time_taken_seconds,
    'passed', r.passed,
    'created_at', r.created_at
  ) ORDER BY r.created_at DESC), '[]'::jsonb)
  INTO v_recent_attempts
  FROM (
    SELECT * FROM public.attempt_results WHERE user_id = v_uid ORDER BY created_at DESC LIMIT 20
  ) r
  LEFT JOIN public.tests t ON t.id = r.test_id;

  RETURN jsonb_build_object(
    'total_tests', v_total_tests,
    'total_practice_answered', v_total_practice,
    'avg_accuracy_percent', v_avg_accuracy,
    'avg_time_seconds', v_avg_time_sec,
    'today_questions', v_today_questions,
    'mistakes_due', v_mistakes_due,
    'weak_topics', v_weak_topics,
    'recent_attempts', v_recent_attempts
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_dashboard_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_students integer := 0;
  v_attempts_today integer := 0;
  v_q_draft integer := 0;
  v_q_review integer := 0;
  v_q_published integer := 0;
  v_tests_published integer := 0;
  v_exams_count integer := 0;
  v_profile_configured boolean := false;
  v_reviewers_count integer := 0;
  v_recent_audit jsonb := '[]'::jsonb;
BEGIN
  IF NOT (public.is_super_admin() OR public.has_admin_scope('content') OR public.has_admin_scope('review') OR public.has_admin_scope('support') OR public.has_admin_scope('analytics')) THEN
    RAISE EXCEPTION 'Admin role required' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_students FROM public.profiles WHERE role_key = 'student';
  SELECT count(*) INTO v_attempts_today FROM public.attempts WHERE created_at >= date_trunc('day', pg_catalog.now());
  SELECT count(*) FILTER (WHERE status = 'DRAFT'),
         count(*) FILTER (WHERE status = 'REVIEW'),
         count(*) FILTER (WHERE status = 'PUBLISHED')
  INTO v_q_draft, v_q_review, v_q_published FROM public.questions;
  SELECT count(*) INTO v_tests_published FROM public.tests WHERE status = 'PUBLISHED';
  SELECT count(*) INTO v_exams_count FROM public.exams WHERE is_active = true;
  SELECT COALESCE((value ->> 'support_email') <> '', false) INTO v_profile_configured FROM public.settings WHERE key = 'platform.profile';
  SELECT count(*) INTO v_reviewers_count FROM public.profiles WHERE role_key = 'delegated_admin';

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'action', a.action,
    'target_type', a.target_type,
    'target_id', a.target_id,
    'actor_role', a.actor_role,
    'created_at', a.created_at
  ) ORDER BY a.created_at DESC), '[]'::jsonb)
  INTO v_recent_audit
  FROM (SELECT * FROM public.audit_logs ORDER BY created_at DESC LIMIT 10) a;

  RETURN jsonb_build_object(
    'students_count', v_students,
    'attempts_today', v_attempts_today,
    'questions', jsonb_build_object('draft', v_q_draft, 'review', v_q_review, 'published', v_q_published),
    'tests_published', v_tests_published,
    'exams_count', v_exams_count,
    'checklist', jsonb_build_object(
      'platform_profile', v_profile_configured,
      'exam_pack_installed', v_exams_count > 0,
      'questions_added', (v_q_draft + v_q_review + v_q_published) > 0,
      'test_published', v_tests_published > 0,
      'reviewer_invited', v_reviewers_count > 0
    ),
    'recent_audit', v_recent_audit
  );
END;
$$;

-- Content export: NEVER exports integration_secrets or student private data
CREATE OR REPLACE FUNCTION public.admin_export_content()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.require_module('backup');
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Only Super Admin can export platform content' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'exported_at', pg_catalog.now(),
    'categories', COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM public.categories c), '[]'::jsonb),
    'subcategories', COALESCE((SELECT jsonb_agg(to_jsonb(sc)) FROM public.subcategories sc), '[]'::jsonb),
    'exams', COALESCE((SELECT jsonb_agg(to_jsonb(e)) FROM public.exams e), '[]'::jsonb),
    'subjects', COALESCE((SELECT jsonb_agg(to_jsonb(s)) FROM public.subjects s), '[]'::jsonb),
    'chapters', COALESCE((SELECT jsonb_agg(to_jsonb(ch)) FROM public.chapters ch), '[]'::jsonb),
    'topics', COALESCE((SELECT jsonb_agg(to_jsonb(tp)) FROM public.topics tp), '[]'::jsonb),
    'exam_configs', COALESCE((SELECT jsonb_agg(to_jsonb(ec)) FROM public.exam_configs ec), '[]'::jsonb),
    'exam_sections', COALESCE((SELECT jsonb_agg(to_jsonb(es)) FROM public.exam_sections es), '[]'::jsonb),
    'questions', COALESCE((SELECT jsonb_agg(to_jsonb(q)) FROM public.questions q), '[]'::jsonb),
    'question_versions', COALESCE((SELECT jsonb_agg(to_jsonb(qv)) FROM public.question_versions qv), '[]'::jsonb),
    'question_options', COALESCE((SELECT jsonb_agg(to_jsonb(qo)) FROM public.question_options qo), '[]'::jsonb),
    'question_answer_keys', COALESCE((SELECT jsonb_agg(to_jsonb(k)) FROM public.question_answer_keys k), '[]'::jsonb),
    'solutions', COALESCE((SELECT jsonb_agg(to_jsonb(sol)) FROM public.solutions sol), '[]'::jsonb),
    'tests', COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM public.tests t), '[]'::jsonb),
    'test_sections', COALESCE((SELECT jsonb_agg(to_jsonb(ts)) FROM public.test_sections ts), '[]'::jsonb),
    'test_questions', COALESCE((SELECT jsonb_agg(to_jsonb(tq)) FROM public.test_questions tq), '[]'::jsonb)
  );
END;
$$;
