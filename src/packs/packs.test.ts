import { describe, it, expect } from 'vitest';
import { EXAM_PACKS, templateExamPack } from './index';

// PRD 13 / acceptance 7: six packs, structure and rules only, never content.
describe('Exam Packs', () => {
  it('ships exactly the six required packs', () => {
    expect(EXAM_PACKS).toHaveLength(6);
    expect(EXAM_PACKS.map((p) => p.packKey).sort()).toEqual(
      ['banking', 'jee_neet', 'railway', 'ssc', 'state_exams', 'upsc'].sort(),
    );
  });

  it('gives every pack a unique key and bilingual metadata', () => {
    const keys = new Set(EXAM_PACKS.map((p) => p.packKey));
    expect(keys.size).toBe(6);
    for (const p of EXAM_PACKS) {
      expect(p.name_en.length).toBeGreaterThan(0);
      expect(p.name_hi.length).toBeGreaterThan(0);
      expect(p.category.key.length).toBeGreaterThan(0);
    }
  });

  it('defines exams with valid sections that reference existing subjects', () => {
    for (const p of EXAM_PACKS) {
      for (const exam of p.exams) {
        expect(exam.subjects.length).toBeGreaterThan(0);
        const subjectKeys = new Set(exam.subjects.map((s) => s.key));
        expect(exam.sections.length).toBeGreaterThan(0);
        for (const sec of exam.sections) {
          expect(subjectKeys.has(sec.subject_key)).toBe(true);
          expect(sec.marks_per_question).toBeGreaterThan(0);
          expect(sec.negative_marks).toBeGreaterThanOrEqual(0);
        }
        expect(exam.config.duration_minutes).toBeGreaterThan(0);
      }
    }
  });

  it('contains no content (no questions, options or solutions) in any pack', () => {
    const json = JSON.stringify(EXAM_PACKS).toLowerCase();
    for (const forbidden of ['"questions"', '"options"', '"correct_indexes"', '"solutions"', '"stem_en"']) {
      expect(json.includes(forbidden)).toBe(false);
    }
  });

  it('provides a developer template that is not installed by default', () => {
    expect(templateExamPack.packKey).toBe('template_pack');
    // The template ships an example exam structure (rules only) but is never in EXAM_PACKS.
    expect(templateExamPack.exams.length).toBeGreaterThan(0);
    expect(EXAM_PACKS.some((p) => p.packKey === templateExamPack.packKey)).toBe(false);
  });
});