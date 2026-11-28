-- Quizom Phase 1 - Migration 000004: Tests, attempts, write-once snapshots/results, practice, mistakes, bookmarks
-- Rollback note: Drop revision_items, topic_mastery, bookmarks, mistakes, mistake_reasons, practice_sessions, attempt_results, attempt_snapshots, attempt_answers, attempts, test_questions, test_sections, tests.

CREATE TABLE public.tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid REFERENCES public.exams(id) ON DELETE SET NULL,
  title_en text NOT NULL,
  title_hi text,
  description_en text,
  description_hi text,
  instructions_en text,
  instructions_hi text,
  test_type text NOT NULL DEFAULT 'mock' CHECK (test_type IN ('mock', 'sectional', 'pyq', 'custom')),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')),
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  total_marks numeric(8,2) NOT NULL DEFAULT 0,
  passing_percent numeric(5,2) NOT NULL DEFAULT 35.00,
  sectional_timing_enabled boolean NOT NULL DEFAULT false,
  allow_section_switch boolean NOT NULL DEFAULT true,
  is_free boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_tests_exam_id ON public.tests(exam_id);
CREATE INDEX idx_tests_status ON public.tests(status);
CREATE INDEX idx_tests_created_by ON public.tests(created_by);
CREATE INDEX idx_tests_reviewed_by ON public.tests(reviewed_by);

CREATE TRIGGER tests_set_updated_at
  BEFORE UPDATE ON public.tests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.test_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id uuid NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  title_en text NOT NULL,
  title_hi text,
  sort_order integer NOT NULL DEFAULT 0,
  duration_minutes integer,
  marks_per_question numeric(6,2) NOT NULL DEFAULT 1.00,
  negative_marks numeric(6,2) NOT NULL DEFAULT 0.25
);

CREATE INDEX idx_test_sections_test_id ON public.test_sections(test_id);
CREATE INDEX idx_test_sections_subject_id ON public.test_sections(subject_id);

CREATE TABLE public.test_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id uuid NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  test_section_id uuid NOT NULL REFERENCES public.test_sections(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  question_version_id uuid NOT NULL REFERENCES public.question_versions(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  marks numeric(6,2) NOT NULL DEFAULT 1.00,
  negative_marks numeric(6,2) NOT NULL DEFAULT 0.25,
  UNIQUE (test_id, question_id)
);

CREATE INDEX idx_test_questions_test_id ON public.test_questions(test_id);
CREATE INDEX idx_test_questions_section_id ON public.test_questions(test_section_id);
CREATE INDEX idx_test_questions_question_id ON public.test_questions(question_id);
CREATE INDEX idx_test_questions_qv_id ON public.test_questions(question_version_id);

-- ---------------------------------------------------------------------------
-- Attempts, Answers, Immutable Snapshots & Results
-- ---------------------------------------------------------------------------
CREATE TABLE public.attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  test_id uuid REFERENCES public.tests(id) ON DELETE SET NULL,
  mode text NOT NULL DEFAULT 'cbt' CHECK (mode IN ('cbt', 'practice_test', 'practice_learning')),
  status text NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'IN_PROGRESS', 'SUBMITTED', 'FINALIZED', 'EXPIRED_AUTO_SUBMITTED')),
  idempotency_key text,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  submitted_at timestamptz,
  finalized_at timestamptz,
  duration_seconds integer NOT NULL DEFAULT 0,
  attempt_version integer NOT NULL DEFAULT 1,
  config_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);

CREATE INDEX idx_attempts_user_id ON public.attempts(user_id);
CREATE INDEX idx_attempts_test_id ON public.attempts(test_id);
CREATE INDEX idx_attempts_status ON public.attempts(status);

CREATE TRIGGER attempts_set_updated_at
  BEFORE UPDATE ON public.attempts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.attempt_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  question_version_id uuid NOT NULL REFERENCES public.question_versions(id) ON DELETE RESTRICT,
  test_section_id uuid REFERENCES public.test_sections(id) ON DELETE SET NULL,
  selected_indexes integer[] NOT NULL DEFAULT '{}',
  numeric_answer numeric(18,6),
  is_marked boolean NOT NULL DEFAULT false,
  is_visited boolean NOT NULL DEFAULT false,
  time_spent_ms integer NOT NULL DEFAULT 0,
  answer_version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, question_id)
);

CREATE INDEX idx_attempt_answers_attempt_id ON public.attempt_answers(attempt_id);
CREATE INDEX idx_attempt_answers_question_id ON public.attempt_answers(question_id);
CREATE INDEX idx_attempt_answers_qv_id ON public.attempt_answers(question_version_id);
CREATE INDEX idx_attempt_answers_section_id ON public.attempt_answers(test_section_id);

CREATE TABLE public.attempt_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL UNIQUE REFERENCES public.attempts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  snapshot_data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_attempt_snapshots_user_id ON public.attempt_snapshots(user_id);

CREATE TRIGGER attempt_snapshots_write_once
  BEFORE UPDATE OR DELETE ON public.attempt_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.deny_mutation();

