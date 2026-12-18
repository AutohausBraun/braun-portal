import { describe, expect, it } from 'vitest';
import { holidayProblem, unconfirmBlockedReason } from '../../src/domain/holidays.js';

describe('holidayProblem', () => {
  it('nimmt einen Tag mit Namen an', () => {
    expect(holidayProblem({ day: '2027-12-24', name: 'Heiligabend' })).toBeNull();
  });

  it('verlangt einen Namen mit höchstens 120 Zeichen', () => {
    expect(holidayProblem({ day: '2027-12-24', name: '  ' })).toBe('Bitte einen Namen eintragen.');
    expect(holidayProblem({ day: '2027-12-24', name: 'x'.repeat(121) })).toBe('Der Name darf höchstens 120 Zeichen lang sein.');
  });

  it('verlangt einen echten Tag zwischen 2020 und 2100', () => {
    expect(holidayProblem({ day: '2027-02-30', name: 'X' })).toBe('Bitte ein gültiges Datum wählen.');
    expect(holidayProblem({ day: '2019-12-24', name: 'X' })).toBe('Feiertage gehen nur für 2020 bis 2100.');
  });
});

describe('unconfirmBlockedReason', () => {
  it('erlaubt das Aufheben ohne verplanten Urlaub', () => {
    expect(unconfirmBlockedReason(2027, 0)).toBeNull();
  });

  it('verbietet es, solange Urlaub im Jahr verplant ist', () => {
    expect(unconfirmBlockedReason(2027, 3)).toBe(
      'Für 2027 gibt es schon 3 Urlaubsanträge. Die Feiertage bleiben deshalb so, wie sie bestätigt sind.',
    );
    expect(unconfirmBlockedReason(2027, 1)).toContain('1 Urlaubsantrag.');
  });
});
