// A stand-in for the API's renderer routes, for the local end-to-end run only (playwright.config.ts starts it).
// The web server calls it from the server as the renderer (APP_ENV=development: Authorization Bearer renderer-local),
// so the browser never sees these calls. Synthetic data only. GET /__requests lists the headers of the renderer
// calls it received, so a test can check what the web server sent.
import { createServer } from 'node:http';

const port = Number(process.env.FAKE_RENDERER_PORT ?? 3199);
const received = [];

const muscat = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000010', name_en: 'Muscat', name_ar: 'مسقط' };
const bawshar = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000020', name_en: 'Bawshar', name_ar: 'بوشر' };
const khuwair = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000021', name_en: 'Al Khuwair', name_ar: 'الخوير' };

const TITLES = {
  en: ['Four-bedroom villa near the beach', 'Residential plot in Bawshar', 'Two-bedroom apartment', 'Shop on the main road', 'Farm with date palms', 'Warehouse near the port', 'Townhouse with a garden', 'Office floor in Al Khuwair'],
  ar: ['فيلا بأربع غرف قرب الشاطئ', 'أرض سكنية في بوشر', 'شقة بغرفتين', 'محل على الشارع الرئيسي', 'مزرعة نخيل', 'مستودع قرب الميناء', 'تاون هاوس مع حديقة', 'طابق مكاتب في الخوير'],
};
const CATEGORIES = ['residential', 'residential', 'residential', 'commercial', 'agriculture', 'industrial', 'residential', 'commercial'];
const TYPES = ['villa', 'land', 'apartment', 'shop', 'farmhouse', 'storage', 'villa', 'office'];
const PRICES = ['185000.000', '62000.000', '450.000', '1200.500', '98000.000', '3500.000', '125000.000', '2750.250'];

function listing(index, locale) {
  const n = String(101 + index).padStart(12, '0');
  const housing = ['villa', 'apartment'].includes(TYPES[index]);
  return {
    id: `0192f3a1-7b2c-7d4e-9f10-${n}`,
    title: TITLES[locale][index],
    price: PRICES[index],
    currency: 'OMR',
    category: CATEGORIES[index],
    listing_type: index === 2 || index === 3 ? 'rent' : 'buy',
    property_type: TYPES[index],
    location: { governorate: muscat, wilayat: bawshar, area: index % 2 === 0 ? khuwair : null },
    point: { lat: 23.5957, lng: 58.4085 },
    cover_image_url: null,
    badges: index === 1 || index === 6 ? ['verified', 'aqarati_broker'] : ['verified'],
    beds: housing ? 2 + (index % 3) : null,
    baths: housing ? 2 : null,
    area_sqm: housing ? 180 + index * 10 : null,
    land_sqm: TYPES[index] === 'land' ? 800 : null,
    listed_at: `2026-11-${String(20 - index).padStart(2, '0')}T06:30:00Z`,
    slug: `listing-${index + 1}`,
    featured: false,
    featured_until: null,
  };
}

// The results search (T315): the eight listings above plus 52 residential rentals in Muscat and Salalah, listed in
// October (so the newest eight, the landing page's, stay the ones above). Filters, sort, cursor (o<offset>) and bbox
// work like the API's; a value the API would refuse answers 400.
function rental(i, locale) {
  const n = String(i + 1).padStart(2, '0');
  const apartment = i % 2 === 0;
  const muscatSide = i % 4 < 2;
  return {
    id: `0192f3a1-7b2c-7d4e-9f10-${String(1000 + i).padStart(12, '0')}`,
    title: locale === 'ar' ? `${apartment ? 'شقة' : 'فيلا'} للإيجار ${n}` : `${apartment ? 'Apartment' : 'Villa'} for rent ${n}`,
    price: (300 + i * 25).toFixed(3),
    currency: 'OMR',
    category: 'residential',
    listing_type: 'rent',
    property_type: apartment ? 'apartment' : 'villa',
    location: muscatSide ? { governorate: muscat, wilayat: bawshar, area: khuwair } : { governorate: salalah, wilayat: salalahWilayat, area: null },
    point: muscatSide ? { lat: 23.58 + (i % 10) * 0.004, lng: 58.38 + (i % 7) * 0.006 } : { lat: 17.01 + (i % 5) * 0.004, lng: 54.08 + (i % 3) * 0.006 },
    cover_image_url: null,
    badges: i % 7 === 0 ? ['verified', 'aqarati_broker'] : ['verified'],
    beds: 1 + (i % 5),
    baths: 1 + (i % 3),
    area_sqm: 100 + i * 5,
    land_sqm: apartment ? null : 400,
    listed_at: `2026-10-${String(28 - (i % 27)).padStart(2, '0')}T06:00:00Z`,
    slug: `${apartment ? 'apartment' : 'villa'}-for-rent-${n}`,
    featured: false,
    featured_until: null,
  };
}
const ENUMS = {
  category: ['residential', 'commercial', 'agriculture', 'industrial'],
  listing_type: ['buy', 'rent', 'invest'],
  property_type: ['villa', 'apartment', 'land', 'office', 'shop', 'building', 'storage', 'farmhouse'],
  sort: ['newest', 'price_asc', 'price_desc'],
};
const PRICE = /^(?!0+\.000$)\d{1,9}\.\d{3}$/;

