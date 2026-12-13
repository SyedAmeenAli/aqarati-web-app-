// Checked by npm run typecheck (tsc), never run: the renderer client accepts only the allow-listed public GET
// operations. Each @ts-expect-error fails the type check if that call starts to compile.
import type { RendererClient } from '../../src/api/server';

declare const client: RendererClient;

export async function allowed() {
  await client.get('/properties', { locale: 'en', query: { sort: 'newest', limit: 8 } });
  await client.get('/public/sitemap', { locale: 'en' });
}

export async function refused() {
  // @ts-expect-error the account of a user is never read by the renderer
  await client.get('/me', { locale: 'en' });
  // @ts-expect-error sponsored banners are not rendered on the server
  await client.get('/ads', { locale: 'en' });
  // @ts-expect-error owner scope
  await client.get('/me/listings', { locale: 'en' });
  // @ts-expect-error admin scope
  await client.get('/admin/queue', { locale: 'en' });
  // @ts-expect-error a query parameter the operation does not have
  await client.get('/properties', { locale: 'en', query: { owner_id: 'x' } });
  // @ts-expect-error no other method exists
  await client.post('/properties', { locale: 'en' });
}
