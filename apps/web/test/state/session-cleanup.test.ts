import { describe, expect, it } from 'vitest';
import { clearDrafts, registerSignOutCleanup, signOutCleanups } from '../../src/state/session-cleanup';

describe('session clean-up', () => {
  it('runs what registered until it unregisters', async () => {
    const cleared: string[] = [];
    const unregister = registerSignOutCleanup(async () => void cleared.push('query cache'));
    for (const cleanup of signOutCleanups()) await cleanup();
    expect(cleared).toEqual(['query cache']);
    unregister();
    expect(signOutCleanups()).toEqual([]);
  });

  it('clears drafts without failing where there is no IndexedDB (server, old browsers)', async () => {
    await expect(clearDrafts()).resolves.toBeUndefined();
  });
});
