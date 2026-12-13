// Viewing times of a listing (W6): the app's availability_rules.dart. The API's limits (decision D66): 1 to 60
// slots per call, each 15 to 180 minutes, starting in the future and at most 60 days ahead, no overlap. Times are
// chosen in Asia/Muscat and sent in UTC.
import { ApiError } from '../../../api/errors';
import { addDays, muscatInstant, weekdayOf, type Day } from '../../../lib/muscat-time';

export const MAX_SLOTS = 60;
export const MAX_DAYS_AHEAD = 60;
export const SLOT_LENGTHS = [15, 30, 45, 60, 90, 120, 180] as const;
export const MAX_REPEAT_WEEKS = 8;
export const MAX_IN_ROW = 12;

/** How many back-to-back times fit between the start and Muscat midnight: 1 to MAX_IN_ROW (one always). */
export function maxInRowFor(startMinutes: number, length: number): number {
  return Math.min(MAX_IN_ROW, Math.max(1, Math.floor((24 * 60 - startMinutes) / length)));
}

/** What a host asks for in Add times. */
export interface SlotPlan {
  /** A Muscat calendar day. */
  day: Day;
  /** Minutes after Muscat midnight. */
  startMinutes: number;
  /** Minutes: one of SLOT_LENGTHS. */
  length: number;
  inRow: number;
  /** Repeat on the chosen weekdays (0 Sunday to 6 Saturday) for the chosen weeks, from the day. */
  repeat: boolean;
  weekdays: number[];
  weeks: number;
}

export type SlotInput = { starts_at: string; ends_at: string };

/** The calendar days a plan covers, in order. */
export function planDays(plan: SlotPlan): Day[] {
  if (!plan.repeat) return [plan.day];
  const days: Day[] = [];
  for (let i = 0; i < plan.weeks * 7; i++) {
    const day = addDays(plan.day, i);
    if (plan.weekdays.includes(weekdayOf(day))) days.push(day);
  }
  return days;
}

/** The slots a plan makes, in order, as UTC instants. */
export function planSlots(plan: SlotPlan): SlotInput[] {
  return planDays(plan).flatMap((day) =>
    Array.from({ length: plan.inRow }, (_, k) => ({
      starts_at: muscatInstant(day, plan.startMinutes + k * plan.length).toISOString(),
      ends_at: muscatInstant(day, plan.startMinutes + (k + 1) * plan.length).toISOString(),
    })),
  );
}

export type PlanProblem = 'empty' | 'tooMany' | 'selfOverlap' | 'inPast' | 'tooFar';

/** The first problem of the slots at now, found before anything is sent; null when they can be sent. */
export function checkSlots(slots: SlotInput[], now: number): PlanProblem | null {
  if (slots.length === 0) return 'empty';
  if (slots.length > MAX_SLOTS) return 'tooMany';
  const sorted = [...slots].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  for (let i = 1; i < sorted.length; i++) {
    if (Date.parse(sorted[i]!.starts_at) < Date.parse(sorted[i - 1]!.ends_at)) return 'selfOverlap';
  }
  const latest = now + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000;
  if (slots.some((slot) => Date.parse(slot.starts_at) <= now)) return 'inPast';
  if (slots.some((slot) => Date.parse(slot.starts_at) > latest)) return 'tooFar';
  return null;
}

export type AddProblem = 'overlap' | 'notLive' | 'inPast' | 'tooFar' | 'invalid' | 'rateLimited' | 'unknown' | 'failed';

/** What a refused Add times says. unknown: no answer, the same key is sent again on retry. */
export function addProblemOf(error: unknown): AddProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.kind !== 'response' || error.code === 'IDEMPOTENCY_IN_PROGRESS') return 'unknown';
  if (error.code === 'SLOT_OVERLAP') return 'overlap';
  if (error.code === 'ILLEGAL_TRANSITION') return 'notLive';
  if (error.code === 'RATE_LIMITED') return 'rateLimited';
  if (error.code === 'VALIDATION_FAILED') {
    if (error.details.some((detail) => detail.code === 'SLOT_IN_PAST')) return 'inPast';
    if (error.details.some((detail) => detail.code === 'SLOT_TOO_FAR_AHEAD')) return 'tooFar';
    return 'invalid';
  }
  return 'failed';
}

export type RemoveProblem = 'hadViewing' | 'gone' | 'failed';

/** What a refused removal says: a slot that has had a viewing stays; a slot already gone is read again. */
export function removeProblemOf(error: unknown): RemoveProblem {
  if (error instanceof ApiError && error.kind === 'response') {
    if (error.code === 'SLOT_TAKEN') return 'hadViewing';
    if (error.code === 'NOT_FOUND') return 'gone';
  }
  return 'failed';
}
