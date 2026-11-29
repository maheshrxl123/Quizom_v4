import type { QuestionType } from '@/core/scoringPreview';

export interface ExamPackSubjectDef {
  key: string;
  name_en: string;
  name_hi: string;
  sort_order: number;
}

export interface ExamPackSectionDef {
  key: string;
  subject_key: string;
  name_en: string;
  name_hi: string;
  sort_order: number;
  question_count: number;
  duration_minutes: number | null;
  marks_per_question: number;
  negative_marks: number;
  cutoff_percent: number | null;
}

export interface ExamPackExamDef {
  key: string;
  name_en: string;
  name_hi: string;
  description_en: string;
  description_hi: string;
  config: {
    duration_minutes: number;
    default_marks: number;
    default_negative_marks: number;
    passing_percent: number;
    supported_question_types: QuestionType[];
    sectional_timing_enabled: boolean;
    allow_section_switch: boolean;
    navigation_mode: 'free' | 'sequential_section';
    rules: Record<string, unknown>;
  };
  subjects: ExamPackSubjectDef[];
  sections: ExamPackSectionDef[];
}

export interface ExamPackDefinition {
  packKey: string;
  name_en: string;
  name_hi: string;
  summary_en: string;
  summary_hi: string;
  category: {
    key: string;
    name_en: string;
    name_hi: string;
    description_en: string;
    description_hi: string;
    sort_order: number;
  };
  subcategory: {
    key: string;
    name_en: string;
    name_hi: string;
    sort_order: number;
  };
  exams: ExamPackExamDef[];
}
