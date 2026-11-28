-- Quizom Phase 1 - Migration 000003: Question bank, versions, options, isolated answer keys & solutions
-- Rollback note: Drop question_quality, question_reports, question_sources, question_tags, tags, solutions, question_answer_keys, question_options, question_versions, questions.

CREATE TABLE public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid REFERENCES public.exams(id) ON DELETE SET NULL,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  chapter_id uuid REFERENCES public.chapters(id) ON DELETE SET NULL,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  subtopic_id uuid REFERENCES public.subtopics(id) ON DELETE SET NULL,
  difficulty text NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  question_type text NOT NULL DEFAULT 'single_mcq' CHECK (question_type IN ('single_mcq', 'multi_mcq', 'numeric', 'statement_mcq')),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')),
  current_version integer NOT NULL DEFAULT 1,
  is_pyq boolean NOT NULL DEFAULT false,
  pyq_year integer CHECK (pyq_year IS NULL OR pyq_year BETWEEN 1950 AND 2100),
  pyq_source text,
  marks numeric(6,2) NOT NULL DEFAULT 1.00,
  negative_marks numeric(6,2) NOT NULL DEFAULT 0.25,
  review_note text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_questions_exam_id ON public.questions(exam_id);
CREATE INDEX idx_questions_subject_id ON public.questions(subject_id);
CREATE INDEX idx_questions_chapter_id ON public.questions(chapter_id);
CREATE INDEX idx_questions_topic_id ON public.questions(topic_id);
CREATE INDEX idx_questions_subtopic_id ON public.questions(subtopic_id);
CREATE INDEX idx_questions_status ON public.questions(status);
CREATE INDEX idx_questions_created_by ON public.questions(created_by);
CREATE INDEX idx_questions_reviewed_by ON public.questions(reviewed_by);
CREATE INDEX idx_questions_filter ON public.questions(status, exam_id, subject_id, chapter_id, topic_id, difficulty);

CREATE TRIGGER questions_set_updated_at
  BEFORE UPDATE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.question_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  version integer NOT NULL,
  stem_en text NOT NULL,
  stem_hi text,
  statements_en text[],
  statements_hi text[],
  image_path text,
  difficulty text NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  question_type text NOT NULL DEFAULT 'single_mcq' CHECK (question_type IN ('single_mcq', 'multi_mcq', 'numeric', 'statement_mcq')),
  marks numeric(6,2) NOT NULL DEFAULT 1.00,
  negative_marks numeric(6,2) NOT NULL DEFAULT 0.25,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (question_id, version)
);

CREATE INDEX idx_question_versions_question_id ON public.question_versions(question_id);
CREATE INDEX idx_question_versions_created_by ON public.question_versions(created_by);

CREATE TABLE public.question_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_version_id uuid NOT NULL REFERENCES public.question_versions(id) ON DELETE CASCADE,
  option_index integer NOT NULL CHECK (option_index >= 0),
  label_en text NOT NULL,
  label_hi text,
  image_path text,
  UNIQUE (question_version_id, option_index)
);

CREATE INDEX idx_question_options_qv_id ON public.question_options(question_version_id);

-- Isolated answer keys table: NEVER directly readable by students or anon
CREATE TABLE public.question_answer_keys (
  question_version_id uuid PRIMARY KEY REFERENCES public.question_versions(id) ON DELETE CASCADE,
  correct_indexes integer[] NOT NULL DEFAULT '{}',
  numeric_answer numeric(18,6),
  numeric_tolerance numeric(12,6) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER question_answer_keys_set_updated_at
  BEFORE UPDATE ON public.question_answer_keys
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Isolated solutions table: NEVER directly readable by students before answering/finalizing
CREATE TABLE public.solutions (
  question_version_id uuid PRIMARY KEY REFERENCES public.question_versions(id) ON DELETE CASCADE,
  explanation_en text,
  explanation_hi text,
  solution_en text,
  solution_hi text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER solutions_set_updated_at
  BEFORE UPDATE ON public.solutions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.question_tags (
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, tag_id)
);

CREATE INDEX idx_question_tags_tag_id ON public.question_tags(tag_id);

CREATE TABLE public.question_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  source_name text NOT NULL,
  licence text,
  source_url text,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_question_sources_question_id ON public.question_sources(question_id);
CREATE INDEX idx_question_sources_created_by ON public.question_sources(created_by);

CREATE TABLE public.question_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'REVIEWED', 'RESOLVED', 'DISMISSED')),
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_question_reports_question_id ON public.question_reports(question_id);
CREATE INDEX idx_question_reports_user_id ON public.question_reports(user_id);
CREATE INDEX idx_question_reports_resolved_by ON public.question_reports(resolved_by);

