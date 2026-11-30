import { describe, it, expect } from 'vitest';
import { generateCsvTemplate, generateErrorReportCsv, parseQuestionsCsv } from './csvImport';

const HEADER =
  'stem_en,question_type,difficulty,option_a_en,option_b_en,option_c_en,option_d_en,correct_indexes,numeric_answer,numeric_tolerance,marks,negative_marks';

describe('parseQuestionsCsv', () => {
  it('parses a valid single-correct MCQ row', () => {
    const csv = `${HEADER}\n"20% of 50 is?",single_mcq,easy,5,10,15,20,1,,0,2,0.5`;
    const { rows } = parseQuestionsCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].errors).toEqual([]);
    expect(rows[0].stem_en).toBe('20% of 50 is?');
    expect(rows[0].options_en).toEqual(['5', '10', '15', '20']);
    expect(rows[0].correct_indexes).toEqual([1]);
    expect(rows[0].marks).toBe(2);
  });

  it('parses a numeric question and requires numeric_answer', () => {
    const ok = parseQuestionsCsv(`${HEADER}\n"12.5*2",numeric,hard,,,,,,25,0.1,2,0.5`);
    expect(ok.rows[0].errors).toEqual([]);
    expect(ok.rows[0].numeric_answer).toBe(25);

    const bad = parseQuestionsCsv(`${HEADER}\n"no answer",numeric,hard,,,,,,,0,2,0.5`);
    expect(bad.rows[0].errors.join(' ')).toMatch(/numeric_answer/i);
  });

  it('handles quoted fields containing commas and embedded newlines', () => {
    const csv = `${HEADER}\n"A, B\nand C",single_mcq,easy,"x, y",z,,,0,,,2,0.5`;
    const { rows } = parseQuestionsCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].stem_en).toBe('A, B\nand C');
    expect(rows[0].options_en[0]).toBe('x, y');
  });

  it('flags MCQ rows with fewer than two options', () => {
    const csv = `${HEADER}\n"only one",single_mcq,easy,solo,,,,0,,,2,0.5`;
    const { rows } = parseQuestionsCsv(csv);
    expect(rows[0].errors.join(' ')).toMatch(/at least 2 options/i);
  });

  it('rejects an invalid question_type', () => {
    const csv = `${HEADER}\n"bad type",weird_type,easy,a,b,,,0,,,2,0.5`;
    const { rows } = parseQuestionsCsv(csv);
    expect(rows[0].errors.join(' ')).toMatch(/Invalid question_type/i);
  });

  it('returns empty result for header-only input', () => {
    expect(parseQuestionsCsv(HEADER)).toEqual({ headers: expect.any(Array), rows: [] });
  });

  it('generates a valid CSV template and error report', () => {
    const tpl = generateCsvTemplate();
    expect(tpl).toContain('stem_en');
    expect(tpl).toContain('pyq_year');
    const parsed = parseQuestionsCsv(`${HEADER}\n"bad",single_mcq,easy,solo,,,,0,,,2,0.5`);
    const report = generateErrorReportCsv(parsed.rows);
    expect(report).toContain('row_number,stem_en,errors');
    expect(report).toContain('at least 2 options');
  });
});