'use client';

import { useId, type ReactNode } from 'react';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { addDays, formatDayLabel, formatShortDay, type Day } from '../../lib/muscat-time';
import { weekDays, type CalendarEntry } from './week';

export type { CalendarEntry } from './week';

/**
 * A week in Muscat time (Sunday to Saturday, as the app), shared by the viewing times of a listing (W6) and the
 * viewings (W7): previous and next week, then the seven days, each with its entries in time order or "No times".
 * The page renders each entry (renderEntry) and reads the data; this only lays the week out. Days are a list, not a
 * table, so a screen reader hears each day with its times, and it stacks on a phone. The grid variant (Book a viewing)
 * shows the seven days side by side from 600 px; headingLevel is the level of the week's heading (its days one below).
 */
export function WeekCalendar<T extends CalendarEntry>({
  weekStart,
  entries,
  renderEntry,
  onWeekChange,
  canGoBack = true,
  canGoForward = true,
  locale,
  texts,
  variant,
  headingLevel = 2,
}: {
  /** The Sunday of the week (a Muscat calendar day). */
  weekStart: Day;
  entries: readonly T[];
  renderEntry: (entry: T, day: Day) => ReactNode;
  onWeekChange: (weekStart: Day) => void;
  canGoBack?: boolean;
  canGoForward?: boolean;
  locale: Locale;
  texts: Messages['calendar'];
  variant?: 'grid';
  headingLevel?: 2 | 3;
}) {
  const heading = useId();
  const WeekHeading = `h${headingLevel}` as const;
  const DayHeading = `h${headingLevel + 1}` as 'h3' | 'h4';
  const range = texts.weekRange.replace('{start}', formatShortDay(weekStart, locale)).replace('{end}', formatShortDay(addDays(weekStart, 6), locale, true));
  return (
    <div className={variant === 'grid' ? 'week-calendar week-calendar--grid' : 'week-calendar'}>
      <div className="week-calendar__bar">
        <button type="button" className="button button--secondary" disabled={!canGoBack} onClick={() => onWeekChange(addDays(weekStart, -7))}>
          {texts.previousWeek}
        </button>
        <WeekHeading id={heading} className="week-calendar__range">
          {range}
        </WeekHeading>
        <button type="button" className="button button--secondary" disabled={!canGoForward} onClick={() => onWeekChange(addDays(weekStart, 7))}>
          {texts.nextWeek}
        </button>
      </div>
      <ol className="week-calendar__days" aria-labelledby={heading}>
        {weekDays(weekStart, entries).map(({ day, entries: list }) => {
          return (
            <li key={day} className="week-calendar__day">
              <DayHeading className="week-calendar__day-title">{formatDayLabel(day, locale)}</DayHeading>
              {list.length === 0 ? (
                <p className="hint">{texts.noTimes}</p>
              ) : (
                <ul className="week-calendar__entries">
                  {list.map((entry) => (
                    <li key={entry.id}>{renderEntry(entry, day)}</li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
