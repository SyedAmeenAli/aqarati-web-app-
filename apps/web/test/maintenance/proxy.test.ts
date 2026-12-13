import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { proxyWithGate, siteGate } from '../../proxy';
import type { RendererClient } from '../../src/api/server';
import { BROKER_ID, PROVIDER_ID } from './fixtures';

const request = (path: string) => new NextRequest(new URL(path, 'https://www.example.test'));

describe('proxy: maintenance and broker pages', () => {
  it('lets the CDN keep the category, provider and broker pages for one TTL', async () => {
    const proxy = proxyWithGate(async () => ({ kind: 'pass' }));
    for (const path of ['/en/maintenance', '/ar/maintenance/plumber?wilayat_id=x', `/en/maintenance/providers/${PROVIDER_ID}/blue-pipe`, '/en/brokers', `/ar/brokers/${BROKER_ID}/salim-a`]) {
      expect((await proxy(request(path))).headers.get('cache-control'), path).toBe('public, s-maxage=300, stale-while-revalidate=300');
    }
  });

  it('answers 301 for a wrong provider or broker slug, keeping the query, with no cookie', async () => {
    for (const [path, slug, location] of [
      [`/en/maintenance/providers/${PROVIDER_ID}/old?utm=1`, 'blue-pipe', `https://www.example.test/en/maintenance/providers/${PROVIDER_ID}/blue-pipe?utm=1`],
      [`/ar/brokers/${BROKER_ID}?utm=1`, 'salim-a', `https://www.example.test/ar/brokers/${BROKER_ID}/salim-a?utm=1`],
    ] as const) {
      const lookup = vi.fn(async () => ({ found: true, body: { slug } }));
      const response = await proxyWithGate(siteGate({ get: vi.fn(), lookup } as unknown as RendererClient))(request(path));
      expect(response.status, path).toBe(301);
      expect(response.headers.get('location')).toBe(location);
      expect(response.headers.get('cache-control')).toMatch(/^public, s-maxage=\d+/);
      expect(response.headers.get('set-cookie')).toBeNull();
    }
  });
});
