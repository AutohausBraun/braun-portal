import { describe, expect, it } from 'vitest';
import { calcBalance, exceedsAllowance, type Allowance, type YearBooking } from '../../src/domain/balance.js';

const allowance: Allowance = { year: 2026, days: 30, carry: 2, carryUntil: '2026-03-31' };
const day = (d: string, status: YearBooking['status'] = 'Genehmigt', weight = 1): YearBooking => ({ day: d, weight, status });

describe('calcBalance', () => {
  it('zeigt ohne Buchungen Anspruch plus Übertrag, solange der Stichtag nicht vorbei ist', () => {
    expect(calcBalance(allowance, [], '2026-02-01').remaining).toBe(32);
  });

  it('lässt ungenutzten Übertrag nach dem Stichtag verfallen', () => {
    const balance = calcBalance(allowance, [], '2026-04-01');
    expect(balance.remaining).toBe(30);
    expect(balance.carryRemaining).toBe(0);
  });

  it('verbraucht den Übertrag zuerst, aber nur mit Tagen bis zum Stichtag', () => {
    const items = [day('2026-02-02'), day('2026-02-03'), day('2026-02-04'), day('2026-08-03')];
    // 4 Tage, davon 2 aus dem Übertrag -> 28 vom Anspruch übrig
    expect(calcBalance(allowance, items, '2026-09-01').remaining).toBe(28);
  });

  it('trennt genehmigte und offene Tage und rechnet halbe Tage', () => {
    const balance = calcBalance(allowance, [day('2026-08-03'), day('2026-08-04', 'Offen', 0.5)], '2026-07-01');
    expect(balance.approved).toBe(1);
    expect(balance.pending).toBe(0.5);
    expect(balance.remaining).toBe(28.5);
  });
});

describe('exceedsAllowance', () => {
  const many = (count: number, month: string) =>
    Array.from({ length: count }, (_, i) => day(`2026-${month}-${String(i + 1).padStart(2, '0')}`));

  it('erlaubt genau den Anspruch', () => {
    expect(exceedsAllowance({ ...allowance, carry: 0 }, many(28, '08').concat(many(2, '09')))).toBe(false);
  });

  it('lehnt einen Tag zu viel ab', () => {
    expect(exceedsAllowance({ ...allowance, carry: 0 }, many(28, '08').concat(many(3, '09')))).toBe(true);
  });

  it('rechnet Übertrag nur für Tage bis zum Stichtag an', () => {
    const late = many(28, '08').concat(many(3, '09'));
    expect(exceedsAllowance(allowance, late)).toBe(true);
    const early = many(2, '02').concat(many(28, '08'), many(2, '09'));
    expect(exceedsAllowance(allowance, early)).toBe(false);
  });
});