function searchListings(res, url, locale, requestId) {
  const q = url.searchParams;
  const bad = (message) => send(res, 400, { error: { code: 'VALIDATION_FAILED', message, request_id: requestId, details: [] } });
  for (const [name, values] of Object.entries(ENUMS)) if (q.has(name) && !values.includes(q.get(name))) return bad(name);
  for (const name of ['price_min', 'price_max']) if (q.has(name) && !PRICE.test(q.get(name))) return bad(name);
  for (const name of ['beds', 'baths', 'land_min', 'build_min']) if (q.has(name) && !/^[0-9]+$/.test(q.get(name))) return bad(name);
  const bbox = q.get('bbox');
  if (bbox !== null && !/^[0-9.]+(,[0-9.]+){3}$/.test(bbox)) return bad('bbox');
  const min = (name, value) => !q.has(name) || (value !== null && value >= Number(q.get(name)));
  const all = [...Array.from({ length: 8 }, (_, i) => listing(i, locale)), ...Array.from({ length: 52 }, (_, i) => rental(i, locale))];
  const matching = all.filter(
    (item) =>
      (!q.has('category') || item.category === q.get('category')) &&
      (!q.has('listing_type') || item.listing_type === q.get('listing_type')) &&
      (!q.has('property_type') || item.property_type === q.get('property_type')) &&
      (!q.has('governorate_id') || item.location.governorate.id === q.get('governorate_id')) &&
      (!q.has('wilayat_id') || item.location.wilayat.id === q.get('wilayat_id')) &&
      (!q.has('area_id') || item.location.area?.id === q.get('area_id')) &&
      (!q.has('price_min') || Number(item.price) >= Number(q.get('price_min'))) &&
      (!q.has('price_max') || Number(item.price) <= Number(q.get('price_max'))) &&
      min('beds', item.beds) &&
      min('baths', item.baths) &&
      min('land_min', item.land_sqm) &&
      min('build_min', item.area_sqm) &&
      (q.get('broker') !== 'true' || item.badges.includes('aqarati_broker')) &&
      (!bbox || inBox(item.point, bbox)),
  );
  const sort = q.get('sort') ?? 'newest';
  const sorted = matching
    .map((item, index) => ({ item, index }))
    .sort((a, b) =>
      sort === 'newest' ? b.item.listed_at.localeCompare(a.item.listed_at) || a.index - b.index : (Number(a.item.price) - Number(b.item.price)) * (sort === 'price_asc' ? 1 : -1) || a.index - b.index,
    )
    .map(({ item }) => item);
  if (bbox) return send(res, 200, { items: sorted.slice(0, 200), next_cursor: null, truncated: sorted.length > 200 });
  const page = pageOf(sorted, url, 100);
  return page ? send(res, 200, { ...page, truncated: false }) : sendPage(res, requestId, null);
}

// The listing detail (GET /properties/{property_id}). Listings 1–8 of the list above, plus four special ids.
const EXPIRED_ID = '0192f3a1-7b2c-7d4e-9f10-000000000901';
const HIDDEN_ID = '0192f3a1-7b2c-7d4e-9f10-000000000902';
const HOSTILE_ID = '0192f3a1-7b2c-7d4e-9f10-000000000903';
const MEDIA = 'https://media.example.test/public/e2e/property';
const DESCRIPTIONS = {
  en: 'Corner villa with a private garden, a maid’s room and parking for three cars.\nFive minutes from the beach.',
  ar: 'فيلا على زاوية مع حديقة خاصة وغرفة خادمة ومواقف لثلاث سيارات.\nعلى بعد خمس دقائق من الشاطئ.',
};

function detail(index, locale) {
  const item = listing(index, locale);
  const images = index === 0 ? [0, 1, 2] : [];
  return {
    ...item,
    cover_image_url: images.length > 0 ? `${MEDIA}/${item.id}/p0/w640.webp` : null,
    description: DESCRIPTIONS[locale],
    images: images.map((n) => ({ id: `0192f3a1-7b2c-7d4e-9f10-0000000002${n}0`, url: `${MEDIA}/${item.id}/p${n}/w1280.webp`, width: 1280, height: 853, sort_order: n })),
    listed_via: index === 1 || index === 6 ? 'aqarati_broker' : index === 4 ? 'ebroker' : 'agent',
    // Boosted by an admin (T347): the detail shows the Featured badge.
    featured: index === 0,
    featured_until: index === 0 ? '2026-12-31T20:00:00Z' : null,
    // The API never sends the renderer a contact; this one proves the page would never show it.
    contact: index === 0 ? { display_name: 'Sample Lister', phone_e164: '+96890000001' } : null,
    owner_view: null,
  };
}

