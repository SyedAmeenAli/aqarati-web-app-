import type { Metadata } from 'next';
import { ProfileCover } from '../../../../../../src/components/public/ProfileCover';
import { notFound, permanentRedirect } from 'next/navigation';
import { locationLine } from '../../../../../../src/components/public/PropertyCard';
import { JsonLdScript } from '../../../../../../src/features/professionals/JsonLdScript';
import { projectJsonLd } from '../../../../../../src/features/professionals/json-ld';
import { readProject, readProjectUnits } from '../../../../../../src/features/professionals/read';
import { canonicalDetailPath, detailSlugRedirect } from '../../../../../../src/features/professionals/routes';
import { withoutContactDetails } from '../../../../../../src/features/professionals/text';
import { UnitsTable } from '../../../../../../src/features/professionals/UnitsTable';
import { builderLabel } from '../../../../../../src/features/professionals/units';
import { ListingMap } from '../../../../../../src/features/properties/ListingMap';
import { isMediaUrl } from '../../../../../../src/features/properties/listing';
import { formatCount } from '../../../../../../src/lib/format';
import { isLocale } from '../../../../../../src/lib/locale';
import { messages } from '../../../../../../src/lib/messages';
import { mapsBrowserKey, mediaPublicOrigin } from '../../../../../../src/lib/public-config';
import { PRIVATE_ROBOTS, publicMetadata, siteOrigin } from '../../../../../../src/lib/seo';

// A developer project (architecture 126.1): public data from the renderer, the same HTML for every visitor, kept by
// the CDN for one HTML TTL (proxy.ts). proxy.ts answers 301 for a wrong or missing slug; this page shows the project
// or the not-found page (404: unknown, malformed, pending review, or its developer is suspended).

type Props = { params: Promise<{ locale: string; id: string; slug?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const { professionals: t, listing, header } = messages(locale);
  const read = await readProject(locale, id);
  if (read.kind !== 'found') return { robots: PRIVATE_ROBOTS };
  const { body: project } = read;
  const path = canonicalDetailPath('projects', locale, project.id, project.slug).slice(`/${locale}`.length);
  const description = t.projectMeta
    .replace('{type}', listing.types[project.property_type])
    .replace('{place}', locationLine(project.location_names, locale))
    .replace('{developer}', withoutContactDetails(project.professional.name));
  return publicMetadata({ locale, path, title: `${withoutContactDetails(project.name)} | ${header.brand}`, description, siteName: header.brand });
}

export default async function ProjectPage({ params }: Props) {
  const { locale, id, slug = [] } = await params;
  if (!isLocale(locale)) notFound();
  const read = await readProject(locale, id);
  if (read.kind !== 'found') notFound();
  const { body: project } = read;
  const redirectTo = detailSlugRedirect({ locale, section: 'projects', id: project.id, slug }, project.slug);
  // The proxy answers 301; a client-router request lands here (308).
  if (redirectTo) permanentRedirect(redirectTo);
  // A construction company's project never has units: no call for it.
  const units = project.owner_type === 'construction' ? { kind: 'found' as const, body: { items: [] } } : await readProjectUnits(locale, project.id);
  // The project was public a moment ago and is not now: never a 200.
  if (units.kind !== 'found') notFound();

  const { professionals: t, listing } = messages(locale);
  const path = canonicalDetailPath('projects', locale, project.id, project.slug);
  const developer = project.professional;
  const developerPath = canonicalDetailPath('professionals', locale, developer.id, undefined);
  const origin = siteOrigin();
  const media = mediaPublicOrigin();
  const mapsKey = mapsBrowserKey();
  const logo = developer.logo_url && isMediaUrl(developer.logo_url, media) ? developer.logo_url : null;
  const area = (value: number) => listing.sqm.replace('{count}', formatCount(value, locale));
  const rows: [string, string][] = [
    [listing.propertyType, listing.types[project.property_type]],
    ...(project.bedrooms !== null ? [[listing.bedrooms, formatCount(project.bedrooms, locale)] as [string, string]] : []),
    ...(project.bathrooms !== null ? [[listing.bathrooms, formatCount(project.bathrooms, locale)] as [string, string]] : []),
    ...(project.area_sqm !== null ? [[listing.builtUp, area(project.area_sqm)] as [string, string]] : []),
    ...(project.land_sqm !== null ? [[listing.plot, area(project.land_sqm)] as [string, string]] : []),
  ];

  return (
    <main id="main" className="page project">
      <JsonLdScript data={projectJsonLd(project, locale, origin ? new URL(path, origin).href : path, origin ? new URL(developerPath, origin).href : developerPath, media)} />

      <header className="project__head">
        <ProfileCover kind="development" id={project.id} />
        <h1>{withoutContactDetails(project.name)}</h1>
        <p className="project__place">{locationLine(project.location_names, locale)}</p>
      </header>

      <section className="project__section" aria-labelledby="details-title">
        <h2 id="details-title">{t.projectDetails}</h2>
        <table className="facts">
          <tbody>
            {rows.map(([name, value]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="project__section" aria-labelledby="location-title">
        <h2 id="location-title">{t.location}</h2>
        <p>{locationLine(project.location_names, locale)}</p>
        {mapsKey ? <ListingMap apiKey={mapsKey} point={project.location} label={t.projectMap} errorText={listing.mapError} /> : null}
      </section>

      <UnitsTable units={units.body.items} locale={locale} texts={t} />

      <section className="project__section developer" aria-labelledby="developer-title">
        <h2 id="developer-title">{builderLabel(project.owner_type, t)}</h2>
        <article className="developer-card">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks
            <img className="developer-card__logo" src={logo} alt={t.logoAlt.replace('{name}', withoutContactDetails(developer.name))} width={64} height={64} loading="lazy" decoding="async" />
          ) : null}
          <div>
            <p className="developer-card__name">{withoutContactDetails(developer.name)}</p>
            <p>
              <a href={developerPath}>{t.viewProfile}</a>
            </p>
          </div>
        </article>
      </section>
    </main>
  );
}
