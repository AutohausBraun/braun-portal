import { describe, expect, it } from 'vitest';
import { bookedDates, bookings, sumDays } from '../../src/domain/vacation-days.js';

const MO_FR = [1, 2, 3, 4, 5];

describe('bookedDates', () => {
  it('zählt nur Arbeitstage und lässt Wochenenden aus', () => {
    // Mo 14.12. bis So 20.12.2026
    expect(bookedDates('2026-12-14', '2026-12-20', MO_FR, [])).toHaveLength(5);
  });

  it('lässt Feiertage aus', () => {
    // Mo 05.01. bis Fr 09.01.2026, Di 06.01. ist Feiertag
    expect(bookedDates('2026-01-05', '2026-01-09', MO_FR, ['2026-01-06'])).toEqual([
      '2026-01-05', '2026-01-07', '2026-01-08', '2026-01-09',
    ]);
  });

  it('richtet sich nach den Arbeitstagen der Person', () => {
    // Di bis Sa
    expect(bookedDates('2026-12-14', '2026-12-20', [2, 3, 4, 5, 6], [])).toEqual([
      '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19',
    ]);
  });

  it('lehnt ein Ende vor dem Anfang ab', () => {
    expect(() => bookedDates('2026-12-15', '2026-12-14', MO_FR, [])).toThrow(/Enddatum/);
  });
});

describe('bookings', () => {
  const period = { start: '2026-12-21', end: '2026-12-23', halfStart: false, halfEnd: false };
  const booked = ['2026-12-21', '2026-12-22', '2026-12-23'];

  it('rechnet ganze Tage', () => {
    expect(sumDays(bookings(period, booked))).toBe(3);
  });

  it('zieht für halben ersten und halben letzten Tag je einen halben Tag ab', () => {
    expect(sumDays(bookings({ ...period, halfStart: true }, booked))).toBe(2.5);
    expect(sumDays(bookings({ ...period, halfStart: true, halfEnd: true }, booked))).toBe(2);
  });

  it('erlaubt einen einzelnen halben Tag', () => {
    const single = { start: '2026-12-21', end: '2026-12-21', halfStart: true, halfEnd: false };
    expect(sumDays(bookings(single, ['2026-12-21']))).toBe(0.5);
  });

  it('lehnt beide Angaben für einen einzelnen Tag ab', () => {
    const single = { start: '2026-12-21', end: '2026-12-21', halfStart: true, halfEnd: true };
    expect(() => bookings(single, ['2026-12-21'])).toThrow(/einzelnen Tag/);
  });

  it('lehnt einen halben ersten Tag ab, wenn der erste Tag kein Arbeitstag ist', () => {
    // Zeitraum beginnt am Sonntag
    const weekendStart = { start: '2026-12-20', end: '2026-12-22', halfStart: true, halfEnd: false };
    expect(() => bookings(weekendStart, ['2026-12-21', '2026-12-22'])).toThrow(/erster Tag/);
  });

  it('lehnt einen Zeitraum ohne Arbeitstag ab', () => {
    expect(() => bookings({ ...period, start: '2026-12-19', end: '2026-12-20' }, [])).toThrow(/keinen regulären Arbeitstag/);
  });
});