function hostile(locale) {
  return {
    ...detail(2, locale),
    id: HOSTILE_ID,
    title: '<script>window.__xss = 1</script> Flat <b>bold</b>',
    description: '<img src=x onerror="window.__xss = 2">Plain text only.',
    slug: 'script-window-xss-1-script-flat-b-bold-b',
  };
}

const SITEMAP = {
  property: Array.from({ length: 8 }, (_, i) => ({ id: listing(i, 'en').id, slug: listing(i, 'en').slug, updated_at: listing(i, 'en').listed_at })),
  broker: [{ id: '0192f3a1-7b2c-7d4e-9f10-000000000501', slug: 'sample-broker', updated_at: '2026-11-30T09:00:00Z' }],
  professional: [],
  project: [],
  provider: [],
};

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

// ---- Professionals, projects and reviews (T317) -------------------------------------------------------------------
// Synthetic firms, projects and reviews for the directory, profile and project pages. Ids 0192f3a1-…-0000000003NN are
// firms, …-0000000004NN projects. Page sizes follow the `limit` parameter and cursors are opaque offsets.
const ORG = (n) => `0192f3a1-7b2c-7d4e-9f10-${String(n).padStart(12, '0')}`;
const ORG_MEDIA = 'https://media.example.test/public/e2e/org';
const salalah = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000011', name_en: 'Dhofar', name_ar: 'ظفار' };
const seeb = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000022', name_en: 'Seeb', name_ar: 'السيب' };
const salalahWilayat = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000023', name_en: 'Salalah', name_ar: 'صلالة' };
const dahariz = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000024', name_en: 'Al Dahariz', name_ar: 'الدهاريز' };
const locationTree = {
  governorates: [
    { ...muscat, wilayats: [{ ...bawshar, areas: [khuwair] }, { ...seeb, areas: [] }] },
    { ...salalah, wilayats: [{ ...salalahWilayat, areas: [dahariz] }] },
  ],
};

// Not in the lists below, so they answer 404 like the API does for what is not public: the firm …390 (suspended, and with it
// its projects and reviews), the project …404 (pending review) and the project …405 (a suspended firm's).
const PROJECT = (n) => `0192f3a1-7b2c-7d4e-9f10-${String(400 + n).padStart(12, '0')}`;
const HOSTILE_FIRM = ORG(305);
const HOSTILE_PROJECT = PROJECT(6);

const places = {
  bawshar: { location_names: { governorate: muscat, wilayat: bawshar, area: khuwair }, point: { lat: 23.5957, lng: 58.4085 } },
  seeb: { location_names: { governorate: muscat, wilayat: seeb, area: null }, point: { lat: 23.67, lng: 58.18 } },
  salalah: { location_names: { governorate: salalah, wilayat: salalahWilayat, area: dahariz }, point: { lat: 17.0151, lng: 54.0924 } },
};

const PROJECTS = [
  { id: PROJECT(1), name: 'Bawshar Heights', slug: 'bawshar-heights', firm: ORG(302), place: places.bawshar, property_type: 'apartment', bedrooms: 3, bathrooms: 2, land_sqm: null, area_sqm: 160 },
  { id: PROJECT(2), name: 'Seeb Villas', slug: 'seeb-villas', firm: ORG(302), place: places.seeb, property_type: 'villa', bedrooms: 4, bathrooms: 5, land_sqm: 600, area_sqm: 420 },
  { id: PROJECT(3), name: 'Salalah Gardens', slug: 'salalah-gardens', firm: ORG(302), place: places.salalah, property_type: 'land', bedrooms: null, bathrooms: null, land_sqm: 900, area_sqm: null },
  // A construction company's project (T350): "Built by", never any units.
  { id: PROJECT(7), name: 'Seeb Family Homes', slug: 'seeb-family-homes', firm: ORG(310), place: places.seeb, property_type: 'villa', bedrooms: 4, bathrooms: 4, land_sqm: 450, area_sqm: 300 },
  {
    id: HOSTILE_PROJECT,
    name: '<script>window.__xss = 3</script> Towers <b>bold</b>',
    slug: 'script-window-xss-3-script-towers-b-bold-b',
    firm: HOSTILE_FIRM,
    place: places.bawshar,
    property_type: 'building',
    bedrooms: null,
    bathrooms: null,
    land_sqm: null,
    area_sqm: 1200,
  },
];

