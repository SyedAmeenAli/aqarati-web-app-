import { sitemapFileResponse } from '../../../src/features/seo/sitemap-routes';
import { sitemapDeps } from '../../../src/features/seo/server';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }): Promise<Response> {
  return sitemapFileResponse((await params).file, sitemapDeps());
}
