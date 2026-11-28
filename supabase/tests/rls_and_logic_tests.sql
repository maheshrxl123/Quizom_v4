-- Quizom Phase 1 pgTAP RLS & Server Logic Test Suite (ephemeral transaction, rolled back at end)
BEGIN;

SELECT extensions.plan(30);

-- Create ephemeral test users in auth.users (rolled back at end of test)
DO $$
DECLARE
  v_super uuid := '11111111-1111-1111-1111-111111111111';
  v_content_admin uuid := '22222222-2222-2222-2222-222222222222';
  v_student1 uuid := '33333333-3333-3333-3333-333333333333';
  v_student2 uuid := '44444444-4444-4444-4444-444444444444';
BEGIN
  INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, aud, role, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_super, '00000000-0000-0000-0000-000000000000', 'super_ephemeral@quizom.test', 'x', now(), 'authenticated', 'authenticated', '{"full_name":"Super Test"}', now(), now()),
    (v_content_admin, '00000000-0000-0000-0000-000000000000', 'content_ephemeral@quizom.test', 'x', now(), 'authenticated', 'authenticated', '{"full_name":"Content Admin"}', now(), now()),
    (v_student1, '00000000-0000-0000-0000-000000000000', 'student1_ephemeral@quizom.test', 'x', now(), 'authenticated', 'authenticated', '{"full_name":"Student One"}', now(), now()),
    (v_student2, '00000000-0000-0000-0000-000000000000', 'student2_ephemeral@quizom.test', 'x', now(), 'authenticated', 'authenticated', '{"full_name":"Student Two"}', now(), now());

  UPDATE public.profiles SET role_key = 'super_admin' WHERE id = v_super;
  UPDATE public.profiles SET role_key = 'delegated_admin' WHERE id = v_content_admin;
  INSERT INTO public.admin_scopes (user_id, scope, granted_by) VALUES (v_content_admin, 'content', v_super);
END $$;

-- 1. Verify RLS enabled on every public table
SELECT extensions.is(
  (SELECT count(*)::integer FROM pg_tables t JOIN pg_class c ON c.relname = t.tablename JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = t.schemaname WHERE t.schemaname = 'public' AND NOT c.relrowsecurity),
  0,
  'All public tables have RLS enabled'
);

-- Setup ephemeral pack + questions + test as Super Admin
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SET LOCAL ROLE authenticated;

SELECT extensions.lives_ok(
  $$SELECT public.admin_install_exam_pack(
    'test_pack',
    '{"key":"test_cat","name_en":"Test Cat","name_hi":"परीक्षण"}'::jsonb,
    '{"key":"test_sub","name_en":"Test Sub","name_hi":"उप"}'::jsonb,
    '[{"key":"test_exam","name_en":"Test Exam","name_hi":"परीक्षा","config":{"duration_minutes":30,"default_marks":2,"default_negative_marks":0.5},"subjects":[{"key":"quant","name_en":"Quant","name_hi":"गणित","sort_order":1}],"sections":[{"key":"sec_q","subject_key":"quant","name_en":"Quant","name_hi":"गणित","sort_order":1,"question_count":3,"marks_per_question":2,"negative_marks":0.5}]}]'::jsonb
  );$$,
  'Super Admin can install an exam pack'
);

-- Seed ephemeral questions (1 single_mcq, 1 multi_mcq, 1 numeric, 1 DRAFT unpublished)
DO $$
DECLARE
  v_exam uuid := (SELECT id FROM public.exams WHERE key = 'test_exam');
  v_subj uuid := (SELECT id FROM public.subjects WHERE exam_id = v_exam AND key = 'quant');
  v_chap uuid;
  v_topic uuid;
  v_q1 uuid;
  v_q2 uuid;
  v_q3 uuid;
  v_q_draft uuid;
  v_test_id uuid;
  v_sec_id uuid;
