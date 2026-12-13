'use client';

import { useEffect, useState } from 'react';
import { call, createApiClient } from '../../api/client';
import { isOlderBuild } from '../../lib/version';
import { useSession } from '../../state/session';

/**
 * Version gate (architecture 126: a reload prompt instead of the mobile forced-update screen): shown when this build
 * is below min_web_build of GET /app/config, or after any 426 UPGRADE_REQUIRED. A failed check shows nothing.
 */
export function VersionBanner() {
  const { config, store, locale, upgradeRequired, texts } = useSession();
  const [older, setOlder] = useState(false);

  useEffect(() => {
    // Without sign-in configured there is no App Check either: a plain public call.
    const api = store.publicApi ?? (config.apiBaseUrl && createApiClient({ baseUrl: config.apiBaseUrl, locale, buildId: config.buildId }));
    if (!api) return;
    let live = true;
    call(api.GET('/app/config', { params: { query: { platform: 'web' } } })).then(
      (appConfig) => live && setOlder(isOlderBuild(config.buildVersion, appConfig.min_web_build)),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [store, config.apiBaseUrl, config.buildId, config.buildVersion, locale]);

  if (!older && !upgradeRequired) return null;
  const t = texts.session;
  return (
    <div className="reload-banner" role="status">
      <p>{t.reloadBody}</p>
      <button type="button" className="button" onClick={() => window.location.reload()}>
        {t.reload}
      </button>
    </div>
  );
}