const FIRMS = [
  { id: ORG(301), name: 'Gulf Builders', slug: 'gulf-builders', type: 'construction', service_type: null, rating: [4.5, 25], logo: true, place: places.bawshar, bio: 'Building villas and offices since 2009.\nRequests are answered within two working days.', about: 'A family company with its own crews.' },
  { id: ORG(302), name: 'Al Noor Developers', slug: 'al-noor-developers', type: 'development', service_type: null, rating: [null, 0], logo: false, place: places.bawshar, bio: 'Residential developments in Muscat and Dhofar.', about: null },
  { id: ORG(303), name: 'Desert Rose Architects', slug: 'desert-rose-architects', type: 'architecture', service_type: null, rating: [null, 0], logo: false, place: places.salalah, bio: null, about: null },
  { id: ORG(304), name: 'Sand and Sea Interiors', slug: 'sand-and-sea-interiors', type: 'interior_exterior', service_type: 'both', rating: [4, 3], logo: true, place: places.seeb, bio: 'Interior and exterior design for homes.', about: 'Design that suits the climate.' },
  {
    id: HOSTILE_FIRM,
    name: '<img src=x onerror="window.__xss = 4"> Builders <b>bold</b>',
    slug: 'img-src-x-onerror-window-xss-4-builders-b-bold-b',
    type: 'construction',
    service_type: null,
    rating: [3, 1],
    logo: false,
    place: places.bawshar,
    bio: '<script>window.__xss = 5</script>Plain text only. Call +968 9123 4567 or write to sales@hostile.example. CR number 1234567.',
    about: '<b>Not bold</b> and licence no. LIC-998877 stays hidden.',
  },
  ...Array.from({ length: 14 }, (_, i) => ({
    id: ORG(310 + i),
    name: `Builder ${String(i + 1).padStart(2, '0')}`,
    slug: `builder-${String(i + 1).padStart(2, '0')}`,
    type: 'construction',
    service_type: null,
    rating: [null, 0],
    logo: false,
    place: i % 2 === 0 ? places.bawshar : places.salalah,
    bio: null,
    about: null,
  })),
];

// The services each type can offer (GET /reference/professional-services) and the ones each firm offers (T349).
const SERVICE = (n) => `0192f3a1-7b2c-7d4e-9f10-${String(980 + n).padStart(12, '0')}`;
const SERVICES = {
  construction: [
    { id: SERVICE(1), professional_type: 'construction', name_en: 'Villa construction', name_ar: 'بناء الفلل' },
    { id: SERVICE(2), professional_type: 'construction', name_en: 'Renovation', name_ar: 'الترميم' },
    { id: SERVICE(3), professional_type: 'construction', name_en: 'Commercial buildings', name_ar: 'المباني التجارية' },
  ],
  development: [{ id: SERVICE(4), professional_type: 'development', name_en: 'Residential projects', name_ar: 'المشاريع السكنية' }],
  architecture: [{ id: SERVICE(5), professional_type: 'architecture', name_en: 'Villa design', name_ar: 'تصميم الفلل' }],
  interior_exterior: [],
};
const FIRM_SERVICES = { [ORG(301)]: [SERVICES.construction[0], SERVICES.construction[1]], [ORG(310)]: [SERVICES.construction[1]] };
const servicesOf = (firm) => FIRM_SERVICES[firm.id] ?? [];

// Approved portfolio items (GET /professionals/{id}/portfolio): Gulf Builders has two, the hostile firm one whose
// title holds HTML; every other firm has none.
const portfolioPhotos = (firm, n, count) =>
  Array.from({ length: count }, (_, i) => ({ id: `0192f3a1-7b2c-7d4e-9f10-${String(960 + n * 10 + i).padStart(12, '0')}`, url: `${ORG_MEDIA}/${firm}/portfolio/${n}/${i}/w1280.webp`, width: 1280, height: 853, sort_order: i }));
const PORTFOLIO = {
  [ORG(301)]: [
    { id: SERVICE(11), title: 'Al Khuwair family villa', description: null, location_names: null, year: 2024, photos: portfolioPhotos(ORG(301), 1, 3) },
    { id: SERVICE(12), title: 'Seeb office block', description: null, location_names: null, year: 2022, photos: portfolioPhotos(ORG(301), 2, 1) },
  ],
  [HOSTILE_FIRM]: [{ id: SERVICE(13), title: '<img src=x onerror="window.__xss = 7"> Tower', description: null, location_names: null, year: null, photos: portfolioPhotos(HOSTILE_FIRM, 3, 1) }],
};