CREATE TRIGGER question_reports_set_updated_at
  BEFORE UPDATE ON public.question_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.question_quality (
  question_id uuid PRIMARY KEY REFERENCES public.questions(id) ON DELETE CASCADE,
  attempts_count integer NOT NULL DEFAULT 0,
  correct_count integer NOT NULL DEFAULT 0,
  observed_accuracy numeric(5,2),
  report_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Enable RLS and define policies (no answer-key or unpublished leakage)
-- ---------------------------------------------------------------------------
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_answer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.solutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_quality ENABLE ROW LEVEL SECURITY;

-- questions: active authenticated students read PUBLISHED only; content/review admins read all
CREATE POLICY questions_select ON public.questions FOR SELECT TO authenticated
  USING (
    (status = 'PUBLISHED' AND public.is_active_user())
    OR public.has_admin_scope('content')
    OR public.has_admin_scope('review')
  );
CREATE POLICY questions_insert ON public.questions FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY questions_update ON public.questions FOR UPDATE TO authenticated
  USING (public.has_admin_scope('content') OR public.has_admin_scope('review'))
  WITH CHECK (public.has_admin_scope('content') OR public.has_admin_scope('review'));
CREATE POLICY questions_delete ON public.questions FOR DELETE TO authenticated
  USING (public.is_super_admin());

-- question_versions: readable only if parent question is PUBLISHED (or content/review admin)
CREATE POLICY question_versions_select ON public.question_versions FOR SELECT TO authenticated
  USING (
    public.has_admin_scope('content')
    OR public.has_admin_scope('review')
    OR (
      public.is_active_user() AND EXISTS (
        SELECT 1 FROM public.questions q
        WHERE q.id = question_versions.question_id AND q.status = 'PUBLISHED'
      )
    )
  );
CREATE POLICY question_versions_insert ON public.question_versions FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY question_versions_update ON public.question_versions FOR UPDATE TO authenticated
  USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY question_versions_delete ON public.question_versions FOR DELETE TO authenticated
  USING (public.is_super_admin());

-- question_options: readable only if parent question is PUBLISHED (or content/review admin)
CREATE POLICY question_options_select ON public.question_options FOR SELECT TO authenticated
  USING (
    public.has_admin_scope('content')
    OR public.has_admin_scope('review')
    OR (
      public.is_active_user() AND EXISTS (
        SELECT 1
        FROM public.question_versions qv
        JOIN public.questions q ON q.id = qv.question_id
        WHERE qv.id = question_options.question_version_id AND q.status = 'PUBLISHED'
      )
    )
  );
CREATE POLICY question_options_insert ON public.question_options FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY question_options_update ON public.question_options FOR UPDATE TO authenticated
  USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY question_options_delete ON public.question_options FOR DELETE TO authenticated
  USING (public.is_super_admin());

-- question_answer_keys: STRICT LOCKOUT from students & anon; only content/review admins & SECURITY DEFINER RPCs
CREATE POLICY question_answer_keys_select ON public.question_answer_keys FOR SELECT TO authenticated
  USING (public.has_admin_scope('content') OR public.has_admin_scope('review'));
CREATE POLICY question_answer_keys_insert ON public.question_answer_keys FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY question_answer_keys_update ON public.question_answer_keys FOR UPDATE TO authenticated
  USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY question_answer_keys_delete ON public.question_answer_keys FOR DELETE TO authenticated
  USING (public.is_super_admin());

-- solutions: STRICT LOCKOUT from direct student read; released via RPC after answering or finalizing
CREATE POLICY solutions_select ON public.solutions FOR SELECT TO authenticated
  USING (public.has_admin_scope('content') OR public.has_admin_scope('review'));
CREATE POLICY solutions_insert ON public.solutions FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY solutions_update ON public.solutions FOR UPDATE TO authenticated
  USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY solutions_delete ON public.solutions FOR DELETE TO authenticated
  USING (public.is_super_admin());

-- tags & question_tags
CREATE POLICY tags_select ON public.tags FOR SELECT TO authenticated USING (public.is_active_user());
CREATE POLICY tags_insert ON public.tags FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY tags_update ON public.tags FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY tags_delete ON public.tags FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

CREATE POLICY question_tags_select ON public.question_tags FOR SELECT TO authenticated USING (public.is_active_user());
CREATE POLICY question_tags_insert ON public.question_tags FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY question_tags_delete ON public.question_tags FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

-- question_sources: admins only (copyright / provenance)
CREATE POLICY question_sources_select ON public.question_sources FOR SELECT TO authenticated
  USING (public.has_admin_scope('content') OR public.has_admin_scope('review'));
CREATE POLICY question_sources_insert ON public.question_sources FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY question_sources_update ON public.question_sources FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY question_sources_delete ON public.question_sources FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

-- question_reports: own reports or moderation/content admin
CREATE POLICY question_reports_select ON public.question_reports FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.has_admin_scope('moderation') OR public.has_admin_scope('content'));
CREATE POLICY question_reports_insert ON public.question_reports FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_active_user());
CREATE POLICY question_reports_update ON public.question_reports FOR UPDATE TO authenticated
  USING (public.has_admin_scope('moderation') OR public.has_admin_scope('content'))
  WITH CHECK (public.has_admin_scope('moderation') OR public.has_admin_scope('content'));

-- question_quality: admins only
CREATE POLICY question_quality_select ON public.question_quality FOR SELECT TO authenticated
  USING (public.has_admin_scope('content') OR public.has_admin_scope('analytics'));
CREATE POLICY question_quality_insert ON public.question_quality FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY question_quality_update ON public.question_quality FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
