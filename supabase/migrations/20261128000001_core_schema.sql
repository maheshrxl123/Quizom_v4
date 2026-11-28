-- Quizom Phase 1 - Migration 000001: Core schema, roles, modules, settings, audit, credential vault
-- Rollback note: Drop tables in reverse dependency order and helper functions in public; drop trigger on auth.users.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- Helper trigger functions (search_path locked to empty string)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.deny_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Table %.% is write-once / append-only; % is not permitted',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP;
END;
$$;

-- ---------------------------------------------------------------------------
-- Roles & Permissions
-- ---------------------------------------------------------------------------
CREATE TABLE public.roles (
  key text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.role_permissions (
  role_key text NOT NULL REFERENCES public.roles(key) ON DELETE CASCADE,
  permission text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role_key, permission)
);

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role_key text NOT NULL DEFAULT 'student' REFERENCES public.roles(key),
  handle text UNIQUE,
  full_name text,
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi')),
  target_category_id uuid,
  target_exam_id uuid,
  exam_date date,
  daily_goal_questions integer NOT NULL DEFAULT 20 CHECK (daily_goal_questions BETWEEN 1 AND 500),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DELETION_REQUESTED', 'ANONYMIZED')),
  onboarding_completed boolean NOT NULL DEFAULT false,
  deletion_requested_at timestamptz,
  deletion_scheduled_at timestamptz,
  last_handle_changed_at timestamptz,
  avatar_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_handle_format CHECK (handle IS NULL OR handle ~ '^[a-z0-9_]{3,24}$')
);

CREATE INDEX idx_profiles_role_key ON public.profiles(role_key);
CREATE INDEX idx_profiles_target_category ON public.profiles(target_category_id);
CREATE INDEX idx_profiles_target_exam ON public.profiles(target_exam_id);
CREATE INDEX idx_profiles_status ON public.profiles(status);

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Admin Scopes
-- ---------------------------------------------------------------------------
CREATE TABLE public.admin_scopes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (scope IN (
    'content', 'review', 'moderation', 'support',
    'tutor_ops', 'analytics', 'qcoin_ops', 'payments'
  )),
  granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, scope)
);

CREATE INDEX idx_admin_scopes_user_id ON public.admin_scopes(user_id);
CREATE INDEX idx_admin_scopes_granted_by ON public.admin_scopes(granted_by);

