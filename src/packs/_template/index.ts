import type { ExamPackDefinition } from '../types';

/**
 * Template Exam Pack (PRD 13). Copy this folder to create a new Exam Pack.
 * Rules & subject names only — NEVER include questions, options, tests or demo content.
 */
export const templateExamPack: ExamPackDefinition = {
  packKey: 'template_pack',
  name_en: 'Template Pack',
  name_hi: 'टेम्पलेट पैक',
  summary_en: 'Developer starter template for an Exam Pack.',
  summary_hi: 'नए परीक्षा पैक के लिए डेवलपर टेम्पलेट।',
  category: {
    key: 'template_cat',
    name_en: 'Template Category',
    name_hi: 'टेम्पलेट श्रेणी',
    description_en: 'Template category description',
    description_hi: 'टेम्पलेट श्रेणी विवरण',
    sort_order: 99,
  },
  subcategory: {
    key: 'template_sub',
    name_en: 'Template Subcategory',
    name_hi: 'टेम्पलेट उप-श्रेणी',
    sort_order: 1,
  },
  exams: [
    {
      key: 'template_exam',
      name_en: 'Template Exam',
      name_hi: 'टेम्पलेट परीक्षा',
      description_en: 'Exam pattern rules only.',
      description_hi: 'केवल परीक्षा पैटर्न नियम।',
      config: {
        duration_minutes: 60,
        default_marks: 1,
        default_negative_marks: 0.25,
        passing_percent: 35,
        supported_question_types: ['single_mcq'],
        sectional_timing_enabled: false,
        allow_section_switch: true,
        navigation_mode: 'free',
        rules: {},
      },
      subjects: [
        { key: 'general', name_en: 'General Studies', name_hi: 'सामान्य अध्ययन', sort_order: 1 },
      ],
      sections: [
        {
          key: 'sec_general',
          subject_key: 'general',
          name_en: 'General Studies',
          name_hi: 'सामान्य अध्ययन',
          sort_order: 1,
          question_count: 25,
          duration_minutes: null,
          marks_per_question: 1,
          negative_marks: 0.25,
          cutoff_percent: null,
        },
      ],
    },
  ],
};