CREATE TABLE public.attempt_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL UNIQUE REFERENCES public.attempts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  test_id uuid REFERENCES public.tests(id) ON DELETE SET NULL,
  score numeric(10,2) NOT NULL DEFAULT 0,
  max_score numeric(10,2) NOT NULL DEFAULT 0,
  correct_count integer NOT NULL DEFAULT 0,
  wrong_count integer NOT NULL DEFAULT 0,
  unattempted_count integer NOT NULL DEFAULT 0,
  total_questions integer NOT NULL DEFAULT 0,
  accuracy_percent numeric(5,2) NOT NULL DEFAULT 0,
  negative_marks_total numeric(10,2) NOT NULL DEFAULT 0,
  time_taken_seconds integer NOT NULL DEFAULT 0,
  passed boolean NOT NULL DEFAULT false,
  section_breakdown jsonb NOT NULL DEFAULT '[]'::jsonb,
  topic_breakdown jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_attempt_results_user_id ON public.attempt_results(user_id);
CREATE INDEX idx_attempt_results_test_id ON public.attempt_results(test_id);

CREATE TRIGGER attempt_results_write_once
  BEFORE UPDATE OR DELETE ON public.attempt_results
  FOR EACH ROW EXECUTE FUNCTION public.deny_mutation();

-- ---------------------------------------------------------------------------
-- Practice Sessions, Mistakes, Bookmarks, Topic Mastery, Revision Items
-- ---------------------------------------------------------------------------
CREATE TABLE public.practice_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('topic', 'chapter', 'subject', 'exam', 'custom', 'pyq', 'mistake', 'retest')),
  feedback_mode text NOT NULL DEFAULT 'learning' CHECK (feedback_mode IN ('learning', 'test')),
  exam_id uuid REFERENCES public.exams(id) ON DELETE SET NULL,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  chapter_id uuid REFERENCES public.chapters(id) ON DELETE SET NULL,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  difficulty text,
  question_ids uuid[] NOT NULL DEFAULT '{}',
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  score numeric(10,2) NOT NULL DEFAULT 0,
  total_questions integer NOT NULL DEFAULT 0,
  correct_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_practice_sessions_user_id ON public.practice_sessions(user_id);
CREATE INDEX idx_practice_sessions_exam_id ON public.practice_sessions(exam_id);
CREATE INDEX idx_practice_sessions_subject_id ON public.practice_sessions(subject_id);
CREATE INDEX idx_practice_sessions_chapter_id ON public.practice_sessions(chapter_id);
CREATE INDEX idx_practice_sessions_topic_id ON public.practice_sessions(topic_id);

CREATE TRIGGER practice_sessions_set_updated_at
  BEFORE UPDATE ON public.practice_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.mistake_reasons (
  key text PRIMARY KEY,
  label_en text NOT NULL,
  label_hi text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);

INSERT INTO public.mistake_reasons (key, label_en, label_hi, sort_order) VALUES
  ('concept_gap', 'Concept gap', 'अवधारणा की कमी', 1),
  ('calculation_error', 'Calculation error', 'गणना की त्रुटि', 2),
  ('silly_mistake', 'Silly mistake', 'लापरवाही की गलती', 3),
  ('misread', 'Misread question', 'प्रश्न गलत पढ़ा', 4),
  ('time_pressure', 'Time pressure', 'समय का दबाव', 5),
  ('formula_error', 'Formula error', 'सूत्र की त्रुटि', 6);

CREATE TABLE public.mistakes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  question_version_id uuid REFERENCES public.question_versions(id) ON DELETE SET NULL,
  attempt_id uuid REFERENCES public.attempts(id) ON DELETE SET NULL,
  chosen_indexes integer[] NOT NULL DEFAULT '{}',
  chosen_numeric numeric(18,6),
  reason_key text REFERENCES public.mistake_reasons(key) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'MASTERED', 'ARCHIVED')),
  times_missed integer NOT NULL DEFAULT 1,
  last_missed_at timestamptz NOT NULL DEFAULT now(),
  mastered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, question_id)
);

CREATE INDEX idx_mistakes_user_id ON public.mistakes(user_id);
CREATE INDEX idx_mistakes_question_id ON public.mistakes(question_id);
CREATE INDEX idx_mistakes_qv_id ON public.mistakes(question_version_id);
CREATE INDEX idx_mistakes_attempt_id ON public.mistakes(attempt_id);
CREATE INDEX idx_mistakes_reason_key ON public.mistakes(reason_key);

CREATE TRIGGER mistakes_set_updated_at
  BEFORE UPDATE ON public.mistakes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type text NOT NULL DEFAULT 'question' CHECK (target_type IN ('question')),
  target_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, target_type, target_id)
);

CREATE INDEX idx_bookmarks_user_id ON public.bookmarks(user_id);

CREATE TABLE public.topic_mastery (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  attempts_count integer NOT NULL DEFAULT 0,
  correct_count integer NOT NULL DEFAULT 0,
  accuracy_percent numeric(5,2) NOT NULL DEFAULT 0,
  avg_time_ms integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, topic_id)
);

CREATE INDEX idx_topic_mastery_user_id ON public.topic_mastery(user_id);
CREATE INDEX idx_topic_mastery_topic_id ON public.topic_mastery(topic_id);

