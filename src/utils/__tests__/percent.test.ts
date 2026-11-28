import { describe, expect, it } from '@jest/globals';
import { formatBasisPoints, formatBasisPointsInput, parsePercentToBasisPoints } from '@/utils/percent';

describe('percent ↔ basis points', () => {
  it('parses whole and decimal percentages', () => {
    expect(parsePercentToBasisPoints('30')).toBe(3000);
    expect(parsePercentToBasisPoints(' 12.5 ')).toBe(1250);
    expect(parsePercentToBasisPoints('0.01')).toBe(1);
    expect(parsePercentToBasisPoints('100%')).toBe(10_000);
  });

  it('throws instead of rounding or guessing', () => {
    for (const bad of ['', 'abc', '1.234', '-5', '1,5', '1000']) {
      expect(() => parsePercentToBasisPoints(bad)).toThrow();
    }
  });

  it('formats back without trailing zeros', () => {
    expect(formatBasisPointsInput(3000)).toBe('30');
    expect(formatBasisPointsInput(1250)).toBe('12.5');
    expect(formatBasisPointsInput(1)).toBe('0.01');
    expect(formatBasisPoints(3000)).toBe('30%');
  });
});
