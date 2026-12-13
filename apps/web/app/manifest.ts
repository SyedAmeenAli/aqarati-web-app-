import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MetadataRoute } from 'next';

// Web app manifest (install name, icon, colours). No service worker: no offline mode. Built once at build time;
// the colours come from the design tokens (tokens/tokens.css, copied by tokens/sync.mjs before the build).
function token(name: string): string {
  const css = readFileSync(join(process.cwd(), 'tokens', 'tokens.css'), 'utf8');
  const value = new RegExp(String.raw`--${name}:\s*(#[0-9a-fA-F]{3,8})\s*;`).exec(css)?.[1];
  if (!value) throw new Error(`manifest: design token --${name} not found`);
  return value;
}

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Aqarati',
    short_name: 'Aqarati',
    description: 'Verified real estate in Oman. Every listing is reviewed before it goes live.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: token('color-light-background-primary'),
    theme_color: token('color-light-brand-primary'),
    icons: [{ src: '/brand/aqarati-mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
