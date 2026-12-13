import { describe, expect, it, vi } from 'vitest';
import type { RendererClient } from '../../src/api/server';
import { GATE_TIMEOUT_MS } from '../../src/features/properties/gate';
import { directoryGate } from '../../src/features/professionals/gate';
import { ORG_ID, PROJECT_ID } from './fixtures';

function renderer(answer: () => Promise<unknown>) {
  const lookup = vi.fn(answer);
  return { client: { get: vi.fn(), lookup } as unknown as RendererClient, lookup };
}
const found = (slug?: string) => async () => ({ found: true, body: { slug } });
const missing = async () => ({ found: false, details: [] });

describe('profile and project gate (proxy)', () => {
  it('passes the canonical profile and project URLs to the page', async () => {
    const { client, lookup } = renderer(found('gulf-builders'));
    await expect(directoryGate(`/en/professionals/${ORG_ID}/gulf-builders`, client)).resolves.toEqual({ kind: 'pass' });
    expect(lookup).toHaveBeenCalledWith('/professionals/{professional_id}', { locale: 'en', params: { professional_id: ORG_ID } }, { timeoutMs: GATE_TIMEOUT_MS });
    const project = renderer(found('bawshar-heights'));
    await expect(directoryGate(`/ar/projects/${PROJECT_ID}/bawshar-heights`, project.client)).resolves.toEqual({ kind: 'pass' });
    expect(project.lookup).toHaveBeenCalledWith('/projects/{project_id}', { locale: 'ar', params: { project_id: PROJECT_ID } }, { timeoutMs: GATE_TIMEOUT_MS });
  });

  it('redirects (301) a wrong or missing slug on a profile and on a project', async () => {
    const profile = renderer(found('gulf-builders'));
    await expect(directoryGate(`/ar/professionals/${ORG_ID}/old`, profile.client)).resolves.toEqual({ kind: 'redirect', location: `/ar/professionals/${ORG_ID}/gulf-builders` });
    await expect(directoryGate(`/en/professionals/${ORG_ID}`, profile.client)).resolves.toEqual({ kind: 'redirect', location: `/en/professionals/${ORG_ID}/gulf-builders` });
    const project = renderer(found('bawshar-heights'));
    await expect(directoryGate(`/en/projects/${PROJECT_ID}/old`, project.client)).resolves.toEqual({ kind: 'redirect', location: `/en/projects/${PROJECT_ID}/bawshar-heights` });
  });

  it('passes a suspended firm, a pending project and an unknown id to the page, which answers 404', async () => {
    const { client } = renderer(missing);
    await expect(directoryGate(`/en/professionals/${ORG_ID}/x`, client)).resolves.toEqual({ kind: 'pass' });
    await expect(directoryGate(`/en/projects/${PROJECT_ID}/x`, client)).resolves.toEqual({ kind: 'pass' });
  });

  it('never calls the API for a malformed id, another page, the directory itself or without the renderer', async () => {
    const { client, lookup } = renderer(found('x'));
    for (const path of ['/en/professionals/123/x', '/en/projects/abc', `/en/professionals/${ORG_ID.toUpperCase()}/x`, '/en/professionals', '/en', `/en/properties/${ORG_ID}/x`]) {
      await expect(directoryGate(path, client), path).resolves.toEqual({ kind: 'pass' });
    }
    await expect(directoryGate(`/en/professionals/${ORG_ID}/x`, null)).resolves.toEqual({ kind: 'pass' });
    expect(lookup).not.toHaveBeenCalled();
  });

  it('passes to the page when the API fails (the page then shows the error page)', async () => {
    const { client } = renderer(async () => {
      throw new Error('down');
    });
    await expect(directoryGate(`/en/professionals/${ORG_ID}/x`, client)).resolves.toEqual({ kind: 'pass' });
  });
});