-- ---------------------------------------------------------------------------
-- Modules State, Settings, Feature Flags
-- ---------------------------------------------------------------------------
CREATE TABLE public.modules_state (
  key text PRIMARY KEY,
  name text NOT NULL,
  level text NOT NULL CHECK (level IN ('basic', 'advanced')),
  category text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT false,
  is_switchable boolean NOT NULL DEFAULT true,
  depends_on text[] NOT NULL DEFAULT '{}',
  required_by_packs text[] NOT NULL DEFAULT '{}',
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_modules_state_updated_by ON public.modules_state(updated_by);

CREATE TABLE public.settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  group_name text NOT NULL DEFAULT 'general',
  description text,
  is_public boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_settings_updated_by ON public.settings(updated_by);

CREATE TABLE public.feature_flags (
  key text PRIMARY KEY,
  is_enabled boolean NOT NULL DEFAULT false,
  description text,
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_feature_flags_updated_by ON public.feature_flags(updated_by);

-- ---------------------------------------------------------------------------
-- Audit Logs (append-only)
-- ---------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role text,
  action text NOT NULL,
  target_type text,
  target_id text,
  source text NOT NULL DEFAULT 'web',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_action ON public.audit_logs(action);

CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.deny_mutation();

-- ---------------------------------------------------------------------------
-- Handle History, Reserved Handles, Invitations, Device Sessions
-- ---------------------------------------------------------------------------
CREATE TABLE public.handle_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  old_handle text,
  new_handle text NOT NULL,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_handle_history_user_id ON public.handle_history(user_id);
CREATE INDEX idx_handle_history_changed_by ON public.handle_history(changed_by);

CREATE TABLE public.reserved_handles (
  handle text PRIMARY KEY,
  reason text NOT NULL DEFAULT 'system'
);

CREATE TABLE public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  role_key text NOT NULL CHECK (role_key IN ('delegated_admin', 'tutor')),
  scopes text[] NOT NULL DEFAULT '{}',
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED')),
  invited_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  accepted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_invitations_invited_by ON public.invitations(invited_by);
CREATE INDEX idx_invitations_accepted_by ON public.invitations(accepted_by);
CREATE INDEX idx_invitations_email ON public.invitations(email);

CREATE TABLE public.device_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_label text,
  user_agent text,
  ip_masked text,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_device_sessions_user_id ON public.device_sessions(user_id);

-- ---------------------------------------------------------------------------
-- Credential Vault (Tier 2 Integrations)
-- ---------------------------------------------------------------------------
CREATE TABLE public.integration_settings (
  provider text PRIMARY KEY,
  display_name text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT false,
  mode text NOT NULL DEFAULT 'unconfigured' CHECK (mode IN ('unconfigured', 'test', 'live', 'configured')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_tested_at timestamptz,
  last_test_status text,
  last_test_message text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_integration_settings_updated_by ON public.integration_settings(updated_by);

CREATE TABLE public.integration_secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL REFERENCES public.integration_settings(provider) ON DELETE CASCADE,
  key_name text NOT NULL,
  ciphertext text NOT NULL,
  nonce text NOT NULL,
  key_version integer NOT NULL DEFAULT 1,
  last4 text NOT NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, key_name)
);

CREATE INDEX idx_integration_secrets_updated_by ON public.integration_secrets(updated_by);

-- ---------------------------------------------------------------------------
-- Core Authorization & Module Gate Functions (SECURITY DEFINER, search_path='')
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.status IN ('ACTIVE', 'DELETION_REQUESTED')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.role_key = 'super_admin'
      AND p.status = 'ACTIVE'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_admin_scope(req_scope text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.admin_scopes s ON s.user_id = p.id
    WHERE p.id = (SELECT auth.uid())
      AND p.role_key = 'delegated_admin'
      AND p.status = 'ACTIVE'
      AND s.scope = req_scope
  );
$$;

CREATE OR REPLACE FUNCTION public.require_module(module_key text)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_enabled boolean;
BEGIN
  SELECT is_enabled INTO v_enabled
  FROM public.modules_state
  WHERE key = module_key;

  IF v_enabled IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Module "%" is disabled', module_key
      USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.write_audit(
  p_action text,
  p_target_type text DEFAULT NULL,
  p_target_id text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_source text DEFAULT 'web'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_role text;
  v_id uuid;
BEGIN
  IF v_actor IS NOT NULL THEN
    SELECT role_key INTO v_role FROM public.profiles WHERE id = v_actor;
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, source, metadata)
  VALUES (v_actor, v_role, p_action, p_target_type, p_target_id, COALESCE(p_source, 'web'), COALESCE(p_metadata, '{}'::jsonb))
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- Guard against client-side privilege/status/handle tampering on profiles
CREATE OR REPLACE FUNCTION public.guard_profile_protected_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
BEGIN
  -- Service role / postgres superuser bypasses client guard
  IF v_jwt_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF NEW.role_key IS DISTINCT FROM OLD.role_key THEN
    RAISE EXCEPTION 'Direct role_key modification is prohibited' USING ERRCODE = '42501';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Direct status modification is prohibited' USING ERRCODE = '42501';
  END IF;
  IF NEW.handle IS DISTINCT FROM OLD.handle AND pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'Use change_user_handle() or complete_onboarding() to set handle' USING ERRCODE = '42501';
  END IF;
  IF NEW.last_handle_changed_at IS DISTINCT FROM OLD.last_handle_changed_at AND pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'Direct last_handle_changed_at modification is prohibited' USING ERRCODE = '42501';
  END IF;
  IF NEW.deletion_requested_at IS DISTINCT FROM OLD.deletion_requested_at AND pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'Use request_account_deletion() to request deletion' USING ERRCODE = '42501';
  END IF;
  IF NEW.deletion_scheduled_at IS DISTINCT FROM OLD.deletion_scheduled_at AND pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'Use request_account_deletion() to schedule deletion' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_profile_protected_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_protected_columns();

-- Auto-create profile when an auth.users row is created
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_full_name text;
  v_lang text;
BEGIN
  v_full_name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '');
  v_lang := CASE WHEN (NEW.raw_user_meta_data ->> 'language') = 'hi' THEN 'hi' ELSE 'en' END;

  INSERT INTO public.profiles (id, role_key, full_name, language)
  VALUES (NEW.id, 'student', v_full_name, v_lang)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Enable RLS and define clean, single-policy-per-action policies
-- ---------------------------------------------------------------------------
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modules_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handle_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reserved_handles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_secrets ENABLE ROW LEVEL SECURITY;

-- roles & role_permissions: readable by authenticated; writable by super_admin only
CREATE POLICY roles_select ON public.roles FOR SELECT TO authenticated USING (true);
CREATE POLICY roles_insert ON public.roles FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY roles_update ON public.roles FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY roles_delete ON public.roles FOR DELETE TO authenticated USING (public.is_super_admin());

CREATE POLICY role_permissions_select ON public.role_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY role_permissions_insert ON public.role_permissions FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY role_permissions_update ON public.role_permissions FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY role_permissions_delete ON public.role_permissions FOR DELETE TO authenticated USING (public.is_super_admin());

-- profiles: own row or support/super admin read; own insert/update (trigger protects role/status/handle)
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR public.has_admin_scope('support') OR public.is_super_admin());
CREATE POLICY profiles_insert ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()) AND role_key = 'student' AND status = 'ACTIVE');
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
  USING ((id = (SELECT auth.uid()) AND public.is_active_user()) OR public.is_super_admin())
  WITH CHECK ((id = (SELECT auth.uid()) AND public.is_active_user()) OR public.is_super_admin());

