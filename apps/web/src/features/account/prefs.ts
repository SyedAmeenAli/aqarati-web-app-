/** Display preferences kept on this device only (a cookie, ADR-037: no browser storage) (as the app's Appearance settings): nothing here is sent anywhere. */
export const TEXT_SCALES = ['1', '1.15', '1.3'] as const;
export type TextScale = (typeof TEXT_SCALES)[number];
export interface DisplayPrefs {
  textScale: TextScale;
  reducedMotion: boolean;
}
export const DEFAULT_PREFS: DisplayPrefs = { textScale: '1', reducedMotion: false };
export const PREFS_EVENT = 'aqarati-display-changed';

const COOKIE = 'aqarati_display';

/** Read from a cookie the browser writes itself, like the language choice: "<scale>.<m|f>", never sent as an account value. */
export function readPrefs(): DisplayPrefs {
  const value = document.cookie.split('; ').find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
  const [scale = '', motion = ''] = value.split('_');
  return {
    textScale: TEXT_SCALES.includes(scale as TextScale) ? (scale as TextScale) : '1',
    reducedMotion: motion === 'r',
  };
}

export function applyPrefs(prefs: DisplayPrefs) {
  const root = document.documentElement;
  root.dataset.textScale = prefs.textScale;
  root.dataset.motion = prefs.reducedMotion ? 'reduced' : 'full';
}

export function savePrefs(prefs: DisplayPrefs) {
  document.cookie = `${COOKIE}=${prefs.textScale}_${prefs.reducedMotion ? 'r' : 'f'}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
  applyPrefs(prefs);
  window.dispatchEvent(new Event(PREFS_EVENT));
}
