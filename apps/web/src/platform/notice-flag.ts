// The storage notice's "seen" flag (decision #54). A fixed, non-personal value, so it may live in localStorage,
// which the lint rule otherwise keeps for nothing (no token, no personal data in browser storage).
const KEY = 'aqarati.storageNoticeSeen';

/** Whether the notice was closed in this browser; true when storage is off (the notice then never nags). */
export function noticeSeen(): boolean {
  try {
    // eslint-disable-next-line no-restricted-properties -- a fixed non-personal flag (see above)
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function markNoticeSeen(): void {
  try {
    // eslint-disable-next-line no-restricted-properties -- a fixed non-personal flag (see above)
    window.localStorage.setItem(KEY, '1');
  } catch {
    // Storage off: the notice shows again on the next visit.
  }
}
