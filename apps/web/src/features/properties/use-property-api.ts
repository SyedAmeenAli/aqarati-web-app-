'use client';

import { useMemo } from 'react';
import { createApiClient, type ApiClient } from '../../api/client';
import type { Locale } from '../../lib/locale';
import type { PublicConfig } from '../../lib/public-config';

/** The page's App Check token, read through the session's Firebase app (its own chunk, loaded on the first call). */
async function appCheckToken(config: PublicConfig): Promise<string | null> {
  const { portFor } = await import('../../state/session');
  return (await portFor(config)?.appCheckToken()) ?? null;
}

/**
 * The browser's API client for the results ("load more", the map area): anonymous calls (no ID token, even when
 * signed in) that carry the App Check token when App Check is on. Null when the API is not configured.
 */
export function usePropertyApi(config: PublicConfig, locale: Locale): ApiClient | null {
  return useMemo(() => {
    if (!config.apiBaseUrl) return null;
    const appCheck = config.firebase?.appCheck ? () => appCheckToken(config) : undefined;
    return createApiClient({
      baseUrl: config.apiBaseUrl,
      locale,
      buildId: config.buildId,
      session: { idToken: async () => null, refreshIdToken: async () => null, appCheckToken: appCheck },
    });
  }, [config, locale]);
}
