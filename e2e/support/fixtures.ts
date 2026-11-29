import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Ephemeral E2E fixtures (PRD 20).
 *
 * Everything created here is disposable and destroyed in `cleanup()`:
 *  - a throwaway Super Admin (used only to author content through the real RPCs)
 *  - a throwaway Exam Pack (category + subcategory + exam + subjects/sections)
 *  - a handful of throwaway questions and one throwaway published test
 *
 * No fixture is ever seeded into a real environment; run only against a local
 * or dedicated staging Supabase. The student account is created through the UI
 * in the spec itself and removed in cleanup.
 */

export interface ContentFixtures {
  examId: string;
  testId: string;
  studentEmail: string;
  cleanup: () => Promise<void>;
}

const unique = () => Math.random().toString(36).slice(2, 10);

export function adminClient(): SupabaseClient {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('E2E requires VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export function anonClient(): SupabaseClient {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('E2E requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function provisionContent(admin: SupabaseClient): Promise<ContentFixtures> {
  const tag = unique();
  const adminEmail = `e2e_admin_${tag}@quizom.test`;
  const adminPassword = `Aa1!${tag}${tag}`;
  const studentEmail = `e2e_student_${tag}@quizom.test`;
  const createdUserIds: string[] = [];

  // 1. Throwaway Super Admin to author content via the real, permission-checked RPCs.
  const { data: adminUser, error: adminErr } = await admin.auth.admin.createUser({
    email: adminEmail,
    password: adminPassword,
    email_confirm: true,
    user_metadata: { full_name: 'E2E Admin' },
  });
  if (adminErr || !adminUser.user) throw new Error(`fixture admin: ${adminErr?.message}`);
  createdUserIds.push(adminUser.user.id);

  await admin.from('profiles').update({ role_key: 'super_admin', status: 'ACTIVE', onboarding_completed: true }).eq('id', adminUser.user.id);

  // Sign in as the fixture admin to obtain a JWT for RPC calls.
  const anon = anonClient();
  const { data: signIn, error: signInErr } = await anon.auth.signInWithPassword({ email: adminEmail, password: adminPassword });
  if (signInErr || !signIn.session) throw new Error(`fixture admin sign-in: ${signInErr?.message}`);
  const token = signIn.session.access_token;
  const asAdmin = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 2. Install a throwaway exam pack (structure + rules only).
  const packKey = `e2e_pack_${tag}`;
  const { error: packErr } = await asAdmin.rpc('admin_install_exam_pack', {
    p_pack_key: packKey,
    p_category: { key: `e2e_cat_${tag}`, name_en: 'E2E Category', name_hi: 'परीक्षण श्रेणी' },
    p_subcategory: { key: `e2e_sub_${tag}`, name_en: 'E2E Sub', name_hi: 'परीक्षण उप' },
    p_exams: [
      {
        key: `e2e_exam_${tag}`,
        name_en: 'E2E Exam',
        name_hi: 'परीक्षण परीक्षा',
        config: { duration_minutes: 30, default_marks: 2, default_negative_marks: 0.5 },
        subjects: [{ key: 'quant', name_en: 'Quant', name_hi: 'गणित', sort_order: 1 }],
        sections: [
          {
            key: 'sec_q',
            subject_key: 'quant',
            name_en: 'Quant',
            name_hi: 'गणित',
            sort_order: 1,
            question_count: 3,
            marks_per_question: 2,
            negative_marks: 0.5,
          },
        ],
      },
    ],
  });
  if (packErr) throw new Error(`fixture pack: ${packErr.message}`);

  const { data: exam } = await admin.from('exams').select('id').eq('key', `e2e_exam_${tag}`).single();
  const examId = exam!.id as string;
  const { data: subj } = await admin.from('subjects').select('id').eq('exam_id', examId).eq('key', 'quant').single();
  const subjectId = subj!.id as string;

  const { data: chap } = await admin.from('chapters').insert({ subject_id: subjectId, key: `ch_${tag}`, name_en: 'Arithmetic', name_hi: 'अंकगणित' }).select('id').single();
  const { data: topic } = await admin.from('topics').insert({ chapter_id: chap!.id, key: `tp_${tag}`, name_en: 'Percentage', name_hi: 'प्रतिशत' }).select('id').single();

  // 3. Three published questions (single, multi, numeric) + one DRAFT that must stay hidden.
  const qDefs = [
    { type: 'single_mcq', stem: '20% of 50 is?', opts: ['5', '10', '15', '20'], correct: [1], num: null as number | null, tol: 0 },
    { type: 'multi_mcq', stem: 'Which are even?', opts: ['2', '3', '4', '5'], correct: [0, 2], num: null as number | null, tol: 0 },
    { type: 'numeric', stem: 'Compute 12.5 * 2', opts: [] as string[], correct: [] as number[], num: 25, tol: 0.1 },
  ];
  const qIds: string[] = [];
  for (const q of qDefs) {
    const { data: qid, error: qErr } = await asAdmin.rpc('admin_upsert_question', {
      p_question_id: null,
      p_exam_id: examId,
      p_subject_id: subjectId,
      p_chapter_id: chap!.id,
      p_topic_id: topic!.id,
      p_subtopic_id: null,
      p_difficulty: 'medium',
      p_question_type: q.type,
      p_is_pyq: false,
      p_pyq_year: null,
      p_pyq_source: null,
      p_stem_en: q.stem,
      p_stem_hi: null,
      p_statements_en: null,
      p_statements_hi: null,
      p_options_en: q.opts,
      p_options_hi: null,
      p_correct_indexes: q.correct,
      p_numeric_answer: q.num,
      p_numeric_tolerance: q.tol,
      p_explanation_en: 'E2E explanation',
      p_explanation_hi: null,
      p_solution_en: null,
      p_solution_hi: null,
      p_marks: 2,
      p_negative_marks: 0.5,
      p_source_name: 'E2E',
      p_source_licence: 'CC0',
    });
    if (qErr || !qid) throw new Error(`fixture question: ${qErr?.message}`);
    qIds.push(qid as string);
    await asAdmin.rpc('admin_transition_question_status', { p_question_id: qid, p_next_status: 'PUBLISHED', p_note: 'e2e' });
  }
  // DRAFT question that must never be visible to the student.
  const { data: draftId } = await asAdmin.rpc('admin_upsert_question', {
    p_question_id: null, p_exam_id: examId, p_subject_id: subjectId, p_chapter_id: chap!.id, p_topic_id: topic!.id,
    p_subtopic_id: null, p_difficulty: 'easy', p_question_type: 'single_mcq', p_is_pyq: false, p_pyq_year: null, p_pyq_source: null,
    p_stem_en: 'Hidden draft', p_stem_hi: null, p_statements_en: null, p_statements_hi: null,
    p_options_en: ['A', 'B'], p_options_hi: null, p_correct_indexes: [0], p_numeric_answer: null, p_numeric_tolerance: 0,
    p_explanation_en: null, p_explanation_hi: null, p_solution_en: null, p_solution_hi: null,
    p_marks: 1, p_negative_marks: 0.25, p_source_name: 'E2E', p_source_licence: 'CC0',
  });

  // 4. Build and publish a throwaway test (direct insert + publish RPC).
  const { data: test, error: testErr } = await admin
    .from('tests')
    .insert({ exam_id: examId, title_en: `E2E Mock ${tag}`, duration_minutes: 30, passing_percent: 35, status: 'DRAFT' })
    .select('id')
    .single();
  if (testErr) throw new Error(`fixture test: ${testErr.message}`);
  const testId = test!.id as string;

  const { data: sec } = await admin
    .from('test_sections')
    .insert({ test_id: testId, subject_id: subjectId, title_en: 'Quant', sort_order: 1, marks_per_question: 2, negative_marks: 0.5 })
    .select('id')
    .single();

  const { data: qRows } = await admin
    .from('questions')
    .select('id, current_version')
    .in('id', qIds);
  const versionByQ = new Map(qRows!.map((r) => [r.id as string, r.current_version as number]));
  const { data: qvRows } = await admin.from('question_versions').select('id, question_id, version').in('question_id', qIds);
  const qvByQ = new Map(qvRows!.map((r) => [`${r.question_id}:${r.version}`, r.id as string]));

  const tq = qIds.map((qid, i) => ({
    test_id: testId,
    test_section_id: sec!.id,
    question_id: qid,
    question_version_id: qvByQ.get(`${qid}:${versionByQ.get(qid)}`),
    sort_order: i + 1,
    marks: 2,
    negative_marks: 0.5,
  }));
  const { error: tqErr } = await admin.from('test_questions').insert(tq);
  if (tqErr) throw new Error(`fixture test_questions: ${tqErr.message}`);

  const { error: pubErr } = await asAdmin.rpc('admin_publish_test', { p_test_id: testId, p_next_status: 'PUBLISHED' });
  if (pubErr) throw new Error(`fixture publish test: ${pubErr.message}`);

  const cleanup = async () => {
    try {
      await admin.from('tests').delete().eq('id', testId);
      await admin.from('questions').delete().in('id', [...qIds, ...(draftId ? [draftId as string] : [])]);
      await admin.from('exams').delete().eq('id', examId);
      for (const uid of createdUserIds) await admin.auth.admin.deleteUser(uid);
    } catch {
      /* best-effort cleanup */
    }
  };

  return { examId, testId, studentEmail, cleanup };
}