-- admin_scopes: own scopes or super_admin read; super_admin write
CREATE POLICY admin_scopes_select ON public.admin_scopes FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_super_admin());
CREATE POLICY admin_scopes_insert ON public.admin_scopes FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin());
CREATE POLICY admin_scopes_update ON public.admin_scopes FOR UPDATE TO authenticated
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY admin_scopes_delete ON public.admin_scopes FOR DELETE TO authenticated
  USING (public.is_super_admin());

-- modules_state: public read (app shell needs to know enabled modules); super_admin write
CREATE POLICY modules_state_select ON public.modules_state FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY modules_state_insert ON public.modules_state FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY modules_state_update ON public.modules_state FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY modules_state_delete ON public.modules_state FOR DELETE TO authenticated USING (public.is_super_admin());

-- settings: public settings readable by anon/authenticated, all settings readable by active admins, super_admin write
CREATE POLICY settings_select ON public.settings FOR SELECT TO anon, authenticated
  USING (is_public = true OR public.is_super_admin() OR public.has_admin_scope('content') OR public.has_admin_scope('support'));
CREATE POLICY settings_insert ON public.settings FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY settings_update ON public.settings FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY settings_delete ON public.settings FOR DELETE TO authenticated USING (public.is_super_admin());

-- feature_flags: readable by authenticated; super_admin write
CREATE POLICY feature_flags_select ON public.feature_flags FOR SELECT TO authenticated USING (true);
CREATE POLICY feature_flags_insert ON public.feature_flags FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY feature_flags_update ON public.feature_flags FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY feature_flags_delete ON public.feature_flags FOR DELETE TO authenticated USING (public.is_super_admin());

-- audit_logs: super_admin sees all, delegated admin sees own actions; no direct client inserts/updates/deletes (written via SECURITY DEFINER write_audit)
CREATE POLICY audit_logs_select ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_super_admin() OR (actor_id = (SELECT auth.uid()) AND public.has_admin_scope('content')));
CREATE POLICY audit_logs_deny_write ON public.audit_logs FOR INSERT TO authenticated WITH CHECK (false);

-- handle_history: own history or super_admin
CREATE POLICY handle_history_select ON public.handle_history FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_super_admin());

-- reserved_handles: readable by authenticated (for handle check UX), writable by super_admin only
CREATE POLICY reserved_handles_select ON public.reserved_handles FOR SELECT TO authenticated USING (true);
CREATE POLICY reserved_handles_insert ON public.reserved_handles FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY reserved_handles_update ON public.reserved_handles FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY reserved_handles_delete ON public.reserved_handles FOR DELETE TO authenticated USING (public.is_super_admin());

-- invitations: super_admin only
CREATE POLICY invitations_select ON public.invitations FOR SELECT TO authenticated USING (public.is_super_admin());
CREATE POLICY invitations_insert ON public.invitations FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY invitations_update ON public.invitations FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY invitations_delete ON public.invitations FOR DELETE TO authenticated USING (public.is_super_admin());

