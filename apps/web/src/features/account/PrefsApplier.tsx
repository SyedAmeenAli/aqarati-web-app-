'use client';

import { useEffect } from 'react';
import { applyPrefs, readPrefs } from './prefs';

/** Applies this device's saved display preferences (text size, reduced motion) to every page. */
export function PrefsApplier() {
  useEffect(() => {
    applyPrefs(readPrefs());
  }, []);
  return null;
}
