import { describe, expect, it } from 'vitest';
import { addDays, formatDayLabel, formatTime, muscatDay, muscatInstant, muscatMinutes, weekdayOf, weekStartOf } from '../../src/lib/muscat-time';

// Asia/Muscat is UTC+4 all year (no daylight saving): the same helpers as the app's muscat_time.dart.
describe('Muscat time', () => {
  it('reads the Muscat calendar day of an instant, whatever the computer time zone', () => {
    expect(muscatDay(Date.parse('2026-12-05T19:59:00Z'))).toBe('2026-12-05');
    expect(muscatDay(Date.parse('2026-12-05T20:00:00Z'))).toBe('2026-12-06');
  });

  it('turns a Muscat day and minutes after midnight into the instant', () => {
    expect(muscatInstant('2026-12-06', 9 * 60).toISOString()).toBe('2026-12-06T05:00:00.000Z');
    expect(muscatInstant('2026-12-06', 0).toISOString()).toBe('2026-12-05T20:00:00.000Z');
  });

  it('counts minutes after Muscat midnight', () => {
    expect(muscatMinutes(Date.parse('2026-12-06T05:30:00Z'))).toBe(9 * 60 + 30);
  });

  it('adds days across months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-01-02', -3)).toBe('2026-12-30');
  });

  it('starts a week on Sunday, as the app', () => {
    // 6 December 2026 is a Sunday.
    expect(weekdayOf('2026-12-06')).toBe(0);
    expect(weekStartOf('2026-12-06')).toBe('2026-12-06');
    expect(weekStartOf('2026-12-12')).toBe('2026-12-06');
    expect(weekStartOf('2026-12-13')).toBe('2026-12-13');
  });

  it('shows times in Muscat time in the page language', () => {
    expect(formatTime('2026-12-06T05:00:00Z', 'en')).toBe('9:00 AM');
    expect(formatTime('2026-12-06T05:00:00Z', 'ar')).toMatch(/٩:٠٠/);
    expect(formatDayLabel('2026-12-06', 'en')).toBe('Sunday 6 December');
    expect(formatDayLabel('2026-12-06', 'ar')).toMatch(/٦/);
  });

  it('refuses a day that is not a calendar date', () => {
    expect(() => addDays('2026-13-01', 1)).toThrow();
  });
});
