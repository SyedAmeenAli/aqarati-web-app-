import type { components } from '../../api/generated/openapi';
import type { Messages } from '../../lib/messages';

// The units of a developer project (T350): filters and the builder label, shared by the page and the table.

type Unit = components['schemas']['Unit'];
type UnitType = Unit['unit_type'];
type UnitStatus = Unit['status'];
type Texts = Messages['professionals'];

const TYPES: readonly UnitType[] = ['apartment', 'villa', 'townhouse', 'office', 'shop', 'plot'];
const STATUSES: readonly UnitStatus[] = ['available', 'reserved', 'sold'];

export interface UnitFilter {
  type?: UnitType;
  status?: UnitStatus;
}

/** The units that match the filter, in the API's (label) order. */
export function filterUnits(units: readonly Unit[], filter: UnitFilter): Unit[] {
  return units.filter((unit) => (!filter.type || unit.unit_type === filter.type) && (!filter.status || unit.status === filter.status));
}

/** The types and statuses this project has, in a fixed order: the filter offers only these. */
export function unitFilterOptions(units: readonly Unit[]): { types: UnitType[]; statuses: UnitStatus[] } {
  return { types: TYPES.filter((type) => units.some((unit) => unit.unit_type === type)), statuses: STATUSES.filter((status) => units.some((unit) => unit.status === status)) };
}

/** "Built by" for a construction company's project, "Developed by" for a developer's (and when the API does not say). */
export function builderLabel(ownerType: 'construction' | 'development' | undefined, texts: Pick<Texts, 'builtBy' | 'developedBy'>): string {
  return ownerType === 'construction' ? texts.builtBy : texts.developedBy;
}