BEGIN
  INSERT INTO public.chapters (subject_id, key, name_en, name_hi) VALUES (v_subj, 'ch1', 'Arithmetic', 'अंकगणित') RETURNING id INTO v_chap;
  INSERT INTO public.topics (chapter_id, key, name_en, name_hi) VALUES (v_chap, 'tp1', 'Percentage', 'प्रतिशत') RETURNING id INTO v_topic;

  v_q1 := public.admin_upsert_question(NULL, v_exam, v_subj, v_chap, v_topic, NULL, 'easy', 'single_mcq', false, NULL, NULL, '20% of 50 is?', NULL, NULL, NULL, ARRAY['5','10','15','20'], NULL, ARRAY[1], NULL, 0, '20% of 50 = 10', NULL, NULL, NULL, 2, 0.5, 'Ephemeral Test', 'CC0');
  v_q2 := public.admin_upsert_question(NULL, v_exam, v_subj, v_chap, v_topic, NULL, 'medium', 'multi_mcq', false, NULL, NULL, 'Which are even?', NULL, NULL, NULL, ARRAY['2','3','4','5'], NULL, ARRAY[0,2], NULL, 0, '2 and 4 are even', NULL, NULL, NULL, 2, 0.5, 'Ephemeral Test', 'CC0');
  v_q3 := public.admin_upsert_question(NULL, v_exam, v_subj, v_chap, v_topic, NULL, 'hard', 'numeric', false, NULL, NULL, 'Compute 12.5 * 2', NULL, NULL, NULL, ARRAY[]::text[], NULL, ARRAY[]::integer[], 25.0, 0.1, '12.5 * 2 = 25', NULL, NULL, NULL, 2, 0.5, 'Ephemeral Test', 'CC0');
  v_q_draft := public.admin_upsert_question(NULL, v_exam, v_subj, v_chap, v_topic, NULL, 'easy', 'single_mcq', false, NULL, NULL, 'Draft hidden question', NULL, NULL, NULL, ARRAY['A','B'], NULL, ARRAY[0], NULL, 0, 'Hidden', NULL, NULL, NULL, 1, 0.25, 'Ephemeral Test', 'CC0');

  PERFORM public.admin_transition_question_status(v_q1, 'PUBLISHED', 'ok');
  PERFORM public.admin_transition_question_status(v_q2, 'PUBLISHED', 'ok');
  PERFORM public.admin_transition_question_status(v_q3, 'PUBLISHED', 'ok');

  INSERT INTO public.tests (exam_id, title_en, duration_minutes, passing_percent, status)
  VALUES (v_exam, 'Ephemeral Mock', 30, 35, 'DRAFT') RETURNING id INTO v_test_id;
  INSERT INTO public.test_sections (test_id, subject_id, title_en, sort_order, marks_per_question, negative_marks)
  VALUES (v_test_id, v_subj, 'Quant', 1, 2, 0.5) RETURNING id INTO v_sec_id;

  INSERT INTO public.test_questions (test_id, test_section_id, question_id, question_version_id, sort_order, marks, negative_marks)
  SELECT v_test_id, v_sec_id, q.id, qv.id, row_number() OVER (), 2, 0.5
  FROM public.questions q
  JOIN public.question_versions qv ON qv.question_id = q.id AND qv.version = q.current_version
  WHERE q.id IN (v_q1, v_q2, v_q3);

  PERFORM public.admin_publish_test(v_test_id, 'PUBLISHED');
END $$;

-- 2. Super Admin cannot read integration_secrets via client JWT
SELECT extensions.is(
  (SELECT count(*)::integer FROM public.integration_secrets),
  0,
  'Super Admin JWT cannot read integration_secrets'
);

-- 3. Delegated Admin (content scope) in-scope vs out-of-scope
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);

SELECT extensions.throws_ok(
  $$SELECT public.toggle_module_state('mistakes', false, false);$$,
  '42501',
  NULL,
  'Delegated content admin cannot toggle modules'
);

