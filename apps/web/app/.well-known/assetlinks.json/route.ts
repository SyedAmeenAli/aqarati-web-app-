import { appLinkResponse, assetLinks } from '../../../src/features/seo/app-links';
import { htmlTtlSeconds } from '../../../src/lib/cache';

export const dynamic = 'force-dynamic';

export function GET(): Response {
  return appLinkResponse(assetLinks(), htmlTtlSeconds());
}
