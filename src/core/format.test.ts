import { describe, it, expect } from 'vitest';
import { formatDurationSeconds, formatScore } from './format';

describe('formatDurationSeconds', () => {
  it('formats mm:ss under an hour', () => {
    expect(formatDurationSeconds(0)).toBe('00:00');
    expect(formatDurationSeconds(65)).toBe('01:05');
    expect(formatDurationSeconds(599)).toBe('09:59');
  });

  it('formats hh:mm:ss at or above an hour', () => {
    expect(formatDurationSeconds(3600)).toBe('01:00:00');
    expect(formatDurationSeconds(3725)).toBe('01:02:05');
  });

  it('clamps negative input to zero', () => {
    expect(formatDurationSeconds(-42)).toBe('00:00');
  });
});

describe('formatScore', () => {
  it('keeps integers clean and floats to 2 decimals', () => {
    expect(formatScore(142)).toBe('142');
    expect(formatScore(142.5)).toBe('142.50');
    expect(formatScore(3.5)).toBe('3.50');
  });
});