// The "Notify me" control's states (T329). The browser prompt is shown only from a click (prompting); once the
// site is denied, nothing asks again: the page explains how to allow it in the browser.

export type Permission = 'default' | 'granted' | 'denied';

/**
 * unavailable: no push on this server or no session (nothing shown) · unsupported: the browser has no web push ·
 * idle: "Notify me" · prompting: the browser prompt is open · registering: token and POST /me/devices ·
 * granted: on in this browser · denied: blocked in the browser · failed: the registration failed (retry).
 */
export type PushState = 'unavailable' | 'unsupported' | 'idle' | 'prompting' | 'registering' | 'granted' | 'denied' | 'failed';

export type PushEvent =
  | { type: 'click'; permission: Permission }
  | { type: 'answered'; permission: Permission }
  | { type: 'registered' }
  | { type: 'failed' };

export function initialPushState(input: { configured: boolean; signedIn: boolean; supported: boolean; permission: Permission; optedIn: boolean }): PushState {
  if (!input.configured || !input.signedIn) return 'unavailable';
  if (!input.supported) return 'unsupported';
  if (input.permission === 'denied') return 'denied';
  return input.optedIn && input.permission === 'granted' ? 'granted' : 'idle';
}

export function nextPushState(state: PushState, event: PushEvent): PushState {
  switch (event.type) {
    case 'click':
      if (state !== 'idle' && state !== 'failed') return state;
      if (event.permission === 'denied') return 'denied';
      return event.permission === 'granted' ? 'registering' : 'prompting';
    case 'answered':
      if (state !== 'prompting') return state;
      return event.permission === 'granted' ? 'registering' : event.permission === 'denied' ? 'denied' : 'idle';
    case 'registered':
      return state === 'registering' ? 'granted' : state;
    case 'failed':
      return state === 'registering' ? 'failed' : state;
  }
}
