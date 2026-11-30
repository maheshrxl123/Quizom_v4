export interface ParsedCsvQuestion {
  rowNumber: number;
  stem_en: string;
  stem_hi?: string;
  question_type: 'single_mcq' | 'multi_mcq' | 'numeric' | 'statement_mcq';
  difficulty: 'easy' | 'medium' | 'hard';
  statements_en: string[];
  statements_hi: string[];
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

/**
 * RFC-4180 aware CSV parser that supports quoted commas, escaped quotes (""),
 * and embedded newlines inside quoted cells.
 */
function parseCsvRecords(csvText: string): string[][] {
  const input = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      if (inQuotes && input[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' && !inQuotes) {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        records.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    records.push(row);
  }
  return records;
}

export function parseQuestionsCsv(csvText: string): { headers: string[]; rows: ParsedCsvQuestion[] } {
  const records = parseCsvRecords(csvText);

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = records[0].map((h) => h.toLowerCase());
  if (records.length < 2) {
    return { headers, rows: [] };
  }

  const rows: ParsedCsvQuestion[] = [];

  for (let i = 1; i < records.length; i++) {
    const cols = records[i];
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

    const statements_en = (rec.statements_en || '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    const statements_hi = (rec.statements_hi || '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);

    const options_en = [rec.option_a_en, rec.option_b_en, rec.option_c_en, rec.option_d_en, rec.option_e_en].filter(
      (v): v is string => Boolean(v && v.length > 0),
    );
    const options_hi = [
      rec.option_a_hi,
      rec.option_b_hi,
      rec.option_c_hi,
      rec.option_d_hi,
      rec.option_e_hi,
    ].map((v) => v ?? '');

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
      if (rawType === 'single_mcq' && correct_indexes.length > 1) {
        errors.push('single_mcq accepts only one correct index');
      }
    }

    const marks = rec.marks ? Number(rec.marks) : 1;
    const negative_marks = rec.negative_marks ? Number(rec.negative_marks) : 0.25;
    const numeric_tolerance = rec.numeric_tolerance ? Number(rec.numeric_tolerance) : 0;
    const is_pyq = rec.is_pyq === 'true' || rec.is_pyq === '1';
    const pyq_year = rec.pyq_year ? Number(rec.pyq_year) : null;

    if (marks <= 0 || Number.isNaN(marks)) {
      errors.push('marks must be a positive number');
    }
    if (negative_marks < 0 || Number.isNaN(negative_marks)) {
      errors.push('negative_marks cannot be negative');
    }

    rows.push({
      rowNumber: i + 1,
      stem_en,
      stem_hi: rec.stem_hi || undefined,
      question_type: rawType,
      difficulty: rawDiff,
      statements_en,
      statements_hi,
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

export const CSV_TEMPLATE_HEADERS = [
  'stem_en',
  'stem_hi',
  'question_type',
  'difficulty',
  'statements_en',
  'statements_hi',
  'option_a_en',
  'option_b_en',
  'option_c_en',
  'option_d_en',
  'option_a_hi',
  'option_b_hi',
  'option_c_hi',
  'option_d_hi',
  'correct_indexes',
  'numeric_answer',
  'numeric_tolerance',
  'explanation_en',
  'explanation_hi',
  'marks',
  'negative_marks',
  'is_pyq',
  'pyq_year',
  'pyq_source',
  'source_name',
  'source_licence',
];

export function generateCsvTemplate(): string {
  return `${CSV_TEMPLATE_HEADERS.join(',')}\n`;
}

function escapeCsvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function generateErrorReportCsv(rows: ParsedCsvQuestion[]): string {
  const bad = rows.filter((r) => r.errors.length > 0);
  const lines = ['row_number,stem_en,errors'];
  for (const r of bad) {
    lines.push([String(r.rowNumber), escapeCsvCell(r.stem_en), escapeCsvCell(r.errors.join('; '))].join(','));
  }
  return `${lines.join('\n')}\n`;
}
