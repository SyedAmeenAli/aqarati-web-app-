import type { components } from '../../src/api/generated/openapi';

type Schemas = components['schemas'];

export const PROVIDER_ID = '0192f3a1-7b2c-7d4e-9f10-000000000601';
export const BROKER_ID = '0192f3a1-7b2c-7d4e-9f10-000000000701';

export const MUSCAT = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000010', name_en: 'Muscat', name_ar: 'مسقط' };
export const BAWSHAR = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000020', name_en: 'Bawshar', name_ar: 'بوشر' };
export const SEEB = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000022', name_en: 'Seeb', name_ar: 'السيب' };
export const DHOFAR = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000011', name_en: 'Dhofar', name_ar: 'ظفار' };
export const SALALAH = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000023', name_en: 'Salalah', name_ar: 'صلالة' };

export const tree: Schemas['LocationTree'] = {
  governorates: [
    { ...MUSCAT, wilayats: [{ ...BAWSHAR, areas: [] }, { ...SEEB, areas: [] }] },
    { ...DHOFAR, wilayats: [{ ...SALALAH, areas: [] }] },
  ],
};

export const categories: Schemas['ServiceCategory'][] = [
  { key: 'plumber', name_en: 'Plumber', name_ar: 'سباك', sort_order: 1, active: true },
  { key: 'pool', name_en: 'Pool', name_ar: 'مسابح', sort_order: 2, active: true },
  { key: 'ac', name_en: 'AC', name_ar: 'تكييف', sort_order: 3, active: true },
  { key: 'kitchen', name_en: 'Kitchen', name_ar: 'مطابخ', sort_order: 4, active: true },
];

export const providerCard: Schemas['ProviderCard'] = {
  id: PROVIDER_ID,
  name: 'Blue Pipe Plumbing',
  logo_url: 'https://media.example.test/public/e2e/org/logo.webp',
  categories: ['plumber', 'ac'],
  rating_avg: 4.2,
  rating_count: 9,
  location: { lat: 23.5957, lng: 58.4085 },
  slug: 'blue-pipe-plumbing',
};

export const providerProfile: Schemas['ProviderProfile'] = {
  ...providerCard,
  bio: 'Plumbing repairs since 2015. Call 9123 4567.',
  about_us: null,
  contact_hours: null,
  address: { address_line: 'Street 7', governorate: MUSCAT, wilayat: BAWSHAR, area: null },
  service_area: [BAWSHAR, SEEB],
  // The renderer never gets a contact; the builders must ignore one anyway.
  contact: { display_name: 'Sample Owner', phone_e164: '+96890000001' },
};

export const brokerSummary: Schemas['AqaratiBrokerSummary'] = {
  broker_id: BROKER_ID,
  display_name: 'Salim A.',
  badge: 'aqarati_broker',
  active_listing_count: 2,
  member_since: '2026-03-15',
  slug: 'salim-a',
};

export const brokerProfile: Schemas['AqaratiBrokerProfile'] = {
  ...brokerSummary,
  contact: { display_name: 'Sample Owner', phone_e164: '+96890000001' },
};
