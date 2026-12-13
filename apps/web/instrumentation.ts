// DEMO BACKEND ONLY (DEMO_BACKEND=1): starts the stand-in renderer API next to the web server, so the public pages
// have synthetic listings, brokers and providers to show. Nothing runs without the flag.
export async function register() {
  if (process.env.DEMO_BACKEND !== '1' || process.env.NEXT_RUNTIME !== 'nodejs') return;
  process.env.FAKE_RENDERER_PORT ??= '3199';
  await import('./e2e/public/fake-renderer-api.mjs');
}
