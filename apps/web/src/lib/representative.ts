// Representative photographs for records that have no photograph of their own (demo data, or a listing whose
// photos are not ready). They come from the mobile app's asset library (docs/readiness/ASSET_SOURCE_MANIFEST.md) and
// are always shown with a "Representative image" label, so they are never taken for the record's own photo.

const COUNTS: Record<string, number> = {
  villa: 10,
  apartment: 6,
  land: 4,
  office: 2,
  shop: 2,
  building: 4,
  storage: 2,
  farmhouse: 3,
  resort: 3,
  construction: 4,
  development: 4,
  architecture: 4,
  interior: 3,
  maintenance: 3,
  broker: 3,
};

function hash(text: string): number {
  let value = 0;
  for (let i = 0; i < text.length; i += 1) value = (value * 31 + text.charCodeAt(i)) >>> 0;
  return value;
}

/** A stable pick of the kind's photographs for this record id, so neighbouring cards differ. */
export function representativePhoto(kind: string, id: string): string {
  const key = kind in COUNTS ? kind : 'villa';
  return `/brand/photos/rep/${key}-${hash(id) % (COUNTS[key] ?? 1)}.webp`;
}

/** The photograph kind of a service or business category key (loose: unknown keys give the building shot). */
export function organisationKind(type: string | null | undefined): string {
  const value = (type ?? '').toLowerCase();
  if (value.includes('construct')) return 'construction';
  if (value.includes('develop')) return 'development';
  if (value.includes('architect')) return 'architecture';
  if (value.includes('interior') || value.includes('design')) return 'interior';
  if (value.includes('maint') || value.includes('plumb') || value.includes('ac') || value.includes('pool') || value.includes('kitchen')) return 'maintenance';
  if (value.includes('broker') || value.includes('agent')) return 'broker';
  return 'building';
}
