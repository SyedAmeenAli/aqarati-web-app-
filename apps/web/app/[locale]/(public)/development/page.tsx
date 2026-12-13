import { notFound, redirect } from 'next/navigation';
import { isLocale } from '../../../../src/lib/locale';

type Props = { params: Promise<{ locale: string }> };

/**
 * "Development & Building" is linked from the header, the landing page, the signed-in home and the sitemap as
 * /development, but its directory lives at /professionals. This sends the visitor there instead of a "not found".
 */
export default async function DevelopmentRedirect({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  redirect(`/${locale}/professionals`);
}
