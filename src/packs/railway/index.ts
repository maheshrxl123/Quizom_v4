import type { ExamPackDefinition } from '../types';

export const railwayExamPack: ExamPackDefinition = {
  packKey: 'railway',
  name_en: 'Railway Exam Pack',
  name_hi: 'रेलवे परीक्षा पैक',
  summary_en: 'RRB NTPC, Group D, ALP, JE — stage-wise CBT configuration.',
  summary_hi: 'RRB NTPC, Group D, ALP, JE — चरण-वार सीबीटी नियम।',
  category: {
    key: 'railway_exams',
    name_en: 'Railway Exams (RRB)',
    name_hi: 'रेलवे परीक्षाएँ (RRB)',
    description_en: 'Railway Recruitment Board CBT examinations',
    description_hi: 'रेलवे भर्ती बोर्ड की सीबीटी परीक्षाएँ',
    sort_order: 3,
  },
  subcategory: {
    key: 'rrb_cbt',
    name_en: 'RRB NTPC & Group D',
    name_hi: 'आरआरबी एनटीपीसी एवं ग्रुप डी',
    sort_order: 1,
  },
  exams: [
    {
      key: 'rrb_ntpc_cbt1',
      name_en: 'RRB NTPC CBT-1',
      name_hi: 'आरआरबी एनटीपीसी सीबीटी-1',
      description_en: '100 questions, 90 minutes, +1 / -0.33 marking',
      description_hi: '100 प्रश्न, 90 मिनट, +1 / -0.33 अंकन',
      config: {
        duration_minutes: 90,
        default_marks: 1,
        default_negative_marks: 0.33,
        passing_percent: 40,
        supported_question_types: ['single_mcq', 'statement_mcq'],
        sectional_timing_enabled: false,
        allow_section_switch: true,
        navigation_mode: 'free',
        rules: { stage: 'CBT-1' },
      },
      subjects: [
        { key: 'gk', name_en: 'General Awareness', name_hi: 'सामान्य जागरूकता', sort_order: 1 },
        { key: 'math', name_en: 'Mathematics', name_hi: 'गणित', sort_order: 2 },
        { key: 'reasoning', name_en: 'General Intelligence & Reasoning', name_hi: 'सामान्य बुद्धिमत्ता एवं तर्कशक्ति', sort_order: 3 },
      ],
      sections: [
        { key: 'sec_gk', subject_key: 'gk', name_en: 'General Awareness', name_hi: 'सामान्य जागरूकता', sort_order: 1, question_count: 40, duration_minutes: null, marks_per_question: 1, negative_marks: 0.33, cutoff_percent: null },
        { key: 'sec_math', subject_key: 'math', name_en: 'Mathematics', name_hi: 'गणित', sort_order: 2, question_count: 30, duration_minutes: null, marks_per_question: 1, negative_marks: 0.33, cutoff_percent: null },
        { key: 'sec_reasoning', subject_key: 'reasoning', name_en: 'Reasoning', name_hi: 'तर्कशक्ति', sort_order: 3, question_count: 30, duration_minutes: null, marks_per_question: 1, negative_marks: 0.33, cutoff_percent: null },
      ],
    },
  ],
};
