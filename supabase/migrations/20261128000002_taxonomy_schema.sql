-- Quizom Phase 1 - Migration 000002: Taxonomy and Exam Packs configuration schema
-- Rollback note: Drop FK constraints on profiles, then drop exam_sections, exam_configs, subtopics, topics, chapters, subjects, exams, subcategories, categories.

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  name_en text NOT NULL,
  name_hi text NOT NULL,
  description_en text,
  description_hi text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_categories_created_by ON public.categories(created_by);

CREATE TRIGGER categories_set_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.subcategories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  key text NOT NULL UNIQUE,
  name_en text NOT NULL,
  name_hi text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_subcategories_category_id ON public.subcategories(category_id);
CREATE INDEX idx_subcategories_created_by ON public.subcategories(created_by);

CREATE TRIGGER subcategories_set_updated_at
  BEFORE UPDATE ON public.subcategories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subcategory_id uuid REFERENCES public.subcategories(id) ON DELETE SET NULL,
  pack_key text,
  key text NOT NULL UNIQUE,
  name_en text NOT NULL,
  name_hi text NOT NULL,
  description_en text,
  description_hi text,
  is_active boolean NOT NULL DEFAULT true,
  is_launch_ready boolean NOT NULL DEFAULT false,
  launch_manifest jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_exams_subcategory_id ON public.exams(subcategory_id);
CREATE INDEX idx_exams_created_by ON public.exams(created_by);
CREATE INDEX idx_exams_pack_key ON public.exams(pack_key);

CREATE TRIGGER exams_set_updated_at
  BEFORE UPDATE ON public.exams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  key text NOT NULL,
  name_en text NOT NULL,
  name_hi text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exam_id, key)
);

CREATE INDEX idx_subjects_exam_id ON public.subjects(exam_id);
CREATE INDEX idx_subjects_created_by ON public.subjects(created_by);

CREATE TRIGGER subjects_set_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  key text NOT NULL,
  name_en text NOT NULL,
  name_hi text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_id, key)
);

CREATE INDEX idx_chapters_subject_id ON public.chapters(subject_id);
CREATE INDEX idx_chapters_created_by ON public.chapters(created_by);

CREATE TRIGGER chapters_set_updated_at
  BEFORE UPDATE ON public.chapters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  key text NOT NULL,
  name_en text NOT NULL,
  name_hi text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chapter_id, key)
);

CREATE INDEX idx_topics_chapter_id ON public.topics(chapter_id);
CREATE INDEX idx_topics_created_by ON public.topics(created_by);

CREATE TRIGGER topics_set_updated_at
  BEFORE UPDATE ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.subtopics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  key text NOT NULL,
  name_en text NOT NULL,
  name_hi text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (topic_id, key)
);

CREATE INDEX idx_subtopics_topic_id ON public.subtopics(topic_id);
CREATE INDEX idx_subtopics_created_by ON public.subtopics(created_by);

CREATE TRIGGER subtopics_set_updated_at
  BEFORE UPDATE ON public.subtopics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.exam_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL UNIQUE REFERENCES public.exams(id) ON DELETE CASCADE,
  pack_key text,
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  default_marks numeric(6,2) NOT NULL DEFAULT 1.00,
  default_negative_marks numeric(6,2) NOT NULL DEFAULT 0.25,
  passing_percent numeric(5,2) NOT NULL DEFAULT 35.00,
  supported_question_types text[] NOT NULL DEFAULT '{single_mcq,multi_mcq,numeric,statement_mcq}',
  sectional_timing_enabled boolean NOT NULL DEFAULT false,
  allow_section_switch boolean NOT NULL DEFAULT true,
  navigation_mode text NOT NULL DEFAULT 'free' CHECK (navigation_mode IN ('free', 'sequential_section')),
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_exam_configs_updated_by ON public.exam_configs(updated_by);

