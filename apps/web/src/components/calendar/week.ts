import { addDays, muscatDay, type Day } from '../../lib/muscat-time';

/** One timed entry of a week: a viewing time or a viewing. */
export interface CalendarEntry {
  id: string;
  startsAt: string;
}

/**
 * The seven Muscat days of a week from its Sunday, each with its entries in time order; entries outside the week
 * are left out. Muscat time only (UTC+4 all year), so the computer's own time zone never moves an entry.
 */
export function weekDays<T extends CalendarEntry>(weekStart: Day, entries: readonly T[]): { day: Day; entries: T[] }[] {
  const days = Array.from({ length: 7 }, (_, i) => ({ day: addDays(weekStart, i), entries: [] as T[] }));
  const index = new Map(days.map((day, i) => [day.day, i]));
  for (const entry of [...entries].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))) {
    const at = index.get(muscatDay(entry.startsAt));
    if (at !== undefined) days[at]!.entries.push(entry);
  }
  return days;
}
