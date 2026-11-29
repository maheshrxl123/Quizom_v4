export interface ParsedCsvQuestion {
  rowNumber: number;
  stem_en: string;
  stem_hi?: string;
  question_type: 'single_mcq' | 'multi_mcq' | 'numeric' | 'statement_mcq';
  difficulty: 'easy' | 'medium' | 'hard';
  options_en: string[];
  options_hi: string[];
  correct_indexes: number[];
  numeric_answer: number | null;
  numeric_tolerance: number;
  explanation_en?: string;
  explanation_hi?: string;
  marks: number;
  negative_marks: number;
  is_pyq: boolean;
  pyq_year: number | null;
  pyq_source?: string;
  source_name?: string;
  source_licence?: string;
  errors: string[];
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseQuestionsCsv(csvText: string): { headers: string[]; rows: ParsedCsvQuestion[] } {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return { headers: [], rows: [] };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const rows: ParsedCsvQuestion[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = cols[idx] ?? '';
    });

    const errors: string[] = [];
    const stem_en = rec.stem_en ?? '';
    if (!stem_en) errors.push('Missing stem_en');

    const rawType = (rec.question_type || 'single_mcq') as ParsedCsvQuestion['question_type'];
    if (!['single_mcq', 'multi_mcq', 'numeric', 'statement_mcq'].includes(rawType)) {
      errors.push(`Invalid question_type "${rawType}"`);
    }

    const rawDiff = (rec.difficulty || 'medium') as ParsedCsvQuestion['difficulty'];
    if (!['easy', 'medium', 'hard'].includes(rawDiff)) {
      errors.push(`Invalid difficulty "${rawDiff}"`);
    }

    const options_en = [rec.option_a_en, rec.option_b_en, rec.option_c_en, rec.option_d_en].filter(
      (v): v is string => Boolean(v && v.length > 0),
    );
    const options_hi = [rec.option_a_hi, rec.option_b_hi, rec.option_c_hi, rec.option_d_hi].map((v) => v ?? '');

    let correct_indexes: number[] = [];
    let numeric_answer: number | null = null;
    if (rawType === 'numeric') {
      const parsedNum = Number(rec.numeric_answer);
      if (Number.isNaN(parsedNum) || rec.numeric_answer === '') {
        errors.push('Numeric question requires numeric_answer');
      } else {
        numeric_answer = parsedNum;
      }
    } else {
      if (options_en.length < 2) {
        errors.push('MCQ requires at least 2 options (option_a_en, option_b_en)');
      }
      correct_indexes = (rec.correct_indexes || '')
        .split('|')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
        .map((s) => Number(s))
        .filter((n) => Number.isInteger(n) && n >= 0 && n < options_en.length);
      if (correct_indexes.length === 0) {
        errors.push('At least one valid 0-based index in correct_indexes (e.g. 0 or 0|2) is required');
      }
    }

    const marks = rec.marks ? Number(rec.marks) : 1;
    const negative_marks = rec.negative_marks ? Number(rec.negative_marks) : 0.25;
    const numeric_tolerance = rec.numeric_tolerance ? Number(rec.numeric_tolerance) : 0;
    const is_pyq = rec.is_pyq === 'true' || rec.is_pyq === '1';
    const pyq_year = rec.pyq_year ? Number(rec.pyq_year) : null;

    rows.push({
      rowNumber: i + 1,
      stem_en,
      stem_hi: rec.stem_hi || undefined,
      question_type: rawType,
      difficulty: rawDiff,
      options_en,
      options_hi: options_hi.slice(0, options_en.length),
      correct_indexes,
      numeric_answer,
      numeric_tolerance: Number.isNaN(numeric_tolerance) ? 0 : numeric_tolerance,
      explanation_en: rec.explanation_en || undefined,
      explanation_hi: rec.explanation_hi || undefined,
      marks: Number.isNaN(marks) ? 1 : marks,
      negative_marks: Number.isNaN(negative_marks) ? 0.25 : negative_marks,
      is_pyq,
      pyq_year: pyq_year && !Number.isNaN(pyq_year) ? pyq_year : null,
      pyq_source: rec.pyq_source || undefined,
      source_name: rec.source_name || undefined,
      source_licence: rec.source_licence || undefined,
      errors,
    });
  }

  return { headers, rows };
}