CREATE TRIGGER exam_configs_set_updated_at
  BEFORE UPDATE ON public.exam_configs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.exam_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_config_id uuid NOT NULL REFERENCES public.exam_configs(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  key text NOT NULL,
  name_en text NOT NULL,
  name_hi text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  question_count integer NOT NULL DEFAULT 25 CHECK (question_count > 0),
  duration_minutes integer,
  marks_per_question numeric(6,2) NOT NULL DEFAULT 1.00,
  negative_marks numeric(6,2) NOT NULL DEFAULT 0.25,
  cutoff_percent numeric(5,2),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exam_config_id, key)
);

CREATE INDEX idx_exam_sections_config_id ON public.exam_sections(exam_config_id);
CREATE INDEX idx_exam_sections_subject_id ON public.exam_sections(subject_id);

CREATE TRIGGER exam_sections_set_updated_at
  BEFORE UPDATE ON public.exam_sections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Link profiles target_category_id & target_exam_id
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_target_category_fk FOREIGN KEY (target_category_id) REFERENCES public.categories(id) ON DELETE SET NULL,
  ADD CONSTRAINT profiles_target_exam_fk FOREIGN KEY (target_exam_id) REFERENCES public.exams(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- Enable RLS on all taxonomy tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subcategories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subtopics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_sections ENABLE ROW LEVEL SECURITY;

-- Public/authenticated read for active taxonomy; content admin write
CREATE POLICY categories_select ON public.categories FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.has_admin_scope('content'));
CREATE POLICY categories_insert ON public.categories FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY categories_update ON public.categories FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY categories_delete ON public.categories FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

CREATE POLICY subcategories_select ON public.subcategories FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.has_admin_scope('content'));
CREATE POLICY subcategories_insert ON public.subcategories FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY subcategories_update ON public.subcategories FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY subcategories_delete ON public.subcategories FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

CREATE POLICY exams_select ON public.exams FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.has_admin_scope('content'));
CREATE POLICY exams_insert ON public.exams FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY exams_update ON public.exams FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY exams_delete ON public.exams FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

CREATE POLICY subjects_select ON public.subjects FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.has_admin_scope('content'));
CREATE POLICY subjects_insert ON public.subjects FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY subjects_update ON public.subjects FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY subjects_delete ON public.subjects FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

CREATE POLICY chapters_select ON public.chapters FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.has_admin_scope('content'));
CREATE POLICY chapters_insert ON public.chapters FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY chapters_update ON public.chapters FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY chapters_delete ON public.chapters FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

CREATE POLICY topics_select ON public.topics FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.has_admin_scope('content'));
CREATE POLICY topics_insert ON public.topics FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY topics_update ON public.topics FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY topics_delete ON public.topics FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

CREATE POLICY subtopics_select ON public.subtopics FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.has_admin_scope('content'));
CREATE POLICY subtopics_insert ON public.subtopics FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY subtopics_update ON public.subtopics FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY subtopics_delete ON public.subtopics FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

CREATE POLICY exam_configs_select ON public.exam_configs FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY exam_configs_insert ON public.exam_configs FOR INSERT TO authenticated WITH CHECK (public.is_super_admin() OR public.has_admin_scope('content'));
CREATE POLICY exam_configs_update ON public.exam_configs FOR UPDATE TO authenticated USING (public.is_super_admin() OR public.has_admin_scope('content')) WITH CHECK (public.is_super_admin() OR public.has_admin_scope('content'));
CREATE POLICY exam_configs_delete ON public.exam_configs FOR DELETE TO authenticated USING (public.is_super_admin());

CREATE POLICY exam_sections_select ON public.exam_sections FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY exam_sections_insert ON public.exam_sections FOR INSERT TO authenticated WITH CHECK (public.is_super_admin() OR public.has_admin_scope('content'));
CREATE POLICY exam_sections_update ON public.exam_sections FOR UPDATE TO authenticated USING (public.is_super_admin() OR public.has_admin_scope('content')) WITH CHECK (public.is_super_admin() OR public.has_admin_scope('content'));
CREATE POLICY exam_sections_delete ON public.exam_sections FOR DELETE TO authenticated USING (public.is_super_admin());
