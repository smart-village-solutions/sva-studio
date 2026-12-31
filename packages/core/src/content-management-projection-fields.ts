import type { ContentJsonValue } from './content-management-access-state.js';

export type IamStaticPageVersionFilter = 'standard' | 'versioned';

export const readIamStaticPageVariant = (payload: ContentJsonValue) => {
  if (!payload || typeof payload !== 'object' || !('staticPageVariant' in payload)) return undefined;
  const variant = payload.staticPageVariant;
  if (!variant || typeof variant !== 'object' || Array.isArray(variant)) return undefined;
  const { name, version, latest } = variant as Record<string, ContentJsonValue>;
  if (typeof name !== 'string' || (version !== null && typeof version !== 'string')) return undefined;
  return { name, version, latest: latest === true };
};

const numericAppVersion = (version: string | null) =>
  version && /^\d+(?:\.\d+)*$/.test(version) ? version.split('.').map(BigInt) : null;

export const compareStaticPageVersions = (
  left: { id: string; version: string | null },
  right: { id: string; version: string | null }
): number => {
  const a = numericAppVersion(left.version);
  const b = numericAppVersion(right.version);
  if (!a || !b) {
    if (Boolean(a) !== Boolean(b)) return a ? -1 : 1;
    if (left.version === right.version) return 0;
    if (left.version === null) return -1;
    if (right.version === null) return 1;
    return left.version.localeCompare(right.version);
  }
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (b[index] ?? 0n) - (a[index] ?? 0n);
    if (difference) return difference > 0n ? 1 : -1;
  }
  return left.id.localeCompare(right.id, undefined, { numeric: true });
};

export const iamJobListTemporalStates = ['planned', 'ongoing', 'ended', 'incomplete'] as const;

const isJobCalendarDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const resolveIamJobTemporalState = (
  publicationDate: string,
  dateEnd: string | undefined,
  today: string
): (typeof iamJobListTemporalStates)[number] => {
  if (!dateEnd || !isJobCalendarDate(publicationDate) || !isJobCalendarDate(dateEnd) || dateEnd < publicationDate) {
    return 'incomplete';
  }
  if (publicationDate > today) return 'planned';
  return dateEnd < today ? 'ended' : 'ongoing';
};

export type IamJobListFilters = Readonly<{
  employmentType?: string;
  visible?: 'true' | 'false';
  temporal?: (typeof iamJobListTemporalStates)[number];
}>;

export type IamProjectedJobFields = Readonly<{
  employer: string;
  employmentType: string;
  publicationDate: string;
  dateEnd: string;
  visible: boolean;
}>;

export const readIamProjectedJobFields = (
  payload: ContentJsonValue
): IamProjectedJobFields | undefined => {
  if (!payload || typeof payload !== 'object' || !('jobList' in payload)) return undefined;
  const job = payload.jobList;
  if (!job || typeof job !== 'object' || Array.isArray(job)) return undefined;
  const { employer, employmentType, publicationDate, dateEnd, visible } =
    job as Record<string, ContentJsonValue>;
  if (
    typeof employer !== 'string' ||
    typeof employmentType !== 'string' ||
    typeof publicationDate !== 'string' ||
    typeof dateEnd !== 'string' ||
    typeof visible !== 'boolean'
  ) return undefined;
  return { employer, employmentType, publicationDate, dateEnd, visible };
};

export type IamConstructionSiteListFilters = Readonly<{
  category?: string;
  dateStart?: string;
  dateEnd?: string;
}>;

export type IamProjectedConstructionSiteFields = Readonly<{
  location: string;
  dateStart: string;
  dateEnd: string;
  categoryNames: readonly string[];
}>;

export const readIamProjectedConstructionSiteFields = (
  payload: ContentJsonValue
): IamProjectedConstructionSiteFields | undefined => {
  if (!payload || typeof payload !== 'object' || !('constructionSiteList' in payload)) return undefined;
  const site = payload.constructionSiteList;
  if (!site || typeof site !== 'object' || Array.isArray(site)) return undefined;
  const { location, dateStart, dateEnd, categoryNames } = site as Record<string, ContentJsonValue>;
  if (
    typeof location !== 'string' ||
    typeof dateStart !== 'string' ||
    typeof dateEnd !== 'string' ||
    !Array.isArray(categoryNames) ||
    !categoryNames.every((name): name is string => typeof name === 'string')
  ) return undefined;
  return { location, dateStart, dateEnd, categoryNames };
};