// The units of Bawshar Heights (GET /projects/{id}/units), in label order; every other project has none.
const unit = (n, unit_type, status, price_omr, bedrooms) => ({ id: `0192f3a1-7b2c-7d4e-9f10-${String(940 + n).padStart(12, '0')}`, unit_type, label: `BH-${n}`, bedrooms, bathrooms: bedrooms === null ? null : 2, size_m2: bedrooms === null ? 90 : 80 + bedrooms * 40, price_omr, status });
const UNITS = { [PROJECT(1)]: [unit(1, 'apartment', 'available', '65000.000', 2), unit(2, 'apartment', 'sold', null, 3), unit(3, 'shop', 'reserved', '120000.000', null), unit(4, 'apartment', 'available', null, 1)] };

const dayOrder = ['sun', 'mon', 'tue', 'wed', 'thu'];
const firmPins = (firm) =>
  firm.type === 'development'
    ? PROJECTS.filter((project) => project.firm === firm.id).map((project) => ({ ...project.place.point, project_id: project.id }))
    : [{ ...firm.place.point, project_id: null }];
const card = (firm) => ({
  id: firm.id,
  name: firm.name,
  logo_url: firm.logo ? `${ORG_MEDIA}/${firm.id}/logo.webp` : null,
  type: firm.type,
  service_type: firm.service_type,
  rating_avg: firm.rating[0],
  rating_count: firm.rating[1],
  pins: firmPins(firm),
  slug: firm.slug,
  services: servicesOf(firm),
});
const projectSummary = (project) => ({
  id: project.id,
  name: project.name,
  property_type: project.property_type,
  location_names: project.place.location_names,
  location: project.place.point,
  slug: project.slug,
});
const reviews = Array.from({ length: 25 }, (_, i) => ({
  id: `0192f3a1-7b2c-7d4e-9f10-${String(500 + i).padStart(12, '0')}`,
  stars: 5 - (i % 3),
  comment: i === 0 ? '<b>Great</b> work. Call me on 9123 4567.' : `Review text number ${i + 1}.`,
  reviewer_display_name: i === 0 ? 'Aisha K.' : `Reviewer ${i + 1}`,
  created_at: `2026-11-${String(25 - (i % 20)).padStart(2, '0')}T08:00:00Z`,
  edited: i % 4 === 0,
}));

const pageOf = (items, url, max) => {
  const limit = Math.min(Number(url.searchParams.get('limit') ?? 20) || 20, max);
  const cursor = url.searchParams.get('cursor');
  // Like the API: a cursor it did not issue (stale or edited by hand) is refused (null: 400 INVALID_CURSOR).
  if (cursor !== null && !/^o[0-9]{1,4}$/.test(cursor)) return null;
  const offset = cursor ? Number(cursor.slice(1)) : 0;
  const end = offset + limit;
  return { items: items.slice(offset, end), next_cursor: end < items.length ? `o${end}` : null };
};
const sendPage = (res, requestId, page) =>
  page ? send(res, 200, page) : send(res, 400, { error: { code: 'INVALID_CURSOR', message: 'invalid cursor', request_id: requestId, details: [] } });
const inBox = (pin, bbox) => {
  const [west, south, east, north] = bbox.split(',').map(Number);
  return pin.lng >= west && pin.lng <= east && pin.lat >= south && pin.lat <= north;
};
const notFound = (res, requestId) => send(res, 404, { error: { code: 'NOT_FOUND', message: 'not found', request_id: requestId, details: [] } });

