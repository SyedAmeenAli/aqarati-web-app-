import { revalidatePath } from 'next/cache';
import { forgetLatestListings } from '../../../src/features/properties/latest';
import { googleIdTokenVerifier } from '../../../src/features/seo/google-id-token';
import { applyRevalidation, createCallerCheck, handleRevalidate } from '../../../src/features/seo/revalidate';
import { sitemapFeed } from '../../../src/features/seo/server';

// POST only (Next.js answers 405 to anything else). proxy.ts leaves this path alone; see src/features/seo/revalidate.ts.
export const dynamic = 'force-dynamic';

let allowed: ReturnType<typeof createCallerCheck> | undefined;

export function POST(request: Request): Promise<Response> {
  allowed ??= createCallerCheck({ verifier: googleIdTokenVerifier });
  return handleRevalidate(request, {
    allowed,
    revalidate: (paths) => applyRevalidation(paths, { revalidatePath: (path) => revalidatePath(path), forgetLatest: forgetLatestListings, feed: sitemapFeed }),
    log: (facts) => console.log(JSON.stringify({ severity: 'INFO', message: 'web revalidated', ...facts })),
  });
}
