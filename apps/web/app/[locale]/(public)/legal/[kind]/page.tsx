import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { LegalBlock } from '../../../../../src/features/legal/markdown';
import { isLegalKind, LEGAL_KINDS } from '../../../../../src/features/legal/source';
import { legalText } from '../../../../../src/features/legal/texts';
import { isLocale, LOCALES } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';
import { publicMetadata } from '../../../../../src/lib/seo';

type Props = { params: Promise<{ locale: string; kind: string }> };

// Terms and Privacy only: any other kind is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.flatMap((locale) => LEGAL_KINDS.map((kind) => ({ locale, kind })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, kind } = await params;
  if (!isLocale(locale) || !isLegalKind(kind)) return {};
  const { title } = legalText(kind, locale);
  const { legal, header } = messages(locale);
  return publicMetadata({ locale, path: `/legal/${kind}`, title, description: legal.description.replace('{title}', title), siteName: header.brand });
}

function Block({ block }: { block: LegalBlock }) {
  switch (block.kind) {
    case 'heading': {
      const Heading = (['h1', 'h2', 'h3'] as const)[block.level - 1]!;
      return <Heading>{block.text}</Heading>;
    }
    case 'paragraph':
      return <p>{block.text}</p>;
    case 'list':
      return (
        <ul>
          {block.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      );
  }
}

/** The app's Terms or Privacy text (built into the server bundle, src/features/legal), rendered as plain text. */
export default async function LegalPage({ params }: Props) {
  const { locale, kind } = await params;
  if (!isLocale(locale) || !isLegalKind(kind)) notFound();
  const { blocks } = legalText(kind, locale);
  return (
    <main id="main" className="page page--narrow legal">
      {blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </main>
  );
}