/** Answers the professionals, projects and location routes; false for any other path. */
function professionalsRoutes(req, res, url, requestId) {
  if (req.method !== 'GET') return false;
  const path = url.pathname.replace('/api/v1', '');
  if (path === '/reference/locations') return send(res, 200, locationTree), true;
  if (path === '/reference/professional-services') {
    const list = SERVICES[url.searchParams.get('type') ?? ''];
    if (!list) return send(res, 400, { error: { code: 'VALIDATION_FAILED', message: 'bad type', request_id: requestId, details: [] } }), true;
    return send(res, 200, list), true;
  }
  if (path === '/professionals') {
    const query = url.searchParams;
    const type = query.get('type');
    const bbox = query.get('bbox');
    const bad = !['construction', 'development', 'architecture', 'interior_exterior'].includes(type ?? '') || (bbox !== null && !/^[0-9.,]+$/.test(bbox));
    if (bad) return send(res, 400, { error: { code: 'VALIDATION_FAILED', message: 'bad query', request_id: requestId, details: [] } }), true;
    const inPlace = (firm) => {
      const { governorate, wilayat, area } = firm.place.location_names;
      return (!query.get('governorate_id') || query.get('governorate_id') === governorate.id) && (!query.get('wilayat_id') || query.get('wilayat_id') === wilayat.id) && (!query.get('area_id') || query.get('area_id') === area?.id);
    };
    const serviceType = query.get('service_type');
    const serviceId = query.get('service_id');
    const matching = FIRMS.filter(
      (firm) =>
        firm.type === type &&
        inPlace(firm) &&
        (!serviceType || type !== 'interior_exterior' || serviceType === 'both' || firm.service_type === serviceType || firm.service_type === 'both') &&
        (!serviceId || servicesOf(firm).some((service) => service.id === serviceId)) &&
        (!bbox || firmPins(firm).some((pin) => inBox(pin, bbox))),
    );
    return sendPage(res, requestId, pageOf(matching.map(card), url, 50)), true;
  }
  const firmRoute = /^\/professionals\/([0-9a-f-]{36})(\/projects|\/reviews|\/portfolio)?$/.exec(path);
  if (firmRoute) {
    const firm = FIRMS.find((item) => item.id === firmRoute[1]);
    if (!firm) return notFound(res, requestId), true;
    const portfolio = (PORTFOLIO[firm.id] ?? []).map((item) => ({ ...item, location_names: item.id === SERVICE(11) ? places.bawshar.location_names : null }));
    if (firmRoute[2] === '/portfolio') return send(res, 200, { items: portfolio }), true;
    if (firmRoute[2] === '/reviews') return sendPage(res, requestId, pageOf(firm.id === ORG(301) ? reviews : [], url, 50)), true;
    const projects = PROJECTS.filter((project) => project.firm === firm.id).map(projectSummary);
    if (firmRoute[2] === '/projects') return sendPage(res, requestId, pageOf(projects, url, 50)), true;
    return (
      send(res, 200, {
        ...card(firm),
        bio: firm.bio,
        about_us: firm.about,
        contact_hours: firm.id === ORG(303) ? null : { days: dayOrder.map((day) => ({ day, open: '08:00', close: day === 'thu' ? '13:00' : '17:00' })) },
        address: { address_line: 'Street 12, Building 4', ...firm.place.location_names },
        projects: projects.slice(0, 20),
        portfolio_count: portfolio.length,
        // The API never sends the renderer a contact or a registration number; these prove the page would never show them.
        contact: { display_name: 'Sample Owner', phone_e164: '+96890000001' },
        cr_number: '7654321',
        licence_number: 'LIC-445566',
      }),
      true
    );
  }
  const projectRoute = /^\/projects\/([0-9a-f-]{36})(\/units)?$/.exec(path);
  if (projectRoute) {
    const project = PROJECTS.find((item) => item.id === projectRoute[1]);
    if (!project) return notFound(res, requestId), true;
    const firm = FIRMS.find((item) => item.id === project.firm);
    if (projectRoute[2] === '/units') return send(res, 200, { items: UNITS[project.id] ?? [] }), true;
    const { id, name, slug, place, property_type, bedrooms, bathrooms, land_sqm, area_sqm } = project;
    return (
      send(res, 200, {
        id,
        name,
        slug,
        property_type,
        bedrooms,
        bathrooms,
        land_sqm,
        area_sqm,
        location_names: place.location_names,
        location: place.point,
        professional: { id: firm.id, name: firm.name, logo_url: firm.logo ? `${ORG_MEDIA}/${firm.id}/logo.webp` : null },
        owner_type: firm.type === 'construction' ? 'construction' : 'development',
      }),
      true
    );
  }
  return false;
}

