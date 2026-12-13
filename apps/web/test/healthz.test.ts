import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../app/healthz/route';

afterEach(() => vi.unstubAllEnvs());

describe('GET /healthz', () => {
  it('answers 200 with the status and the build only', async () => {
    vi.stubEnv('BUILD_ID', 'abc1234');
    const response = GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok', build: 'abc1234' });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('reports a local build when no build ID is set', async () => {
    vi.stubEnv('BUILD_ID', '');
    expect(await GET().json()).toEqual({ status: 'ok', build: 'local' });
  });
});