-- device_sessions: own only
CREATE POLICY device_sessions_select ON public.device_sessions FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY device_sessions_insert ON public.device_sessions FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_active_user());
CREATE POLICY device_sessions_update ON public.device_sessions FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY device_sessions_delete ON public.device_sessions FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- integration_settings: super_admin only (contains non-secret status, mode, config)
CREATE POLICY integration_settings_select ON public.integration_settings FOR SELECT TO authenticated USING (public.is_super_admin());
CREATE POLICY integration_settings_insert ON public.integration_settings FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY integration_settings_update ON public.integration_settings FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY integration_settings_delete ON public.integration_settings FOR DELETE TO authenticated USING (public.is_super_admin());

-- integration_secrets: DENY ALL client access (service_role only)
CREATE POLICY integration_secrets_deny_all ON public.integration_secrets FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

-- ---------------------------------------------------------------------------
-- System-required reference seeds ONLY (no demo data)
-- ---------------------------------------------------------------------------
INSERT INTO public.roles (key, name, description) VALUES
  ('student', 'Student', 'Default learner role'),
  ('tutor', 'Tutor', 'Approved educator within assigned scope'),
  ('delegated_admin', 'Delegated Admin', 'Administrator with scoped permissions'),
  ('super_admin', 'Super Admin', 'Platform owner with full privileges');

INSERT INTO public.role_permissions (role_key, permission) VALUES
  ('student', 'practice.use'),
  ('student', 'cbt.attempt'),
  ('student', 'mistakes.manage'),
  ('student', 'bookmarks.manage'),
  ('student', 'analytics.own'),
  ('delegated_admin', 'admin.panel'),
  ('delegated_admin', 'taxonomy.manage'),
  ('delegated_admin', 'questions.manage'),
  ('delegated_admin', 'questions.review'),
  ('delegated_admin', 'tests.manage'),
  ('delegated_admin', 'students.support'),
  ('super_admin', '*'),
  ('tutor', 'tutor.workspace');

INSERT INTO public.modules_state (key, name, level, category, is_enabled, is_switchable, depends_on) VALUES
  ('auth', 'Authentication and profiles', 'basic', 'core', true, false, '{}'),
  ('taxonomy', 'Categories, exams, subjects, topics', 'basic', 'core', true, false, '{}'),
  ('question_bank', 'Question bank and versioning', 'basic', 'core', true, false, '{taxonomy}'),
  ('practice', 'Practice and PYQs', 'basic', 'core', true, false, '{question_bank}'),
  ('cbt', 'CBT and mock tests', 'basic', 'core', true, false, '{practice}'),
  ('mistakes', 'Mistake vault and revision', 'basic', 'learning', true, true, '{practice}'),
  ('analytics', 'Analytics and readiness', 'basic', 'learning', true, true, '{practice}'),
  ('backup', 'Backup and export', 'basic', 'operations', true, true, '{}'),
  ('courses', 'Courses and lessons', 'basic', 'learning', false, true, '{taxonomy}'),
  ('video', 'Recorded video', 'basic', 'learning', false, true, '{courses}'),
  ('notes', 'Notes and resources', 'basic', 'learning', false, true, '{taxonomy}'),
  ('current_affairs', 'Current affairs', 'basic', 'learning', false, true, '{notes}'),
  ('planner', 'Study planner and sessions', 'basic', 'learning', false, true, '{taxonomy}'),
  ('flashcards', 'Flashcards', 'basic', 'learning', false, true, '{taxonomy}'),
  ('micro_learning', 'Micro courses and Quick Learn', 'basic', 'learning', false, true, '{question_bank}'),
  ('leaderboard', 'Leaderboards', 'basic', 'learning', false, true, '{cbt}'),
  ('search', 'Global search', 'basic', 'core', false, true, '{}'),
  ('notifications', 'In-app and push notifications', 'basic', 'core', false, true, '{}'),
  ('qcoins', 'Q-Coin wallet and rewards', 'advanced', 'economy', false, true, '{}'),
  ('qstore', 'Q-Coin store and unlocks', 'advanced', 'economy', false, true, '{qcoins}'),
  ('referral', 'Referrals', 'advanced', 'economy', false, true, '{qcoins}'),
  ('events', 'Reward events', 'advanced', 'economy', false, true, '{qcoins}'),
  ('entitlements', 'Premium and entitlement engine', 'advanced', 'premium', false, true, '{}'),
  ('protected_video', 'Protected premium video', 'advanced', 'premium', false, true, '{video,entitlements}'),
  ('payments', 'Razorpay payments, products, coupons, refunds', 'advanced', 'premium', false, true, '{entitlements}'),
  ('community', 'Posts, doubts, chat, groups', 'advanced', 'community', false, true, '{}'),
  ('moderation', 'Reports and appeals', 'advanced', 'community', false, true, '{community}'),
  ('tutor', 'Tutor workspace', 'advanced', 'community', false, true, '{courses,question_bank}'),
  ('ai_student', 'Student AI', 'advanced', 'ai', false, true, '{}'),
  ('ai_admin', 'Admin AI Agent', 'advanced', 'ai', false, true, '{}'),
  ('telegram', 'Telegram bot', 'advanced', 'ai', false, true, '{ai_admin}');