// ---- Maintenance providers and Aqarati Brokers (T318) --------------------------------------------------------------
// Providers are …0000000006NN, brokers …0000000007NN. Not in the lists, so 404 like the API for what is not public: the
// provider …690 and the broker …790 (both suspended). The kitchen category has no provider.
const SERVICE_CATEGORIES = [
  { key: 'plumber', name_en: 'Plumber', name_ar: 'سباك', icon_key: 'plumber', sort_order: 1, price_from_omr: '10.000', price_to_omr: '40.000', active: true },
  { key: 'pool', name_en: 'Pool', name_ar: 'مسابح', icon_key: 'pool', sort_order: 2, price_from_omr: null, price_to_omr: null, active: true },
  { key: 'ac', name_en: 'AC', name_ar: 'تكييف', icon_key: 'ac', sort_order: 3, price_from_omr: null, price_to_omr: null, active: true },
  { key: 'kitchen', name_en: 'Kitchen', name_ar: 'مطابخ', icon_key: 'kitchen', sort_order: 4, price_from_omr: null, price_to_omr: null, active: true },
];
const HOSTILE_PROVIDER = ORG(604);
const PROVIDERS = [
  { id: ORG(601), name: 'Blue Pipe Plumbing', slug: 'blue-pipe-plumbing', categories: ['plumber', 'ac'], served: [bawshar, seeb], place: places.bawshar, rating: [4.2, 9], logo: true, bio: 'Plumbing and AC repairs since 2015.\nSame-day visits in Muscat.', about: 'A team of six licensed technicians.' },
  { id: ORG(602), name: 'Salalah Pipes', slug: 'salalah-pipes', categories: ['plumber'], served: [salalahWilayat], place: places.salalah, rating: [null, 0], logo: false, bio: null, about: null },
  { id: ORG(603), name: 'Cool Air Services', slug: 'cool-air-services', categories: ['ac'], served: [], place: null, rating: [null, 0], logo: false, bio: null, about: null },
  {
    id: HOSTILE_PROVIDER,
    name: '<img src=x onerror="window.__xss = 6"> Pipes <b>bold</b>',
    slug: 'img-src-x-onerror-window-xss-6-pipes-b-bold-b',
    categories: ['plumber'],
    served: [seeb],
    place: places.seeb,
    rating: [3, 1],
    logo: false,
    bio: '<script>window.__xss = 7</script>Plain text only. Call +968 9123 4567 or write to sales@hostile.example. CR number 1234567.',
    about: '<b>Not bold</b> and licence no. LIC-998877 stays hidden.',
  },
  { id: ORG(620), name: 'Clear Water Pools', slug: 'clear-water-pools', categories: ['pool'], served: [seeb], place: places.seeb, rating: [5, 2], logo: true, bio: null, about: null },
  ...Array.from({ length: 12 }, (_, i) => ({
    id: ORG(605 + i),
    name: `Plumber ${String(i + 1).padStart(2, '0')}`,
    slug: `plumber-${String(i + 1).padStart(2, '0')}`,
    categories: ['plumber'],
    served: i % 2 === 0 ? [bawshar] : [salalahWilayat],
    place: i % 2 === 0 ? places.bawshar : places.salalah,
    rating: [null, 0],
    logo: false,
    bio: null,
    about: null,
  })),
];
const providerCard = (provider) => ({
  id: provider.id,
  name: provider.name,
  logo_url: provider.logo ? `${ORG_MEDIA}/${provider.id}/logo.webp` : null,
  categories: provider.categories,
  rating_avg: provider.rating[0],
  rating_count: provider.rating[1],
  location: provider.place ? provider.place.point : null,
  slug: provider.slug,
});

const BROKER = (n) => ORG(700 + n);
const BROKERS = [
  { broker_id: BROKER(1), display_name: 'Salim A.', slug: 'salim-a', active_listing_count: 2, member_since: '2026-03-15' },
  { broker_id: BROKER(2), display_name: 'Huda R.', slug: 'huda-r', active_listing_count: 0, member_since: '2026-05-02' },
  { broker_id: BROKER(3), display_name: '<b>Noor</b> 9123 4567', slug: 'b-noor-b', active_listing_count: 0, member_since: '2026-06-20' },
  ...Array.from({ length: 11 }, (_, i) => ({
    broker_id: BROKER(10 + i),
    display_name: `Broker ${String(i + 1).padStart(2, '0')}`,
    slug: `broker-${String(i + 1).padStart(2, '0')}`,
    active_listing_count: i,
    member_since: '2026-07-01',
  })),
].map((broker) => ({ ...broker, badge: 'aqarati_broker' }));

