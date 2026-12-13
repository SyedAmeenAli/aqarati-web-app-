import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { Pagination } from '../../../../src/components/public/Pagination';
import { readLocations, type LocationTree } from '../../../../src/features/professionals/read';
import { ActiveFilters, type ActiveChip } from '../../../../src/features/properties/ActiveFilters';
import { FilterPanel } from '../../../../src/features/properties/FilterPanel';
import { FilterSelect } from '../../../../src/features/properties/FilterSelect';
import { PropertyResults } from '../../../../src/features/properties/PropertyResults';
import { LOCATIONS_KEEP_MS, readResults } from '../../../../src/features/properties/results';
import { resultsMetadata } from '../../../../src/features/properties/results-metadata';
import {
  CATEGORIES,
  LISTING_TYPES,
  normalizePlaces,
  omit,
  parseSearch,
  PROPERTY_TYPES,
  resetHref,
  searchHref,
  searchParams,
  SORTS,
  type PropertySearch,
} from '../../../../src/features/properties/search';
import { formatCount } from '../../../../src/lib/format';
import { isLocale, type Locale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';
import { mapsBrowserKey, mapsMapId, publicConfig } from '../../../../src/lib/public-config';

// Property results (architecture 124.1–124.2, 126.1): the query of GET /properties is the page's URL, so back,
// refresh and share give the same view. The first page comes from the renderer (public scope); "load more" and the
// map area are read in the browser. A URL with an unknown parameter or an invalid value redirects to its clean form.
// Only category and listing type pages (optionally with a governorate) are indexed (results-metadata.ts).

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const placeName = (place: { name_en: string; name_ar: string }, locale: Locale) => (locale === 'ar' ? place.name_ar : place.name_en);

/** "Residential properties for rent in Muscat": the page's heading and title from its category, purpose and governorate. */
function heading(locale: Locale, search: PropertySearch, tree: LocationTree | null): string {
  const t = messages(locale).results;
  const what = search.category ? t.categoryTitles[search.category] : t.titleAny;
  const title = search.listing_type ? `${what} ${t.dealTitles[search.listing_type]}` : what;
  const governorate = tree?.governorates.find((item) => item.id === search.governorate_id);
  return governorate ? t.titleIn.replace('{title}', title).replace('{place}', placeName(governorate, locale)) : title;
}

export async function generateMetadata({ params, searchParams: query }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { results: t, header } = messages(locale);
  const search = parseSearch(await query).search;
  const tree = await readLocations(locale, LOCATIONS_KEEP_MS);
  return resultsMetadata({ locale, search, title: `${heading(locale, search, tree)} | ${header.brand}`, description: t.metaDescription, siteName: header.brand });
}

/** Price inputs show the URL's value without trailing zero decimals. */
const priceValue = (price: string | undefined) => price?.replace(/\.?0+$/, '') ?? '';

function Filters({ locale, search, tree }: { locale: Locale; search: PropertySearch; tree: LocationTree | null }) {
  const { results: t, listing } = messages(locale);
  const governorate = tree?.governorates.find((item) => item.id === search.governorate_id);
  const wilayats = governorate ? governorate.wilayats : (tree?.governorates.flatMap((item) => item.wilayats) ?? []);
  const areas = wilayats.find((item) => item.id === search.wilayat_id)?.areas ?? [];
  const select = (name: keyof PropertySearch, label: string, options: { id: string; label: string }[], variant: 'menu' | 'chips' = 'menu') => (
    <FilterSelect key={name} id={`filter-${name}`} name={name} label={label} anyLabel={t.any} options={options} defaultValue={search[name] === undefined ? '' : String(search[name])} variant={variant} />
  );
  const text = (name: 'price_min' | 'price_max' | 'land_min' | 'build_min', label: string, value: string, hint?: string, describedBy?: string, short?: string) => (
    <div className="field field--input" key={name}>
      <label htmlFor={`filter-${name}`}>
        {short ?? label}
      </label>
      <input id={`filter-${name}`} name={name} aria-label={short ? label : undefined} type="text" inputMode={name.startsWith('price') ? 'decimal' : 'numeric'} autoComplete="off" defaultValue={value} aria-describedby={hint ? `filter-${name}-hint` : describedBy} />
      {hint ? (
        <p id={`filter-${name}-hint`} className="field__hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
  const counts = (current: number | undefined) =>
    [...new Set([1, 2, 3, 4, 5, ...(current ? [current] : [])])].sort((a, b) => a - b).map((value) => ({ id: String(value), label: t.atLeast.replace('{count}', formatCount(value, locale)), chip: `${formatCount(value, locale)}+` }));
  const hidden = (['bbox', 'broker_id', 'view'] as const).filter((name) => search[name] !== undefined);
  return (
    <form className="filters" method="get" action={`/${locale}/properties`} aria-labelledby="filters-title">
      <div className="filter-group filter-group--segment">{select('listing_type', t.listingType, LISTING_TYPES.map((id) => ({ id, label: listing.purposes[id] })), 'chips')}</div>
      <div className="filter-group filter-group--place">
        <h3 className="filter-group__title">{t.location}</h3>
        {tree ? select('governorate_id', t.governorate, tree.governorates.map((item) => ({ id: item.id, label: placeName(item, locale) }))) : null}
        {tree ? select('wilayat_id', t.wilayat, wilayats.map((item) => ({ id: item.id, label: placeName(item, locale) }))) : null}
        {tree && search.wilayat_id && areas.length > 0 ? select('area_id', t.area, areas.map((item) => ({ id: item.id, label: placeName(item, locale) }))) : null}
      </div>
      <div className="filter-group filter-group--tiles">
        <h3 className="filter-group__title">{t.propertyGroup}</h3>
        {select('category', t.category, CATEGORIES.map((id) => ({ id, label: listing.categories[id] })), 'chips')}
        {select('property_type', t.propertyType, PROPERTY_TYPES.map((id) => ({ id, label: listing.types[id] })), 'chips')}
      </div>
      <div className="filter-group filter-group--pair">
        <h3 className="filter-group__title">{t.priceGroup}</h3>
        {text('price_min', t.priceMin, priceValue(search.price_min), t.digitsHint, undefined, t.minShort)}
        {text('price_max', t.priceMax, priceValue(search.price_max), undefined, 'filter-price_min-hint', t.maxShort)}
      </div>
      <details className="filter-fold" open={Boolean(search.beds || search.baths)}>
        <summary>{t.specs}</summary>
        <div className="filter-group">
          {select('beds', t.beds, counts(search.beds), 'chips')}
          {select('baths', t.baths, counts(search.baths), 'chips')}
        </div>
      </details>
      <details className="filter-fold" open={Boolean(search.land_min || search.build_min)}>
        <summary>{t.areaGroup}</summary>
        <div className="filter-group filter-group--pair">
          {text('land_min', t.landMin, search.land_min ? String(search.land_min) : '')}
          {text('build_min', t.buildMin, search.build_min ? String(search.build_min) : '')}
        </div>
      </details>
      <details className="filter-fold" open={Boolean(search.broker || search.sort)}>
        <summary>{t.moreFilters}</summary>
        <div className="filter-group">
          <div className="field field--check field--switch">
            <input id="filter-broker" name="broker" type="checkbox" value="true" defaultChecked={search.broker === true} />
            <label htmlFor="filter-broker">{t.broker}</label>
          </div>
          {select('sort', t.sort, SORTS.map((id) => ({ id, label: t.sorts[id] })))}
        </div>
      </details>
      {hidden.map((name) => (
        <input key={name} type="hidden" name={name} value={String(search[name])} />
      ))}
      <div className="filters__actions">
        <button type="submit" className="button">
          {t.apply}
        </button>
        <a href={resetHref(locale, search)}>{t.reset}</a>
      </div>
    </form>
  );
}

function activeChips(locale: Locale, search: PropertySearch, tree: LocationTree | null): ActiveChip[] {
  const { results: t, listing } = messages(locale);
  const governorate = tree?.governorates.find((item) => item.id === search.governorate_id);
  const wilayat = (governorate ? governorate.wilayats : (tree?.governorates.flatMap((item) => item.wilayats) ?? [])).find((item) => item.id === search.wilayat_id);
  const area = wilayat?.areas.find((item) => item.id === search.area_id);
  const chips: ActiveChip[] = [];
  if (search.listing_type) chips.push({ key: 'listing_type', label: listing.purposes[search.listing_type] });
  if (search.category) chips.push({ key: 'category', label: listing.categories[search.category] });
  if (search.property_type) chips.push({ key: 'property_type', label: listing.types[search.property_type] });
  if (governorate) chips.push({ key: 'governorate_id', label: placeName(governorate, locale) });
  if (wilayat) chips.push({ key: 'wilayat_id', label: placeName(wilayat, locale) });
  if (area) chips.push({ key: 'area_id', label: placeName(area, locale) });
  if (search.price_min) chips.push({ key: 'price_min', label: `${t.priceMin}: ${priceValue(search.price_min)}` });
  if (search.price_max) chips.push({ key: 'price_max', label: `${t.priceMax}: ${priceValue(search.price_max)}` });
  if (search.beds) chips.push({ key: 'beds', label: `${t.beds}: ${formatCount(search.beds, locale)}+` });
  if (search.baths) chips.push({ key: 'baths', label: `${t.baths}: ${formatCount(search.baths, locale)}+` });
  if (search.land_min) chips.push({ key: 'land_min', label: `${t.landMin}: ${formatCount(search.land_min, locale)}` });
  if (search.build_min) chips.push({ key: 'build_min', label: `${t.buildMin}: ${formatCount(search.build_min, locale)}` });
  if (search.broker) chips.push({ key: 'broker', label: t.broker });
  return chips;
}

export default async function PropertiesPage({ params, searchParams: query }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { results: t, cards, shell } = messages(locale);
  const parsed = parseSearch(await query);
  // The place ids are checked against the location tree (kept for an hour) first: a URL that needs cleaning redirects
  // and never reaches the API.
  const tree = await readLocations(locale, LOCATIONS_KEEP_MS);
  const placed = normalizePlaces(parsed.search, tree);
  if (parsed.changed || placed.changed) permanentRedirect(searchHref(locale, placed.search));
  // Null when the renderer is not configured: the page shows no listings. A cursor the API refused gives the first page.
  const read = await readResults(locale, placed.search);
  const search = { ...placed.search };
  if (read && !read.cursor) delete search.cursor;
  const page = read?.page ?? { items: [], next_cursor: null, truncated: false };
  const config = publicConfig();
  const mapsKey = mapsBrowserKey();
  return (
    <main id="main" className="page results-page">
      <header className="results-banner">
        {/* eslint-disable-next-line @next/next/no-img-element -- local brand photo */}
        <img className="results-banner__photo" src="/brand/home/hero-villa.webp" alt="" width={1376} height={702} decoding="async" />
        <div className="results-banner__inner">
          <nav aria-label={t.breadcrumb} className="results-banner__crumbs">
            <a href={`/${locale}`}>{shell.home}</a>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{shell.properties}</span>
          </nav>
          <h1>{heading(locale, search, tree)}</h1>
          <p>{t.metaDescription}</p>
        </div>
      </header>
      <div className="results-page__layout">
        <FilterPanel locale={locale} texts={t} clear={{ href: `/${locale}/properties`, label: t.clearAll }}>
          <Filters locale={locale} search={search} tree={tree} />
        </FilterPanel>
        <section className="results-page__results" aria-labelledby="results-title">
          <h2 id="results-title" className="visually-hidden">
            {t.resultsTitle}
          </h2>
          <ActiveFilters locale={locale} search={search} chips={activeChips(locale, search, tree)} clearLabel={t.filtersTitle} resetHref={resetHref(locale, search)} resetLabel={t.reset} />
          <PropertyResults
            key={searchHref(locale, search)}
            locale={locale}
            search={search}
            first={page.items}
            nextCursor={search.bbox ? null : page.next_cursor}
            truncated={page.truncated}
            config={config}
            maps={mapsKey ? { apiKey: mapsKey, mapId: mapsMapId() } : null}
            texts={t}
            cardTexts={cards}
            resetHref={resetHref(locale, search)}
          />
          {search.bbox ? null : (
            <Pagination path={`/${locale}/properties`} query={Object.fromEntries(searchParams(omit(search, ['cursor', 'view'])))} nextCursor={page.next_cursor} texts={cards} />
          )}
        </section>
      </div>
    </main>
  );
}
