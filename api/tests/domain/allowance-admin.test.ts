import { describe, expect, it } from 'vitest';
import { allowanceProblem, reduceBlockedReason, suggestedCarry } from '../../src/domain/allowance-admin.js';
import type { YearBooking } from '../../src/domain/balance.js';

const allowance = (over = {}) => ({ year: 2027, days: 30, carry: 0, carryUntil: '2027-03-31', ...over });
const day = (iso: string, status: YearBooking['status'] = 'Genehmigt', weight = 1): YearBooking => ({ day: iso, weight, status });

describe('allowanceProblem', () => {
  it('nimmt gültige Angaben an', () => {
    expect(allowanceProblem(allowance({ carry: 2.5 }))).toBeNull();
  });

  it('verlangt ganze Tage beim Anspruch und halbe Schritte beim Übertrag', () => {
    expect(allowanceProblem(allowance({ days: 24.5 }))).toBe('Der Anspruch muss eine ganze Zahl zwischen 0 und 366 sein.');
    expect(allowanceProblem(allowance({ days: 400 }))).toBe('Der Anspruch muss eine ganze Zahl zwischen 0 und 366 sein.');
    expect(allowanceProblem(allowance({ carry: 1.3 }))).toBe('Der Übertrag geht in halben Tagen und liegt zwischen 0 und 366.');
    expect(allowanceProblem(allowance({ carry: -1 }))).toBe('Der Übertrag geht in halben Tagen und liegt zwischen 0 und 366.');
  });

  it('verlangt den Verfall des Übertrags im selben Jahr', () => {
    expect(allowanceProblem(allowance({ carryUntil: '2028-03-31' }))).toBe('Der Übertrag muss im Jahr 2027 verfallen.');
  });
});

describe('suggestedCarry', () => {
  it('ist der Rest am Jahresende, ohne verfallenen Übertrag', () => {
    const prev = allowance({ year: 2026, carry: 5, carryUntil: '2026-03-31' });
    // 3 Tage im Februar verbrauchen Übertrag, 2 Übertragstage verfallen; 10 Tage im Sommer gehen vom Anspruch ab.
    const items = [
      ...['2026-02-02', '2026-02-03', '2026-02-04'].map((iso) => day(iso)),
      ...Array.from({ length: 10 }, (_, i) => day(`2026-07-${String(i + 1).padStart(2, '0')}`)),
    ];
    expect(suggestedCarry(prev, items)).toBe(20);
  });

  it('zählt offene Anträge und halbe Tage mit und wird nie negativ', () => {
    const prev = allowance({ year: 2026, days: 2, carryUntil: '2026-03-31' });
    expect(suggestedCarry(prev, [day('2026-05-04', 'Offen', 0.5)])).toBe(1.5);
    expect(suggestedCarry(prev, [day('2026-05-04'), day('2026-05-05'), day('2026-05-06')])).toBe(0);
  });
});

describe('reduceBlockedReason', () => {
  const items = Array.from({ length: 12 }, (_, i) => day(`2027-06-${String(i + 1).padStart(2, '0')}`, i < 2 ? 'Offen' : 'Genehmigt'));

  it('erlaubt einen Anspruch, der die verplanten Tage noch trägt', () => {
    expect(reduceBlockedReason(allowance({ days: 12 }), items)).toBeNull();
  });

  it('verbietet weniger Anspruch, als schon verplant ist', () => {
    expect(reduceBlockedReason(allowance({ days: 11 }), items)).toBe(
      'Für 2027 sind schon 12 Tage beantragt oder genehmigt. Anspruch und Übertrag müssen sie decken.',
    );
  });
});
