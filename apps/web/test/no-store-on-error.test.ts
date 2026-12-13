import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import '../scripts/no-store-on-error.mjs';

const routes: Record<string, (res: ServerResponse) => void> = {
  '/set-then-500': (res) => {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=300');
    res.statusCode = 500;
    res.end('error');
  },
  '/writehead-object': (res) => {
    res.writeHead(503, { 'cache-control': 'public, s-maxage=300' }).end();
  },
  '/writehead-array': (res) => {
    res.writeHead(502, ['Cache-Control', 'public, s-maxage=300']).end();
  },
  '/ok': (res) => {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=300');
    res.end('ok');
  },
  '/not-found': (res) => {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=300');
    res.statusCode = 404;
    res.end();
  },
};

const server = createServer((req, res) => routes[req.url ?? '']?.(res));
let base = '';

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const cacheControl = async (path: string) => (await fetch(`${base}${path}`)).headers.get('cache-control');

describe('no-store on server errors', () => {
  it('replaces the public cache header of a failed page with no-store', async () => {
    expect(await cacheControl('/set-then-500')).toBe('no-store');
  });

  it('also when the header is given to writeHead as an object or a flat array', async () => {
    expect(await cacheControl('/writehead-object')).toBe('no-store');
    expect(await cacheControl('/writehead-array')).toBe('no-store');
  });

  it('leaves successful and 404 answers alone', async () => {
    expect(await cacheControl('/ok')).toBe('public, s-maxage=300, stale-while-revalidate=300');
    expect(await cacheControl('/not-found')).toBe('public, s-maxage=300, stale-while-revalidate=300');
  });
});