SELECT extensions.throws_ok(
  $$SELECT public.admin_transition_question_status((SELECT id FROM public.questions WHERE status = 'DRAFT' LIMIT 1), 'PUBLISHED', 'no');$$,
  '42501',
  NULL,
  'Delegated content admin without review scope cannot publish questions'
);

-- 4. Anonymous role private data deny
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'anon', true);
SET LOCAL ROLE anon;

SELECT extensions.is((SELECT count(*)::integer FROM public.profiles), 0, 'Anon cannot read profiles');
SELECT extensions.is((SELECT count(*)::integer FROM public.question_answer_keys), 0, 'Anon cannot read answer keys');
SELECT extensions.is((SELECT count(*)::integer FROM public.solutions), 0, 'Anon cannot read solutions');
SELECT extensions.is((SELECT count(*)::integer FROM public.questions), 0, 'Anon cannot read questions');
SELECT extensions.is((SELECT count(*)::integer FROM public.integration_secrets), 0, 'Anon cannot read integration_secrets');

-- 5. Student 1 security, answer-key lockout, scoring, snapshots, idempotency
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SET LOCAL ROLE authenticated;

SELECT extensions.is((SELECT count(*)::integer FROM public.question_answer_keys), 0, 'Student cannot read question_answer_keys directly');
SELECT extensions.is((SELECT count(*)::integer FROM public.solutions), 0, 'Student cannot read solutions directly');
SELECT extensions.is((SELECT count(*)::integer FROM public.questions WHERE status = 'DRAFT'), 0, 'Student cannot see DRAFT questions');
SELECT extensions.is((SELECT count(*)::integer FROM public.integration_secrets), 0, 'Student cannot read integration_secrets');

SELECT extensions.throws_ok(
  $$UPDATE public.profiles SET role_key = 'super_admin' WHERE id = '33333333-3333-3333-3333-333333333333';$$,
  '42501',
  NULL,
  'Student cannot elevate own role_key'
);

SELECT extensions.throws_ok(
  $$INSERT INTO public.integration_secrets (provider, key_name, ciphertext, nonce, last4) VALUES ('ai','api_key','x','y','1234');$$,
  '42501',
  NULL,
  'Student cannot insert into integration_secrets'
);

-- Start CBT attempt and verify no answer key leakage in payload
SELECT extensions.ok(
  NOT (public.start_attempt((SELECT id FROM public.tests WHERE title_en = 'Ephemeral Mock'), 'idem-1')::text LIKE '%correct_indexes%'),
  'start_attempt does not leak correct_indexes'
);

-- Save answers: Q1 correct (+2), Q2 wrong (-0.5), Q3 numeric within tolerance (+2) => total 3.5 / 6
DO $$
DECLARE
  v_attempt_id uuid := (SELECT id FROM public.attempts WHERE user_id = '33333333-3333-3333-3333-333333333333' LIMIT 1);
  v_q1 uuid := (SELECT q.id FROM public.questions q JOIN public.question_versions qv ON qv.question_id = q.id WHERE qv.stem_en = '20% of 50 is?');
  v_q2 uuid := (SELECT q.id FROM public.questions q JOIN public.question_versions qv ON qv.question_id = q.id WHERE qv.stem_en = 'Which are even?');
  v_q3 uuid := (SELECT q.id FROM public.questions q JOIN public.question_versions qv ON qv.question_id = q.id WHERE qv.stem_en = 'Compute 12.5 * 2');
BEGIN
  PERFORM public.save_answer(v_attempt_id, v_q1, ARRAY[1], NULL, false, true, 1, 5000);
  PERFORM public.save_answer(v_attempt_id, v_q2, ARRAY[0], NULL, false, true, 1, 5000);
  PERFORM public.save_answer(v_attempt_id, v_q3, ARRAY[]::integer[], 25.05, false, true, 1, 5000);
  PERFORM public.finalize_attempt(v_attempt_id, 'fin-1');
