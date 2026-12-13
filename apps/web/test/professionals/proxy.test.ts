import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { proxyWithGate, siteGate } from '../../proxy';
import type { RendererClient } from '../../src/api/server';
import { ORG_ID, PROJECT_ID } from './fixtures';

const request = (path: string) => new NextRequest(new URL(path, 'https://www.example.test'));

describe('proxy: new public pages', () => {
  it('lets the CDN keep the directory, profile and project pages for one TTL', async () => {
    const proxy = proxyWithGate(async () => ({ kind: 'pass' }));
    for (const path of ['/en/professionals', '/ar/professionals?type=development', `/en/professionals/${ORG_ID}/gulf-builders`, `/ar/projects/${PROJECT_ID}/bawshar-heights`]) {
      expect((await proxy(request(path))).headers.get('cache-control'), path).toBe('public, s-maxage=300, stale-while-revalidate=300');
    }
  });

  it('keeps every other new-looking path private', async () => {
    const proxy = proxyWithGate(async () => ({ kind: 'pass' }));
    for (const path of ['/en/professional', '/en/project/x', '/en/professionals-admin', '/en/workspace/professionals']) {
      expect((await proxy(request(path))).headers.get('cache-control'), path).toBe('private, no-store');
    }
  });

  it('answers 301 for a wrong slug with the public cache header, and sets no cookie', async () => {
    const lookup = vi.fn(async () => ({ found: true, body: { slug: 'gulf-builders' } }));
    const gate = siteGate({ get: vi.fn(), lookup } as unknown as RendererClient);
    const response = await proxyWithGate(gate)(request(`/en/professionals/${ORG_ID}/old?utm=1`));
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(`https://www.example.test/en/professionals/${ORG_ID}/gulf-builders?utm=1`);
    expect(response.headers.get('cache-control')).toMatch(/^public, s-maxage=\d+/);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('still answers the listing detail rules (the listing gate runs first)', async () => {
    const lookup = vi.fn(async () => ({ found: true, body: { slug: 'listing-1' } }));
    const gate = siteGate({ get: vi.fn(), lookup } as unknown as RendererClient);
    expect(await gate('/en/properties/0192f3a1-7b2c-7d4e-9f10-000000000101/old')).toEqual({ kind: 'redirect', location: '/en/properties/0192f3a1-7b2c-7d4e-9f10-000000000101/listing-1' });
    expect(await gate('/en/brokers/x')).toEqual({ kind: 'pass' });
    expect(lookup).toHaveBeenCalledTimes(1);
  });
});
