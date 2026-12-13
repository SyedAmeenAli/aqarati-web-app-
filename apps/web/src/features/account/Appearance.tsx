'use client';

import { useSyncExternalStore } from 'react';
import { useSession } from '../../state/session';
import { DEFAULT_PREFS, PREFS_EVENT, readPrefs, savePrefs, TEXT_SCALES, type DisplayPrefs, type TextScale } from './prefs';

function subscribe(listener: () => void) {
  window.addEventListener(PREFS_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(PREFS_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

/** Appearance, as the app's settings: text size and reduced motion, kept on this device. */
export function Appearance() {
  const { texts } = useSession();
  const t = texts.account;
  const raw = useSyncExternalStore(subscribe, () => JSON.stringify(readPrefs()), () => JSON.stringify(DEFAULT_PREFS));
  const prefs = JSON.parse(raw) as DisplayPrefs;
  const change = (next: DisplayPrefs) => savePrefs(next);
  const labels: Record<TextScale, string> = { '1': t.textStandard, '1.15': t.textLarge, '1.3': t.textLarger };
  return (
    <section className="account-section" id="appearance" aria-labelledby="account-appearance">
      <h2 id="account-appearance">{t.appearanceTitle}</h2>
      <p className="hint">{t.appearanceHint}</p>
      <fieldset className="pill-group">
        <legend>{t.textSize}</legend>
        <div className="pill-group__row">
          {TEXT_SCALES.map((scale) => (
            <button key={scale} type="button" className="pill" aria-pressed={prefs.textScale === scale} onClick={() => change({ ...prefs, textScale: scale })}>
              {labels[scale]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="field field--check field--switch account-switch">
        <input id="pref-motion" type="checkbox" checked={prefs.reducedMotion} onChange={(event) => change({ ...prefs, reducedMotion: event.target.checked })} />
        <label htmlFor="pref-motion">
          <strong>{t.reduceMotion}</strong>
          <span className="hint">{t.reduceMotionHint}</span>
        </label>
      </div>
      <p className="hint">{t.deviceOnly}</p>
    </section>
  );
}