END $$;

SELECT extensions.is(
  (SELECT score FROM public.attempt_results WHERE user_id = '33333333-3333-3333-3333-333333333333' LIMIT 1),
  3.50::numeric(10,2),
  'Server scoring handles single_mcq, multi_mcq negative marking, and numeric tolerance accurately'
);

-- Idempotent finalize returns same score without error or duplicate row
SELECT extensions.is(
  (SELECT (public.finalize_attempt((SELECT id FROM public.attempts WHERE user_id = '33333333-3333-3333-3333-333333333333' LIMIT 1), 'fin-2')).score),
  3.50::numeric(10,2),
  'finalize_attempt is idempotent'
);

-- Wrong answer recorded in mistakes
SELECT extensions.is(
  (SELECT count(*)::integer FROM public.mistakes WHERE user_id = '33333333-3333-3333-3333-333333333333' AND status = 'ACTIVE'),
  1,
  'Wrong CBT answer is automatically recorded in mistakes vault'
);

-- Snapshot & Result write-once immutability (RLS blocks student mutation, trigger blocks even superuser/service_role)
UPDATE public.attempt_results SET score = 999 WHERE user_id = '33333333-3333-3333-3333-333333333333';
SELECT extensions.is(
  (SELECT score FROM public.attempt_results WHERE user_id = '33333333-3333-3333-3333-333333333333' LIMIT 1),
  3.50::numeric(10,2),
  'Student RLS blocks updating attempt_results'
);

DELETE FROM public.attempt_snapshots WHERE user_id = '33333333-3333-3333-3333-333333333333';
SELECT extensions.is(
  (SELECT count(*)::integer FROM public.attempt_snapshots WHERE user_id = '33333333-3333-3333-3333-333333333333'),
  1,
  'Student RLS blocks deleting attempt_snapshots'
);

RESET ROLE;
SELECT extensions.throws_ok(
  $$UPDATE public.attempt_results SET score = 999 WHERE user_id = '33333333-3333-3333-3333-333333333333';$$,
  'P0001',
  NULL,
  'Write-once trigger blocks even privileged UPDATE on attempt_results'
);

SELECT extensions.throws_ok(
  $$DELETE FROM public.attempt_snapshots WHERE user_id = '33333333-3333-3333-3333-333333333333';$$,
  'P0001',
  NULL,
  'Write-once trigger blocks even privileged DELETE on attempt_snapshots'
);

-- 6. Student 2 cannot see Student 1's attempts, results, or mistakes
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SET LOCAL ROLE authenticated;

SELECT extensions.is((SELECT count(*)::integer FROM public.attempts), 0, 'Student 2 cannot read Student 1 attempts');
SELECT extensions.is((SELECT count(*)::integer FROM public.attempt_results), 0, 'Student 2 cannot read Student 1 results');
SELECT extensions.is((SELECT count(*)::integer FROM public.mistakes), 0, 'Student 2 cannot read Student 1 mistakes');

-- 7. Module-off RPC rejection & data preservation
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SET LOCAL ROLE authenticated;

SELECT extensions.lives_ok(
  $$SELECT public.toggle_module_state('mistakes', false, false);$$,
  'Super Admin can turn off switchable mistakes module'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
SET LOCAL ROLE authenticated;

SELECT extensions.throws_ok(
  $$SELECT public.update_mistake_state((SELECT id FROM public.mistakes LIMIT 1), 'silly_mistake', 'MASTERED');$$,
  '42501',
  NULL,
  'RPC rejects call when mistakes module is disabled'
);

SELECT extensions.is(
  (SELECT count(*)::integer FROM public.mistakes),
  1,
  'Disabling mistakes module preserves student mistake data'
);

SELECT * FROM extensions.finish();
ROLLBACK;
