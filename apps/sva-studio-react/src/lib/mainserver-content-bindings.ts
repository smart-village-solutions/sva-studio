import {
  iamJobListTemporalStates,
  readIamProjectedConstructionSiteFields,
  readIamProjectedJobFields,
  readIamStaticPageVariant,
  resolveIamJobTemporalState,
  type ContentJsonValue,
  type IamConstructionSiteListFilters,
  type IamContentListQuery,
  type IamJobListFilters,
} from '@sva/core';
import {
  isCalendarDate,
  normalizeContentListSearchParam,
  type ContentListSearchParamFormat,
} from '@sva/plugin-sdk';
import type { SvaMainserverProjectedPayloadField } from '@sva/sva-mainserver';

/**
 * Host bindings for content types whose source of truth is the Mainserver.
 *
 * The plugin SDK owns the content type itself (`contentType`, `studioContentType`,
 * `mainserverGenericType`). This table only adds what the host needs to serve it:
 * the REST collection segment, the read action, the upstream search model and
 * declared payload filters. Every host list, union and lookup over Mainserver
 * content types derives from here. `mainserver-content-registry.server.ts`
 * checks the table against the plugin SDK registry at startup, and
 * `mainserver-content-bindings.test.ts` checks it against the Mainserver adapter's types.
 *
 * This module is client-safe: keep it free of server and plugin imports.
 */

export type MainserverUpstreamModel =
  'NewsItem' | 'EventRecord' | 'PointOfInterest' | 'GenericItem';

export type MainserverPayloadFilterParam = keyof Pick<
  IamContentListQuery,
  'languageCode' | 'poiId'
>;
export type MainserverPayloadFilters = Partial<Record<MainserverPayloadFilterParam, string>>;
type MainserverListFilters = MainserverPayloadFilters &
  Pick<IamContentListQuery, 'jobFilters' | 'constructionSiteFilters' | 'staticPageVersion'>;

export type MainserverPayloadFilter = Readonly<{
  /** Query and search param; the plugin declares it in `contentUi.hostContentList`. */
  param: MainserverPayloadFilterParam;
  /** Field the adapter projects into the payload (`payload_json ->> payloadKey`). */
  payloadKey: SvaMainserverProjectedPayloadField;
  /** The plugin's declared format. `lowercase` filters compare case-insensitively. */
  format: ContentListSearchParamFormat;
}>;

export type MainserverContentBinding = Readonly<{
  contentType: string;
  readAction: `${string}.read`;
  /** Tenant module that must be available before reading its projection. */
  readModuleId?: string;
  /**
   * Segment under `/api/v1/mainserver/` for types that use the shared mutation and projection
   * refresh path. Static pages have their own adapter route and refresh flow, so they have none.
   */
  collectionSegment?: string;
  /** Upstream model of search candidates; absent for types the search does not index. */
  upstreamModel?: MainserverUpstreamModel;
  /** Read permissions without an organization scope may still match organization-bound grants. */
  organizationOptional?: true;
  exactProjectionOwnership?: true;
  payloadFilters?: readonly MainserverPayloadFilter[];
  readListFilters?: (read: (param: string) => unknown) => MainserverListFilters;
  matchesListPayload?: (payload: ContentJsonValue, query: IamContentListQuery, today: string) =>
    boolean | undefined;
}>;

const readConstructionSiteListFilters = (
  read: (param: string) => unknown
): IamConstructionSiteListFilters => {
  const category = normalizeContentListSearchParam({ param: 'category' }, read('category'));
  const dateStart = read('dateStart');
  const dateEnd = read('dateEnd');
  return {
    ...(category && category.length <= 1000 ? { category } : {}),
    ...(typeof dateStart === 'string' && isCalendarDate(dateStart) ? { dateStart } : {}),
    ...(typeof dateEnd === 'string' && isCalendarDate(dateEnd) ? { dateEnd } : {}),
  };
};

