import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { idleSettings } from '../../src/lib/idle-config';
import { IDLE_WARNING_MS, IdleTimer, idleApplies, idleLimitMs } from '../../src/state/idle';
import type { SessionState } from '../../src/state/guards';

const MINUTE = 60_000;

function timer(limitMs = 30 * MINUTE) {
  const events: string[] = [];
  const idle = new IdleTimer({
    limitMs,
    onWarning: (deadline) => events.push(`warning ${Math.round((deadline - Date.now()) / 1000)}s`),
    onActive: () => events.push('active'),
    onIdle: () => events.push('idle'),
  });
  return { idle, events };
}

describe('IdleTimer (idle sign-out, keep me signed in off)', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-04T08:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  it('warns 60 s before the end and signs out after the whole period without input', () => {
    const { idle, events } = timer();
    idle.start();
    vi.advanceTimersByTime(29 * MINUTE - 1);
    expect(events).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(events).toEqual(['warning 60s']);
    expect(IDLE_WARNING_MS).toBe(60_000);
    vi.advanceTimersByTime(MINUTE - 1);
    expect(events).toEqual(['warning 60s']);
    vi.advanceTimersByTime(1);
    expect(events).toEqual(['warning 60s', 'idle']);
  });

  it('starts the period again on every input', () => {
    const { idle, events } = timer();
    idle.start();
    vi.advanceTimersByTime(20 * MINUTE);
    idle.input();
    vi.advanceTimersByTime(20 * MINUTE);
    expect(events).toEqual([]);
    vi.advanceTimersByTime(10 * MINUTE);
    expect(events).toEqual(['warning 60s', 'idle']);
  });

  it('input during the warning keeps the session and hides the warning', () => {
    const { idle, events } = timer();
    idle.start();
    vi.advanceTimersByTime(29.5 * MINUTE);
    idle.input();
    expect(events).toEqual(['warning 60s', 'active']);
    vi.advanceTimersByTime(29 * MINUTE);
    expect(events).toEqual(['warning 60s', 'active', 'warning 60s']);
  });

  it('a hidden tab counts as no input: input events are ignored while hidden', () => {
    const { idle, events } = timer();
    idle.start();
    idle.visibilityChanged(false);
    vi.advanceTimersByTime(20 * MINUTE);
    idle.input();
    vi.advanceTimersByTime(10 * MINUTE);
    expect(events).toEqual(['warning 60s', 'idle']);
  });

  it('signs out at once when the tab comes back after the period (timers of hidden tabs may be held back)', () => {
    const { idle, events } = timer();
    idle.start();
    idle.visibilityChanged(false);
    // The browser held the timers back: the clock moves, no timer fired.
    vi.setSystemTime(Date.now() + 45 * MINUTE);
    idle.visibilityChanged(true);
    expect(events).toEqual(['idle']);
    vi.advanceTimersByTime(60 * MINUTE);
    expect(events).toEqual(['idle']);
  });

  it('coming back before the end counts as activity', () => {
    const { idle, events } = timer();
    idle.start();
    idle.visibilityChanged(false);
    vi.advanceTimersByTime(20 * MINUTE);
    idle.visibilityChanged(true);
    vi.advanceTimersByTime(20 * MINUTE);
    expect(events).toEqual([]);
  });

  it('does nothing once stopped', () => {
    const { idle, events } = timer();
    idle.start();
    idle.stop();
    idle.input();
    vi.advanceTimersByTime(60 * MINUTE);
    expect(events).toEqual([]);
  });
});

describe('idleApplies', () => {
  const signedIn = { status: 'signedIn', me: {} } as unknown as SessionState;
  it('runs only for a signed-in session without "keep me signed in"', () => {
    expect(idleApplies(signedIn, false)).toBe(true);
    expect(idleApplies(signedIn, true)).toBe(false);
    for (const status of ['loading', 'signedOut', 'suspended', 'error', 'unavailable'] as const) {
      expect(idleApplies({ status } as SessionState, false), status).toBe(false);
    }
  });
});

describe('idleSettings (IDLE_SIGN_OUT_MINUTES, a public setting)', () => {
  it('defaults to 30 minutes', () => {
    expect(idleSettings({}).minutes).toBe(30);
  });
  it('reads whole minutes from 1 to 1440', () => {
    expect(idleSettings({ IDLE_SIGN_OUT_MINUTES: '15' }).minutes).toBe(15);
    expect(idleSettings({ IDLE_SIGN_OUT_MINUTES: '1440' }).minutes).toBe(1440);
  });
  it('falls back to 30 for a value that is not valid, and names the setting only', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const value of ['0', '1441', '-5', '2.5', 'abc', ' 10']) expect(idleSettings({ IDLE_SIGN_OUT_MINUTES: value }).minutes, value).toBe(30);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
  it('allows the test hook outside production only', () => {
    expect(idleSettings({ APP_ENV: 'staging' }).testHook).toBe(true);
    expect(idleSettings({ APP_ENV: 'development' }).testHook).toBe(true);
    expect(idleSettings({ APP_ENV: 'dev' }).testHook).toBe(true);
    expect(idleSettings({ APP_ENV: 'production' }).testHook).toBe(false);
    expect(idleSettings({}).testHook).toBe(false);
  });
});

describe('idleLimitMs', () => {
  it('is the configured minutes', () => {
    expect(idleLimitMs({ minutes: 30, testHook: true }, null)).toBe(30 * MINUTE);
  });
  it('the test hook can only shorten the period, and only where it is allowed', () => {
    expect(idleLimitMs({ minutes: 30, testHook: true }, '90')).toBe(90_000);
    expect(idleLimitMs({ minutes: 30, testHook: false }, '90')).toBe(30 * MINUTE);
    expect(idleLimitMs({ minutes: 1, testHook: true }, '3600')).toBe(MINUTE);
    for (const bad of ['', '0', '-1', 'x', '61.5']) expect(idleLimitMs({ minutes: 30, testHook: true }, bad), bad).toBe(30 * MINUTE);
  });
  it('never warns before the period starts: a short period still has a whole warning', () => {
    expect(idleLimitMs({ minutes: 30, testHook: true }, '61')).toBe(61_000);
  });
});
