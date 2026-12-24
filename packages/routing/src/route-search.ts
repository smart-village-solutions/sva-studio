export type IamRouteTab = 'rights' | 'governance' | 'dsr' | 'deletion-rules';
export type OrganizationDetailRouteTab = 'organization' | 'memberships';
export type RoleDetailRouteTab = 'general' | 'permissions' | 'assignments' | 'sync';

export type UiPatternsSearch = Readonly<{ example?: string; state?: string }>;

const readPatternId = (value: unknown) =>
  typeof value === 'string' && value.length <= 80 && /^[a-z0-9-]+$/.test(value) ? value : undefined;

export const normalizeUiPatternsSearch = (search: Record<string, unknown>): UiPatternsSearch => ({
  example: readPatternId(search.example),
  state: readPatternId(search.state),
});

export const normalizeIamTab = (value: unknown): IamRouteTab => {
  if (value === 'governance' || value === 'dsr' || value === 'deletion-rules') {
    return value;
  }

  return 'rights';
};

export const normalizeRoleDetailTab = (value: unknown): RoleDetailRouteTab => {
  if (value === 'permissions' || value === 'assignments' || value === 'sync') {
    return value;
  }

  return 'general';
};

export const normalizeOrganizationDetailTab = (value: unknown): OrganizationDetailRouteTab =>
  value === 'memberships' ? 'memberships' : 'organization';

export const packageCategories = [
  'content',
  'app',
  'services',
  'mobility',
  'participation',
  'tools',
] as const;
export type PackageCategory = (typeof packageCategories)[number];
export type PackageTab = 'overview' | 'settings' | 'versions';
export type PackageSearch = Readonly<{
  view?: 'table';
  scope?: 'planned';
  category?: PackageCategory;
  activation?: 'assigned' | 'inactive';
  q?: string;
  instance?: string;
}>;

export const normalizePackageTab = (value: unknown): PackageTab =>
  value === 'settings' || value === 'versions' ? value : 'overview';

export const normalizePackageSearch = (search: Record<string, unknown>): PackageSearch => ({
  view: search.view === 'table' ? 'table' : undefined,
  scope: search.scope === 'planned' ? 'planned' : undefined,
  category: packageCategories.find((category) => category === search.category),
  activation:
    search.scope !== 'planned' &&
    (search.activation === 'assigned' || search.activation === 'inactive')
      ? search.activation
      : undefined,
  q: typeof search.q === 'string' && search.q.length <= 120 ? search.q || undefined : undefined,
  instance:
    typeof search.instance === 'string' && search.instance.length <= 120
      ? search.instance || undefined
      : undefined,
});
