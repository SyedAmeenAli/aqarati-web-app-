import type { MetadataRoute } from 'next';
import { robotsFor } from '../src/features/seo/robots';

// Read per request: the same image runs on staging (never indexed) and in production.
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return robotsFor();
}
