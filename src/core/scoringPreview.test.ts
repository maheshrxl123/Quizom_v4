import { describe, it, expect } from 'vitest';
import { computeQuestionScorePreview } from './scoringPreview';

describe('computeQuestionScorePreview (client preview only)', () => {
  it('scores a correct single MCQ with positive marks', () => {
    const r = computeQuestionScorePreview(
      { questionType: 'single_mcq', marks: 2, negativeMarks: 0.5, correctIndexes: [1] },
      { selectedIndexes: [1] },
    );
    expect(r).toEqual({ attempted: true, isCorrect: true, delta: 2 });
  });

  it('applies negative marking for a wrong single MCQ', () => {
    const r = computeQuestionScorePreview(
      { questionType: 'single_mcq', marks: 2, negativeMarks: 0.5, correctIndexes: [1] },
      { selectedIndexes: [0] },
    );
    expect(r).toEqual({ attempted: true, isCorrect: false, delta: -0.5 });
  });

  it('treats multi-select as all-or-nothing (order independent)', () => {
    const rule = { questionType: 'multi_mcq' as const, marks: 2, negativeMarks: 0.5, correctIndexes: [0, 2] };
    expect(computeQuestionScorePreview(rule, { selectedIndexes: [2, 0] })).toEqual({
      attempted: true,
      isCorrect: true,
      delta: 2,
    });
    expect(computeQuestionScorePreview(rule, { selectedIndexes: [0] })).toEqual({
      attempted: true,
      isCorrect: false,
      delta: -0.5,
    });
  });

  it('scores numeric answers within tolerance', () => {
    const rule = { questionType: 'numeric' as const, marks: 2, negativeMarks: 0.5, numericAnswer: 25, numericTolerance: 0.1 };
    expect(computeQuestionScorePreview(rule, { numericAnswer: 25.05 })).toEqual({
      attempted: true,
      isCorrect: true,
      delta: 2,
    });
    expect(computeQuestionScorePreview(rule, { numericAnswer: 25.5 })).toEqual({
      attempted: true,
      isCorrect: false,
      delta: -0.5,
    });
  });

  it('returns not-attempted for empty answers', () => {
    const rule = { questionType: 'single_mcq' as const, marks: 2, negativeMarks: 0.5, correctIndexes: [1] };
    expect(computeQuestionScorePreview(rule, { selectedIndexes: [] })).toEqual({
      attempted: false,
      isCorrect: false,
      delta: 0,
    });
    expect(computeQuestionScorePreview(rule, {})).toEqual({ attempted: false, isCorrect: false, delta: 0 });
  });
});