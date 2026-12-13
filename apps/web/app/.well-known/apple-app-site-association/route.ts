import { appLinkResponse, appleAppSiteAssociation } from '../../../src/features/seo/app-links';
import { htmlTtlSeconds } from '../../../src/lib/cache';

// Read per request: the same image runs with and without the app settings.
export const dynamic = 'force-dynamic';

export function GET(): Response {
  return appLinkResponse(appleAppSiteAssociation(), htmlTtlSeconds());
}
