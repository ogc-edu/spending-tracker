/**
 * Percent ↔ basis-point seam for paycheck plans (plan 022). Like money.ts,
 * it THROWS on more than 2 decimals rather than rounding: 30 → 3000,
 * 12.5 → 1250, 0.01 → 1.
 */
const PERCENT_RE = /^(\d{1,3})(?:\.(\d{1,2}))?$/;

export function parsePercentToBasisPoints(input: string): number {
  const text = input.trim().replace(/%$/, '').trim();
  const match = PERCENT_RE.exec(text);
  if (!match) throw new Error('Enter a percentage like 30 or 12.5');
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  return whole * 100 + fraction;
}

/** 3000 → "30", 1250 → "12.5", 1 → "0.01" (no % sign — for input fields). */
export function formatBasisPointsInput(bp: number): string {
  const whole = Math.floor(bp / 100);
  const fraction = bp % 100;
  if (fraction === 0) return String(whole);
  return `${whole}.${String(fraction).padStart(2, '0').replace(/0$/, '')}`;
}

/** 3000 → "30%". */
export function formatBasisPoints(bp: number): string {
  return `${formatBasisPointsInput(bp)}%`;
}
