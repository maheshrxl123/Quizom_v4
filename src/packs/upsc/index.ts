import type { ExamPackDefinition } from '../types';

export const upscExamPack: ExamPackDefinition = {
  packKey: 'upsc',
  name_en: 'UPSC & Civil Services Pack',
  name_hi: 'यूपीएससी एवं सिविल सेवा पैक',
  summary_en: 'Prelims GS and CSAT — statement-based questions and 1/3 negative marking.',
  summary_hi: 'प्रारंभिक जीएस और सीसैट — कथन-आधारित प्रश्न और 1/3 नेगेटिव मार्किंग।',
  category: {
    key: 'upsc_exams',
    name_en: 'UPSC & Civil Services',
    name_hi: 'यूपीएससी एवं सिविल सेवा',
    description_en: 'Union Public Service Commission examinations',
    description_hi: 'संघ लोक सेवा आयोग की परीक्षाएँ',
    sort_order: 4,
  },
  subcategory: {
    key: 'upsc_cse',
    name_en: 'UPSC CSE Prelims',
    name_hi: 'यूपीएससी सीएसई प्रारंभिक',
    sort_order: 1,
  },
  exams: [
    {
      key: 'upsc_prelims_gs',
      name_en: 'UPSC Prelims GS Paper I',
      name_hi: 'यूपीएससी प्रारंभिक जीएस पेपर I',
      description_en: '100 questions, 120 minutes, +2 / -0.66 marking, statement-based MCQs',
      description_hi: '100 प्रश्न, 120 मिनट, +2 / -0.66 अंकन',
      config: {
        duration_minutes: 120,
        default_marks: 2,
        default_negative_marks: 0.66,
        passing_percent: 33,
        supported_question_types: ['single_mcq', 'statement_mcq'],
        sectional_timing_enabled: false,
        allow_section_switch: true,
        navigation_mode: 'free',
        rules: { paper: 'GS Paper I' },
      },
      subjects: [
        { key: 'polity', name_en: 'Indian Polity & Governance', name_hi: 'भारतीय राजव्यवस्था एवं शासन', sort_order: 1 },
        { key: 'history', name_en: 'History & Culture', name_hi: 'इतिहास एवं संस्कृति', sort_order: 2 },
        { key: 'geography', name_en: 'Geography & Environment', name_hi: 'भूगोल एवं पर्यावरण', sort_order: 3 },
        { key: 'economy', name_en: 'Indian Economy', name_hi: 'भारतीय अर्थव्यवस्था', sort_order: 4 },
        { key: 'science_tech', name_en: 'Science & Technology', name_hi: 'विज्ञान एवं प्रौद्योगिकी', sort_order: 5 },
      ],
      sections: [
        { key: 'sec_gs', subject_key: 'polity', name_en: 'General Studies', name_hi: 'सामान्य अध्ययन', sort_order: 1, question_count: 100, duration_minutes: null, marks_per_question: 2, negative_marks: 0.66, cutoff_percent: null },
      ],
    },
    {
      key: 'upsc_prelims_csat',
      name_en: 'UPSC Prelims CSAT Paper II',
      name_hi: 'यूपीएससी प्रारंभिक सीसैट पेपर II',
      description_en: '80 questions, 120 minutes, +2.5 / -0.83 marking, 33% qualifying',
      description_hi: '80 प्रश्न, 120 मिनट, +2.5 / -0.83 अंकन, 33% अर्हक',
      config: {
        duration_minutes: 120,
        default_marks: 2.5,
        default_negative_marks: 0.83,
        passing_percent: 33,
        supported_question_types: ['single_mcq', 'statement_mcq'],
        sectional_timing_enabled: false,
        allow_section_switch: true,
        navigation_mode: 'free',
        rules: { paper: 'CSAT Paper II', qualifying: true },
      },
      subjects: [
        { key: 'comprehension', name_en: 'Comprehension', name_hi: 'बोधगम्यता', sort_order: 1 },
        { key: 'quant_logic', name_en: 'Basic Numeracy & Reasoning', name_hi: 'आधारभूत संख्यात्मकता एवं तर्क', sort_order: 2 },
      ],
      sections: [
        { key: 'sec_csat', subject_key: 'comprehension', name_en: 'CSAT Aptitude', name_hi: 'सीसैट अभिरुचि', sort_order: 1, question_count: 80, duration_minutes: null, marks_per_question: 2.5, negative_marks: 0.83, cutoff_percent: 33 },
      ],
    },
  ],
};