INSERT INTO public.settings (key, value, group_name, description, is_public) VALUES
  ('platform.profile', '{"name":"Quizom","tagline_en":"Learn. Practice. Test. Revise.","tagline_hi":"सीखें. अभ्यास करें. टेस्ट दें. दोहराएँ.","support_email":"","logo_url":""}'::jsonb, 'platform', 'Platform display profile', true),
  ('platform.announcement', '{"enabled":false,"text_en":"","text_hi":"","tone":"info"}'::jsonb, 'platform', 'Top announcement banner', true),
  ('platform.maintenance', '{"enabled":false,"message_en":"Quizom is undergoing scheduled maintenance. Please check back shortly.","message_hi":"क्विज़ोम का रखरखाव चल रहा है। कृपया कुछ देर बाद पुनः प्रयास करें।"}'::jsonb, 'emergency', 'Maintenance mode toggle and message', true),
  ('legal.terms', '{"title_en":"Terms of Service","title_hi":"सेवा की शर्तें","body_en":"Terms of Service have not been published yet.","body_hi":"सेवा की शर्तें अभी प्रकाशित नहीं की गई हैं।"}'::jsonb, 'legal', 'Terms of service content', true),
  ('legal.privacy', '{"title_en":"Privacy Policy","title_hi":"गोपनीयता नीति","body_en":"Privacy Policy has not been published yet.","body_hi":"गोपनीयता नीति अभी प्रकाशित नहीं की गई हैं।"}'::jsonb, 'legal', 'Privacy policy content', true),
  ('legal.contact', '{"title_en":"Contact Us","title_hi":"संपर्क करें","body_en":"Contact details have not been configured yet.","body_hi":"संपर्क विवरण अभी सेट नहीं किए गए हैं।"}'::jsonb, 'legal', 'Contact page content', true),
  ('auth.handle_cooldown_days', '{"days":90}'::jsonb, 'auth', 'Days required between user handle changes', false),
  ('auth.deletion_grace_days', '{"days":14}'::jsonb, 'auth', 'Grace period days before account anonymization', false),
  ('exam.default_rules', '{"duration_minutes":60,"marks_per_question":1,"negative_marks":0.25,"passing_percent":35}'::jsonb, 'exam', 'Fallback exam scoring rules', false),
  ('practice.default_count', '{"count":20,"max_count":100}'::jsonb, 'practice', 'Default question count for practice sets', true),
  ('security.encryption_key_version', '{"current_version":1}'::jsonb, 'security', 'Active AES-256-GCM key version', false);

INSERT INTO public.reserved_handles (handle, reason) VALUES
  ('admin', 'system'),
  ('superadmin', 'system'),
  ('super_admin', 'system'),
  ('quizom', 'brand'),
  ('support', 'system'),
  ('help', 'system'),
  ('moderator', 'system'),
  ('mod', 'system'),
  ('official', 'system'),
  ('staff', 'system'),
  ('tutor', 'system'),
  ('api', 'system'),
  ('root', 'system');

INSERT INTO public.integration_settings (provider, display_name, is_enabled, mode) VALUES
  ('ai', 'AI Provider (Gemini / OpenAI / Anthropic)', false, 'unconfigured'),
  ('telegram', 'Telegram Bot (Admin Remote Control)', false, 'unconfigured'),
  ('payments', 'Payments (Razorpay)', false, 'unconfigured'),
  ('email', 'Email Provider (App Notifications)', false, 'unconfigured'),
  ('push', 'Web Push (VAPID Keys)', false, 'unconfigured'),
  ('video', 'Video Embed Provider', false, 'unconfigured');