const matchesConstructionSiteListPayload: NonNullable<MainserverContentBinding['matchesListPayload']> = (
  payload,
  { constructionSiteFilters }
) => {
  const { category, dateStart, dateEnd } = constructionSiteFilters ?? {};
  if (!category && !dateStart && !dateEnd) return true;
  const site = readIamProjectedConstructionSiteFields(payload);
  if (!site) return undefined;
  return (
    (!category || site.categoryNames.includes(category)) &&
    (!dateStart || (site.dateEnd !== '' && site.dateEnd >= dateStart)) &&
    (!dateEnd || (site.dateStart !== '' && site.dateStart <= dateEnd))
  );
};

const readJobsListFilters = (read: (param: keyof IamJobListFilters) => unknown): IamJobListFilters => {
  const employmentType = normalizeContentListSearchParam({ param: 'employmentType' }, read('employmentType'));
  const visible = read('visible');
  const requestedTemporal = read('temporal');
  const temporal = iamJobListTemporalStates.find((state) => state === requestedTemporal);
  return {
    ...(employmentType && employmentType.length <= 1000 ? { employmentType } : {}),
    ...(visible === 'true' || visible === 'false' ? { visible } : {}),
    ...(temporal ? { temporal } : {}),
  };
};

const matchesJobListPayload: NonNullable<MainserverContentBinding['matchesListPayload']> = (
  payload,
  { jobFilters },
  today
) => {
  const { employmentType, visible, temporal } = jobFilters ?? {};
  if (!employmentType && !visible && !temporal) return true;
  const job = readIamProjectedJobFields(payload);
  if (!job) return undefined;
  return (
    (!employmentType || job.employmentType === employmentType) &&
    (!visible || job.visible === (visible === 'true')) &&
    (!temporal || resolveIamJobTemporalState(job.publicationDate, job.dateEnd, today) === temporal)
  );
};

export const mainserverContentBindings = [
  {
    contentType: 'news.article',
    readAction: 'news.read',
    collectionSegment: 'news',
    upstreamModel: 'NewsItem',
    organizationOptional: true,
  },
  {
    contentType: 'events.event-record',
    readAction: 'events.read',
    collectionSegment: 'events',
    upstreamModel: 'EventRecord',
    organizationOptional: true,
  },
  {
    contentType: 'poi.point-of-interest',
    readAction: 'poi.read',
    collectionSegment: 'poi',
    upstreamModel: 'PointOfInterest',
    organizationOptional: true,
  },
  { contentType: 'tours.tour', readAction: 'tours.read', collectionSegment: 'tours' },
  {
    contentType: 'generic-items.generic-item',
    readAction: 'generic-items.read',
    collectionSegment: 'generic-items',
    upstreamModel: 'GenericItem',
  },
  {
    contentType: 'faq.faq',
    readAction: 'faq.read',
    collectionSegment: 'faqs',
    upstreamModel: 'GenericItem',
    payloadFilters: [{ param: 'languageCode', payloadKey: 'languageCode', format: 'lowercase' }],
  },
  {
    contentType: 'cockpit-cards.cockpit-card',
    readAction: 'cockpit-cards.read',
    collectionSegment: 'cockpit-cards',
    upstreamModel: 'GenericItem',
  },
  {
    contentType: 'construction-sites.construction-site',
    readAction: 'construction-sites.read',
    readModuleId: 'construction-sites',
    collectionSegment: 'construction-sites',
    upstreamModel: 'GenericItem',
    exactProjectionOwnership: true,
    readListFilters: (read) => ({ constructionSiteFilters: readConstructionSiteListFilters(read) }),
    matchesListPayload: matchesConstructionSiteListPayload,
  },
  {
    contentType: 'jobs.job',
    readAction: 'jobs.read',
    readModuleId: 'jobs',
    collectionSegment: 'jobs',
    upstreamModel: 'GenericItem',
    exactProjectionOwnership: true,
    readListFilters: (read) => ({ jobFilters: readJobsListFilters(read) }),
    matchesListPayload: matchesJobListPayload,
  },
  {
    contentType: 'projects.project',
    readAction: 'projects.read',
    collectionSegment: 'projects',
    upstreamModel: 'GenericItem',
  },
  {
    contentType: 'vouchers.voucher',
    readAction: 'vouchers.read',
    collectionSegment: 'vouchers',
    upstreamModel: 'GenericItem',
    payloadFilters: [{ param: 'poiId', payloadKey: 'pointOfInterestId', format: 'numeric-id' }],
  },
  { contentType: 'surveys.survey', readAction: 'surveys.read', collectionSegment: 'surveys' },
  {
    contentType: 'static-pages.page',
    readAction: 'static-pages.read',
    readModuleId: 'static-pages',
    readListFilters: (read) => {
      const version = read('version');
      return version === 'standard' || version === 'versioned' ? { staticPageVersion: version } : {};
    },
    matchesListPayload: (payload, { staticPageVersion }) => {
      if (!staticPageVersion) return true;
      const variant = readIamStaticPageVariant(payload);
      return variant ? (variant.version === null) === (staticPageVersion === 'standard') : undefined;
    },
  },
] as const satisfies readonly MainserverContentBinding[];

