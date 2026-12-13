import { afterEach, describe, expect, it } from 'vitest';
import { weekDays } from '../../src/components/calendar/week';

// The grid of the Book a viewing calendar (and of the workspace week): seven Muscat days from the week's Sunday,
// each with its entries in time order. Asia/Muscat is UTC+4 all year (no daylight saving), so the grid never
// depends on the computer's own time zone, including one that changes its clocks in the week shown.
const ORIGINAL_TZ = process.env.TZ;
afterEach(() => {
  process.env.TZ = ORIGINAL_TZ;
});

const slot = (id: string, startsAt: string) => ({ id, startsAt });
const SLOTS = [
  slot('late', '2026-12-07T15:00:00Z'), // Monday 7 December, 19:00 Muscat
  slot('early', '2026-12-07T05:00:00Z'), // Monday 7 December, 09:00 Muscat
  slot('midnight', '2026-12-07T20:00:00Z'), // Tuesday 8 December, 00:00 Muscat (still Monday in UTC)
  slot('saturday', '2026-12-12T19:30:00Z'), // Saturday 12 December, 23:30 Muscat
  slot('next-week', '2026-12-12T20:00:00Z'), // Sunday 13 December, 00:00 Muscat: not in this week
];

describe('weekDays: a week of Muscat days', () => {
  it('gives the seven days from Sunday with their entries in time order', () => {
    const days = weekDays('2026-12-06', SLOTS);
    expect(days.map((day) => day.day)).toEqual(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
    expect(days.map((day) => day.entries.map((entry) => entry.id))).toEqual([[], ['early', 'late'], ['midnight'], [], [], [], ['saturday']]);
  });

  for (const zone of ['America/New_York', 'Pacific/Kiritimati', 'Europe/London', 'Asia/Muscat']) {
    it(`is the same for a viewer in ${zone}`, () => {
      process.env.TZ = zone;
      const days = weekDays('2026-12-06', SLOTS);
      expect(days[1]!.entries.map((entry) => entry.id)).toEqual(['early', 'late']);
      expect(days[2]!.entries.map((entry) => entry.id)).toEqual(['midnight']);
      expect(days.flatMap((day) => day.entries).some((entry) => entry.id === 'next-week')).toBe(false);
    });
  }

  it('keeps Muscat days across a week where Europe changes its clocks (DST-free Muscat)', () => {
    process.env.TZ = 'Europe/Berlin';
    // 29 March 2026: Europe moves to summer time; Muscat does not.
    const days = weekDays('2026-03-29', [slot('a', '2026-03-29T05:00:00Z'), slot('b', '2026-03-30T05:00:00Z')]);
    expect(days[0]!.entries.map((entry) => entry.id)).toEqual(['a']);
    expect(days[1]!.entries.map((entry) => entry.id)).toEqual(['b']);
  });
});
