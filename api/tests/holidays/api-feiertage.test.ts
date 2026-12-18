import { describe, expect, it } from 'vitest';
import { feiertageUrl, parseFeiertage } from '../../src/holidays/api-feiertage.js';

const entry = (date: string, fname: string, bw = '1') => ({ date, fname, all_states: '0', bw, by: '1', comment: '' });

describe('feiertageUrl', () => {
  it('fragt nur Baden-Württemberg und das gewünschte Jahr ab', () => {
    expect(feiertageUrl(2027)).toBe('https://get.api-feiertage.de?years=2027&states=bw');
  });
});

describe('parseFeiertage', () => {
  it('nimmt nur Feiertage in Baden-Württemberg im gewünschten Jahr', () => {
    const body = {
      status: 'success',
      feiertage: [
        entry('2027-01-06', 'Heilige Drei Könige'),
        entry('2027-08-15', 'Mariä Himmelfahrt', '0'),
        entry('2028-01-01', 'Neujahr'),
        entry('2027-01-01', 'Neujahr'),
      ],
    };
    expect(parseFeiertage(body, 2027)).toEqual([
      { day: '2027-01-01', name: 'Neujahr' },
      { day: '2027-01-06', name: 'Heilige Drei Könige' },
    ]);
  });

  it('liefert eine leere Liste für Jahre, die der Dienst noch nicht kennt', () => {
    expect(parseFeiertage({ status: 'success', feiertage: null, additional_note: 'keine Feiertage gefunden' }, 2031)).toEqual([]);
  });

  it('meldet eine unerwartete Antwort', () => {
    expect(() => parseFeiertage({ status: 'error' }, 2027)).toThrow('Unerwartete Antwort');
    expect(() => parseFeiertage({ status: 'success', feiertage: [{ date: 'kaputt', fname: 'X', bw: '1' }] }, 2027)).toThrow(
      'Unerwartete Antwort',
    );
  });
});
