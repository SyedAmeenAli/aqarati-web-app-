import { describe, expect, it } from 'vitest';
import { initialPushState, nextPushState, type PushState } from '../../src/features/push/state';

const start = (overrides: Partial<Parameters<typeof initialPushState>[0]> = {}) =>
  initialPushState({ configured: true, signedIn: true, supported: true, permission: 'default', optedIn: false, ...overrides });

describe('push opt-in: start', () => {
  it('is idle on a first visit: nothing is asked', () => {
    expect(start()).toBe('idle');
  });

  it('shows nothing on a server without push or without a session', () => {
    expect(start({ configured: false })).toBe('unavailable');
    expect(start({ signedIn: false })).toBe('unavailable');
  });

  it('explains when the browser has no push support', () => {
    expect(start({ supported: false })).toBe('unsupported');
    expect(start({ supported: false, permission: 'denied' })).toBe('unsupported');
  });

  it('is denied when the browser blocks notifications for the site', () => {
    expect(start({ permission: 'denied' })).toBe('denied');
    expect(start({ permission: 'denied', optedIn: true })).toBe('denied');
  });

  it('is granted only when this user opted in on this browser and the permission is still granted', () => {
    expect(start({ permission: 'granted', optedIn: true })).toBe('granted');
    expect(start({ permission: 'granted', optedIn: false })).toBe('idle');
    expect(start({ permission: 'default', optedIn: true })).toBe('idle');
  });
});

describe('push opt-in: transitions', () => {
  it('asks the browser only after a click on "Notify me"', () => {
    expect(nextPushState('idle', { type: 'click', permission: 'default' })).toBe('prompting');
    expect(nextPushState('failed', { type: 'click', permission: 'default' })).toBe('prompting');
  });

  it('skips the prompt when the site already has the permission', () => {
    expect(nextPushState('idle', { type: 'click', permission: 'granted' })).toBe('registering');
    expect(nextPushState('failed', { type: 'click', permission: 'granted' })).toBe('registering');
  });

  it('follows the answer of the prompt', () => {
    expect(nextPushState('prompting', { type: 'answered', permission: 'granted' })).toBe('registering');
    expect(nextPushState('prompting', { type: 'answered', permission: 'denied' })).toBe('denied');
    expect(nextPushState('prompting', { type: 'answered', permission: 'default' })).toBe('idle');
  });

  it('ends registered or failed', () => {
    expect(nextPushState('registering', { type: 'registered' })).toBe('granted');
    expect(nextPushState('registering', { type: 'failed' })).toBe('failed');
  });

  it('never asks again once denied, whatever happens', () => {
    for (const permission of ['default', 'granted', 'denied'] as const) {
      expect(nextPushState('denied', { type: 'click', permission })).toBe('denied');
      expect(nextPushState('denied', { type: 'answered', permission })).toBe('denied');
    }
    expect(nextPushState('denied', { type: 'registered' })).toBe('denied');
  });

  it('ignores clicks while busy, done, unsupported or unavailable', () => {
    for (const state of ['prompting', 'registering', 'granted', 'unsupported', 'unavailable'] as PushState[]) {
      expect(nextPushState(state, { type: 'click', permission: 'default' })).toBe(state);
    }
  });

  it('ignores events that do not belong to the state', () => {
    expect(nextPushState('idle', { type: 'answered', permission: 'granted' })).toBe('idle');
    expect(nextPushState('idle', { type: 'registered' })).toBe('idle');
    expect(nextPushState('granted', { type: 'failed' })).toBe('granted');
  });
});
