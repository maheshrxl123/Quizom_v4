export type QuestionType = 'single_mcq' | 'multi_mcq' | 'numeric' | 'statement_mcq';

export interface PreviewQuestionRule {
  questionType: QuestionType;
  marks: number;
  negativeMarks: number;
  correctIndexes?: number[];
  numericAnswer?: number | null;
  numericTolerance?: number;
}

export interface PreviewAnswerInput {
  selectedIndexes?: number[];
  numericAnswer?: number | null;
}

/**
 * Local scoring preview helper (PRD 3.1: browser values are previews only;
 * the PostgreSQL server decides all authoritative scores).
 */
export function computeQuestionScorePreview(
  rule: PreviewQuestionRule,
  answer: PreviewAnswerInput,
): { attempted: boolean; isCorrect: boolean; delta: number } {
  if (rule.questionType === 'numeric') {
    const attempted = answer.numericAnswer !== null && answer.numericAnswer !== undefined && !Number.isNaN(answer.numericAnswer);
    if (!attempted) return { attempted: false, isCorrect: false, delta: 0 };
    const isCorrect =
      rule.numericAnswer !== null &&
      rule.numericAnswer !== undefined &&
      Math.abs(answer.numericAnswer! - rule.numericAnswer) <= (rule.numericTolerance ?? 0);
    return {
      attempted: true,
      isCorrect,
      delta: isCorrect ? rule.marks : -rule.negativeMarks,
    };
  }

  const sel = Array.from(new Set(answer.selectedIndexes ?? [])).sort((a, b) => a - b);
  if (sel.length === 0) return { attempted: false, isCorrect: false, delta: 0 };
  const corr = Array.from(new Set(rule.correctIndexes ?? [])).sort((a, b) => a - b);
  const isCorrect = sel.length === corr.length && sel.every((v, idx) => v === corr[idx]);
  return {
    attempted: true,
    isCorrect,
    delta: isCorrect ? rule.marks : -rule.negativeMarks,
  };
}
