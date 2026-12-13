import { serializeJsonLd } from '../properties/json-ld';

/** Structured data for a page: JSON-LD of public fields, escaped for a script element. */
export function JsonLdScript({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger -- JSON-LD from public fields only, escaped so no profile or project text can end the element (properties/json-ld.ts)
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