/** Answers the maintenance, Aqarati Broker and seller review routes; false for any other path. */
function maintenanceRoutes(req, res, url, requestId) {
  if (req.method !== 'GET') return false;
  const path = url.pathname.replace('/api/v1', '');
  if (path === '/maintenance/categories') return send(res, 200, SERVICE_CATEGORIES), true;
  if (path === '/maintenance/providers') {
    const query = url.searchParams;
    const category = query.get('category');
    const wilayat = query.get('wilayat_id');
    const bbox = query.get('bbox');
    if (!category || (bbox !== null && !/^[0-9.,]+$/.test(bbox))) return send(res, 400, { error: { code: 'VALIDATION_FAILED', message: 'bad query', request_id: requestId, details: [] } }), true;
    // Like the API: an unknown category is an empty page, and the wilayat filter keeps only providers serving it.
    const matching = PROVIDERS.filter(
      (provider) =>
        provider.categories.includes(category) &&
        (!wilayat || provider.served.some((place) => place.id === wilayat)) &&
        (!bbox || (provider.place !== null && inBox(provider.place.point, bbox))),
    );
    return sendPage(res, requestId, pageOf(matching.map(providerCard), url, 50)), true;
  }
  const providerRoute = path.match(/^\/maintenance\/providers\/([0-9a-f-]{36})(\/reviews)?$/);
  if (providerRoute) {
    const provider = PROVIDERS.find((item) => item.id === providerRoute[1]);
    if (!provider) return notFound(res, requestId), true;
    if (providerRoute[2]) return sendPage(res, requestId, pageOf(provider.id === ORG(601) ? reviews.slice(0, 12) : [], url, 50)), true;
    return (
      send(res, 200, {
        ...providerCard(provider),
        bio: provider.bio,
        about_us: provider.about,
        contact_hours: null,
        address: provider.place ? { address_line: 'Street 7, Building 2', ...provider.place.location_names } : null,
        service_area: provider.served,
        // The API never sends the renderer a contact or a registration number; these prove the page would never show them.
        contact: { display_name: 'Sample Owner', phone_e164: '+96890000001' },
        cr_number: '7654321',
        licence_number: 'LIC-445566',
      }),
      true
    );
  }
  if (path === '/aqarati-brokers') return sendPage(res, requestId, pageOf(BROKERS, url, 100)), true;
  const brokerRoute = path.match(/^\/aqarati-brokers\/([0-9a-f-]{36})$/);
  if (brokerRoute) {
    const broker = BROKERS.find((item) => item.broker_id === brokerRoute[1]);
    if (!broker) return notFound(res, requestId), true;
    return send(res, 200, { ...broker, contact: { display_name: 'Sample Owner', phone_e164: '+96890000001' } }), true;
  }
  const sellerRoute = path.match(/^\/sellers\/([0-9a-f-]{36})\/reviews$/);
  if (sellerRoute) {
    const broker = BROKERS.find((item) => item.broker_id === sellerRoute[1]);
    if (!broker) return notFound(res, requestId), true;
    return sendPage(res, requestId, pageOf(broker.broker_id === BROKER(1) ? reviews.slice(0, 12) : [], url, 50)), true;
  }
  return false;
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${port}`);
  if (url.pathname === '/__requests') return send(res, 200, received);
  if (url.pathname === '/healthz') return send(res, 200, { status: 'ok' });
  const requestId = String(req.headers['x-request-id'] ?? '');
  if (req.headers.authorization !== 'Bearer renderer-local') {
    return send(res, 401, { error: { code: 'UNAUTHENTICATED', message: 'renderer only', request_id: requestId, details: [] } });
  }
  received.push({ method: req.method, path: url.pathname, query: url.search, headers: req.headers });
  // Tests read the calls after the length they saw before (slice(before)): the log must not drop calls during a whole
  // run, or the length stops growing and those tests see none. A full run makes far fewer calls than this limit.
  if (received.length > 20000) received.shift();
  if (req.method === 'GET' && url.pathname === '/api/v1/properties') {
    const locale = req.headers['accept-language'] === 'ar' ? 'ar' : 'en';
    // One broker's listings: the Aqarati Broker listings (2 and 7) for the first broker; an unknown or other broker
    // gets an empty page, like the API.
    const broker = url.searchParams.get('broker_id');
    if (broker !== null) {
      const items = broker === ORG(701) ? [listing(1, locale), listing(6, locale)] : [];
      return send(res, 200, { items, next_cursor: null, truncated: false });
    }
    return searchListings(res, url, locale, requestId);
  }
  const one = /^\/api\/v1\/properties\/([0-9a-f-]{36})$/.exec(url.pathname);
  if (req.method === 'GET' && one) {
    const locale = req.headers['accept-language'] === 'ar' ? 'ar' : 'en';
    const id = one[1];
    if (id === EXPIRED_ID) {
      const details = [
        { field: 'status', code: 'expired' },
        { field: 'category', code: 'residential' },
        { field: 'listing_type', code: 'rent' },
      ];
      return send(res, 404, { error: { code: 'NOT_FOUND', message: 'not found', request_id: requestId, details } });
    }
    if (id === HOSTILE_ID) return send(res, 200, hostile(locale));
    const index = Number(id.slice(-3)) - 101;
    if (id !== HIDDEN_ID && index >= 0 && index < 8) return send(res, 200, detail(index, locale));
  }
  if (professionalsRoutes(req, res, url, requestId)) return;
  // The sitemap feed (GET /public/sitemap): public items only, like the API, three per page so the web must follow
  // next_cursor. The expired and hidden listings above are never in it.
  if (req.method === 'GET' && url.pathname === '/api/v1/public/sitemap') {
    const type = url.searchParams.get('type');
    const rows = SITEMAP[type];
    if (!rows) return send(res, 400, { error: { code: 'VALIDATION_FAILED', message: 'bad type', request_id: requestId, details: [] } });
    const start = Number(url.searchParams.get('cursor') ?? 0);
    const end = start + 3;
    return send(res, 200, { items: rows.slice(start, end), next_cursor: end < rows.length ? String(end) : null });
  }
  // The maintenance categories (also read by the sitemap), providers, brokers and their reviews.
  if (maintenanceRoutes(req, res, url, requestId)) return;
  return send(res, 404, { error: { code: 'NOT_FOUND', message: 'not found', request_id: requestId, details: [] } });
}).on('error', () => {}).listen(port, () => console.log(`fake renderer API on ${port}`));
