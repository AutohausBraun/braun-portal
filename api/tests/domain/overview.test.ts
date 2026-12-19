import { describe, expect, it } from 'vitest';
import { weekRange, yearToConfirm } from '../../src/domain/overview.js';

describe('weekRange', () => {
  it('liefert Montag bis Sonntag der Woche', () => {
    expect(weekRange('2027-03-10')).toEqual({ start: '2027-03-08', end: '2027-03-14' });
    expect(weekRange('2027-03-08')).toEqual({ start: '2027-03-08', end: '2027-03-14' });
    expect(weekRange('2027-03-14')).toEqual({ start: '2027-03-08', end: '2027-03-14' });
    expect(weekRange('2026-12-31')).toEqual({ start: '2026-12-28', end: '2027-01-03' });
  });
});

describe('yearToConfirm', () => {
  it('meldet das laufende Jahr, solange es nicht bestätigt ist', () => {
    expect(yearToConfirm('2027-03-10', [])).toBe(2027);
  });

  it('meldet ab Oktober das kommende Jahr', () => {
    expect(yearToConfirm('2027-09-30', [2027])).toBeNull();
    expect(yearToConfirm('2027-10-01', [2027])).toBe(2028);
    expect(yearToConfirm('2027-12-19', [2027, 2028])).toBeNull();
  });
});