CREATE TABLE public.revision_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  due_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'DUE' CHECK (status IN ('DUE', 'DONE')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, question_id)
);

CREATE INDEX idx_revision_items_user_id ON public.revision_items(user_id);
CREATE INDEX idx_revision_items_question_id ON public.revision_items(question_id);

-- ---------------------------------------------------------------------------
-- Enable RLS and define policies (server-authoritative scoring/attempts)
-- ---------------------------------------------------------------------------
ALTER TABLE public.tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mistake_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mistakes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topic_mastery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revision_items ENABLE ROW LEVEL SECURITY;

-- tests, test_sections, test_questions: PUBLISHED for active students, all for content/review admin
CREATE POLICY tests_select ON public.tests FOR SELECT TO authenticated
  USING ((status = 'PUBLISHED' AND public.is_active_user()) OR public.has_admin_scope('content') OR public.has_admin_scope('review'));
CREATE POLICY tests_insert ON public.tests FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY tests_update ON public.tests FOR UPDATE TO authenticated
  USING (public.has_admin_scope('content') OR public.has_admin_scope('review'))
  WITH CHECK (public.has_admin_scope('content') OR public.has_admin_scope('review'));
CREATE POLICY tests_delete ON public.tests FOR DELETE TO authenticated USING (public.is_super_admin());

CREATE POLICY test_sections_select ON public.test_sections FOR SELECT TO authenticated
  USING (
    public.has_admin_scope('content') OR public.has_admin_scope('review')
    OR (public.is_active_user() AND EXISTS (SELECT 1 FROM public.tests t WHERE t.id = test_sections.test_id AND t.status = 'PUBLISHED'))
  );
CREATE POLICY test_sections_insert ON public.test_sections FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY test_sections_update ON public.test_sections FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY test_sections_delete ON public.test_sections FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

CREATE POLICY test_questions_select ON public.test_questions FOR SELECT TO authenticated
  USING (
    public.has_admin_scope('content') OR public.has_admin_scope('review')
    OR (public.is_active_user() AND EXISTS (SELECT 1 FROM public.tests t WHERE t.id = test_questions.test_id AND t.status = 'PUBLISHED'))
  );
CREATE POLICY test_questions_insert ON public.test_questions FOR INSERT TO authenticated WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY test_questions_update ON public.test_questions FOR UPDATE TO authenticated USING (public.has_admin_scope('content')) WITH CHECK (public.has_admin_scope('content'));
CREATE POLICY test_questions_delete ON public.test_questions FOR DELETE TO authenticated USING (public.has_admin_scope('content'));

-- attempts & attempt_answers: students read own; writes go through SECURITY DEFINER RPCs (deny direct client insert/update so server clock/scores cannot be forged)
CREATE POLICY attempts_select ON public.attempts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.has_admin_scope('analytics'));
CREATE POLICY attempts_deny_insert ON public.attempts FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY attempts_deny_update ON public.attempts FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY attempt_answers_select ON public.attempt_answers FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.attempts a WHERE a.id = attempt_answers.attempt_id AND a.user_id = (SELECT auth.uid())));
CREATE POLICY attempt_answers_deny_insert ON public.attempt_answers FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY attempt_answers_deny_update ON public.attempt_answers FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

-- attempt_snapshots & attempt_results: read own only after finalized; writes via RPC only
CREATE POLICY attempt_snapshots_select ON public.attempt_snapshots FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_super_admin());
CREATE POLICY attempt_snapshots_deny_insert ON public.attempt_snapshots FOR INSERT TO authenticated WITH CHECK (false);

CREATE POLICY attempt_results_select ON public.attempt_results FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.has_admin_scope('analytics'));
CREATE POLICY attempt_results_deny_insert ON public.attempt_results FOR INSERT TO authenticated WITH CHECK (false);

-- practice_sessions: own only; writes via RPC (deny direct score tampering)
CREATE POLICY practice_sessions_select ON public.practice_sessions FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.has_admin_scope('analytics'));
CREATE POLICY practice_sessions_deny_insert ON public.practice_sessions FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY practice_sessions_deny_update ON public.practice_sessions FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

-- mistake_reasons: readable by all authenticated
CREATE POLICY mistake_reasons_select ON public.mistake_reasons FOR SELECT TO authenticated USING (true);
CREATE POLICY mistake_reasons_write ON public.mistake_reasons FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY mistake_reasons_update ON public.mistake_reasons FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- mistakes, bookmarks, topic_mastery, revision_items: own data
CREATE POLICY mistakes_select ON public.mistakes FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY mistakes_update ON public.mistakes FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_active_user())
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_active_user());
CREATE POLICY mistakes_delete ON public.mistakes FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY bookmarks_select ON public.bookmarks FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY bookmarks_insert ON public.bookmarks FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_active_user());
CREATE POLICY bookmarks_delete ON public.bookmarks FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY topic_mastery_select ON public.topic_mastery FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.has_admin_scope('analytics'));

CREATE POLICY revision_items_select ON public.revision_items FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY revision_items_update ON public.revision_items FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_active_user())
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_active_user());