type DeclaredBinding = (typeof mainserverContentBindings)[number];

export type MainserverContentType = DeclaredBinding['contentType'];
/** Content types served by a REST collection: they can be mutated and refreshed after mutations. */
export type MainserverCollectionContentType = Extract<
  DeclaredBinding,
  { collectionSegment: string }
>['contentType'];
export type MainserverGenericItemContentType = Extract<
  DeclaredBinding,
  { upstreamModel: 'GenericItem' }
>['contentType'];

export const mainserverContentTypes: readonly MainserverContentType[] =
  mainserverContentBindings.map((binding) => binding.contentType);

const bindingByContentType: ReadonlyMap<string, MainserverContentBinding> = new Map(
  mainserverContentBindings.map((binding) => [binding.contentType, binding])
);
const contentTypeBySegment: ReadonlyMap<string, MainserverCollectionContentType> = new Map(
  mainserverContentBindings.flatMap((binding) =>
    'collectionSegment' in binding ? [[binding.collectionSegment, binding.contentType]] : []
  )
);

export const isMainserverContentType = (value: string): value is MainserverContentType =>
  bindingByContentType.has(value);

export const isMainserverGenericItemContentType = (
  value: string
): value is MainserverGenericItemContentType =>
  getMainserverContentBinding(value)?.upstreamModel === 'GenericItem';

export const getMainserverContentBinding = (
  contentType: string
): MainserverContentBinding | undefined => bindingByContentType.get(contentType);

/** Read action for a content type; non-Mainserver content uses the core `content.read`. */
export const resolveContentReadAction = (contentType: string): `${string}.read` =>
  getMainserverContentBinding(contentType)?.readAction ?? 'content.read';

export const usesMainserverLanguageOrder = (contentType: string | undefined): boolean =>
  contentType === 'faq.faq' || contentType === 'cockpit-cards.cockpit-card';

export const resolveMainserverContentTypeBySegment = (
  segment: string
): MainserverCollectionContentType | undefined => contentTypeBySegment.get(segment);

/** Reads and normalizes the payload filters declared for `contentType`; other filters are dropped. */
export const readMainserverPayloadFilters = (
  contentType: string | undefined,
  read: (param: MainserverPayloadFilterParam) => unknown
): MainserverPayloadFilters => {
  const filters = contentType
    ? getMainserverContentBinding(contentType)?.payloadFilters
    : undefined;
  return Object.fromEntries(
    (filters ?? []).flatMap((filter) => {
      const value = normalizeContentListSearchParam(filter, read(filter.param));
      return value ? [[filter.param, value]] : [];
    })
  );
};

export const readMainserverListFilters = (
  contentType: string | undefined,
  read: (param: string) => unknown
): MainserverListFilters => ({
  ...readMainserverPayloadFilters(contentType, read),
  ...(contentType ? getMainserverContentBinding(contentType)?.readListFilters?.(read) : undefined),
});
