// The signed-in home's zones, as the app's home (Chapter 18, mobile HomeView): verification banners for business
// grants that are not approved, the buyer shortcuts, the business zone for approved business roles. From GET /me
// and the module flags of GET /app/config. Holds the first name only: no email, phone or last name.
import type { components } from '../../api/generated/openapi';
import { workspaceRole } from '../../state/guards';

type Schemas = components['schemas'];
type Me = Schemas['Me'];
type GrantState = Schemas['GrantState'];
type RoleSubtype = Schemas['RoleSubtype'];
export type Modules = Schemas['AppFlags']['modules'];

export type Shortcut = 'properties' | 'development' | 'maintenance' | 'loanCalculator';

export interface Banner {
  grantId: string;
  role: Schemas['Role'];
  subtype: RoleSubtype | null;
  state: GrantState;
}

export interface HomeView {
  firstName: string;
  banners: Banner[];
  shortcuts: Shortcut[];
  /** null: no approved business role. workspace: the account has a workspace (agent, broker, professional). */
  business: { workspace: boolean; roles: (RoleSubtype | null)[] } | null;
}

/** The most important state first, as the app's verification zone (18.3); approved grants have no banner. */
const RANK: Partial<Record<GrantState, number>> = {
  suspended: 0,
  resubmission_required: 1,
  rejected: 2,
  pending_verification: 3,
  draft: 4,
};

const SHORTCUT_MODULE: Record<Shortcut, keyof Modules> = {
  properties: 'properties',
  development: 'development_building',
  maintenance: 'maintenance',
  loanCalculator: 'loan_calculator',
};

/** Buyer and admin grants are not business roles. */
const isBusiness = (role: Schemas['Role']) => role !== 'buyer' && role !== 'admin';

/** The approved business grants, in grant order: the business zone lists their roles. */
export function approvedBusinessGrants(me: Pick<Me, 'role_grants'>) {
  return me.role_grants.filter((grant) => isBusiness(grant.role) && grant.state === 'approved');
}

export function homeView(me: Me, modules: Modules | null | undefined): HomeView {
  const business = me.role_grants.filter((grant) => isBusiness(grant.role));
  const banners = business
    .map((grant, order) => ({ grant, order, rank: RANK[grant.state] }))
    .filter((entry): entry is typeof entry & { rank: number } => entry.rank !== undefined)
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map(({ grant }) => ({ grantId: grant.id, role: grant.role, subtype: grant.role_subtype, state: grant.state }));
  const approved = approvedBusinessGrants(me).map((grant) => grant.role_subtype);
  // As the app: no shortcut until the module flags arrive (a failed config never links to a switched-off module).
  const shortcuts = modules ? (Object.keys(SHORTCUT_MODULE) as Shortcut[]).filter((shortcut) => modules[SHORTCUT_MODULE[shortcut]]) : [];
  return {
    firstName: me.user.first_name,
    banners,
    shortcuts,
    business: approved.length > 0 ? { workspace: workspaceRole(me) !== null, roles: approved } : null,
  };
}

export const SHORTCUT_PATH: Record<Shortcut, string> = {
  properties: '/properties',
  development: '/development',
  maintenance: '/maintenance',
  loanCalculator: '/loan-calculator',
};
