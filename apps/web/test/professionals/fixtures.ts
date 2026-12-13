import type { components } from '../../src/api/generated/openapi';

type Schemas = components['schemas'];

export const ORG_ID = '0192f3a1-7b2c-7d4e-9f10-000000000301';
export const PROJECT_ID = '0192f3a1-7b2c-7d4e-9f10-000000000401';

const muscat = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000010', name_en: 'Muscat', name_ar: 'مسقط' };
const bawshar = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000020', name_en: 'Bawshar', name_ar: 'بوشر' };
const khuwair = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000021', name_en: 'Al Khuwair', name_ar: 'الخوير' };

export const project: Schemas['ProjectDetail'] = {
  id: PROJECT_ID,
  name: 'Bawshar Heights',
  property_type: 'apartment',
  bedrooms: 3,
  bathrooms: 2,
  land_sqm: null,
  area_sqm: 160,
  location_names: { governorate: muscat, wilayat: bawshar, area: khuwair },
  location: { lat: 23.5957, lng: 58.4085 },
  professional: { id: ORG_ID, name: 'Gulf Builders', logo_url: 'https://media.example.test/public/e2e/org/logo.webp' },
  slug: 'bawshar-heights',
};

export const profile: Schemas['ProfessionalProfile'] = {
  id: ORG_ID,
  name: 'Gulf Builders',
  logo_url: 'https://media.example.test/public/e2e/org/logo.webp',
  type: 'construction',
  service_type: null,
  rating_avg: 4.5,
  rating_count: 12,
  pins: [{ lat: 23.5957, lng: 58.4085, project_id: null }],
  bio: 'Building villas since 2009.',
  about_us: 'A family company.',
  contact_hours: { days: [{ day: 'sun', open: '08:00', close: '17:00' }] },
  address: { address_line: 'Street 12, Building 4', governorate: muscat, wilayat: bawshar, area: khuwair },
  projects: [],
  // The renderer never gets a contact; the builders must ignore one anyway.
  contact: { display_name: 'Sample Owner', phone_e164: '+96890000001' },
  slug: 'gulf-builders',
};
