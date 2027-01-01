import type {
  ContentJsonValue,
  IamContentListItem,
  IamProjectedConstructionSiteFields,
  IamProjectedJobFields,
} from '@sva/core';

import { createMainserverItemAccess, type PermissionView } from './iam-content-list-mainserver-access.js';

type MainserverDataProvider = Readonly<{
  id?: string;
  name?: string;
}>;

type MainserverCategorizedItem = Readonly<{
  id: string;
  contentType: string;
  categories?: readonly Readonly<{ id?: string; name?: string }>[];
  visible?: boolean;
  createdAt: string;
  updatedAt: string;
  dataProvider?: MainserverDataProvider;
}>;

type MainserverNewsItem = MainserverCategorizedItem &
  Readonly<{
    pushNotificationsSentAt?: string;
    title?: string;
    contentBlocks?: readonly Readonly<{ title?: string }>[];
    author: string;
    payload?: unknown;
    publishedAt?: string;
  }>;

type MainserverEventItem = MainserverCategorizedItem & Readonly<{
  title?: string;
  description?: string;
  categoryName?: string;
  categoryId?: string;
  dates?: unknown;
  location?: unknown;
  addresses?: unknown;
  contacts?: unknown;
  urls?: unknown;
  tags?: unknown;
  pointOfInterestId?: string;
}>;

type MainserverPoiItem = MainserverCategorizedItem & Readonly<{
  name?: string;
  description?: string;
  mobileDescription?: string;
  active?: boolean;
  categoryName?: string;
  categoryId?: string;
  payload?: unknown;
  location?: unknown;
  addresses?: unknown;
  contact?: unknown;
  openingHours?: unknown;
  webUrls?: unknown;
  tags?: unknown;
}>;

type MainserverGenericItem = MainserverCategorizedItem & Readonly<{
  jobList?: IamProjectedJobFields;
  constructionSiteList?: IamProjectedConstructionSiteFields;
  title?: string;
  genericType?: string;
  pointOfInterestId?: string;
  author?: string;
  keywords?: string;
  payload?: unknown;
  contacts?: unknown;
  webUrls?: unknown;
  addresses?: unknown;
  contentBlocks?: unknown;
  openingHours?: unknown;
  mediaContents?: unknown;
  locations?: unknown;
  dates?: unknown;
  accessibilityInformations?: unknown;
  priceInformations?: unknown;
  publishedAt?: string;
}>;

type MainserverSurveyLocalizedText = Readonly<Record<string, string>>;

type MainserverSurveyItem = Readonly<{
  id: string;
  contentType: string;
  title: MainserverSurveyLocalizedText;
  shortDescription?: MainserverSurveyLocalizedText;
  description?: MainserverSurveyLocalizedText;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  startAt?: string;
  endAt?: string;
  resultVisibility: string;
  targetAreaIds: readonly string[];
  showResultsInApp: boolean;
  isAnonymous: boolean;
  questionCount: number;
  participationCount: number;
  submissionCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  archivedAt?: string;
  dataProvider?: MainserverDataProvider;
}>;

const normalizeTitle = (value: string | undefined, fallback: string): string => {
  const normalized = value?.trim();
  return normalized && normalized.length > 0 ? normalized : fallback;
};

const resolveLocalizedText = (
  value: MainserverSurveyLocalizedText | undefined,
  fallback: string
): string => {
  if (!value) {
    return fallback;
  }

  for (const key of ['de', 'de-DE', 'en', 'en-US']) {
    const candidate = value[key]?.trim();
    if (candidate) {
      return candidate;
    }
  }

  for (const candidate of Object.values(value)) {
    const normalized = candidate.trim();
    if (normalized) {
      return normalized;
    }
  }

  return fallback;
};

const toContentJsonValue = (value: unknown): ContentJsonValue =>
  JSON.parse(JSON.stringify(value ?? null)) as ContentJsonValue;

const directCategoryIds = (
  categories: MainserverNewsItem['categories'],
  primaryCategoryId?: string
): string[] =>
  [...new Set([primaryCategoryId, ...(categories ?? []).map(({ id }) => id)])].filter(
    (id): id is string => Boolean(id)
  );

const resolveNewsTitle = (item: MainserverNewsItem): string =>
  normalizeTitle(item.title, normalizeTitle(item.contentBlocks?.[0]?.title, item.id));

const mapDataProviderProjection = (
  dataProvider: Readonly<{ id?: string; name?: string }> | undefined
): Pick<IamContentListItem, 'sourceDataProviderId' | 'sourceDataProviderName'> => ({
  ...(dataProvider?.id ? { sourceDataProviderId: dataProvider.id } : {}),
  ...(dataProvider?.name ? { sourceDataProviderName: dataProvider.name } : {}),
});

const mapNewsProjectionPayload = (item: MainserverNewsItem): ContentJsonValue => {
  const payload =
    item.payload && typeof item.payload === 'object' && !Array.isArray(item.payload)
      ? item.payload
      : undefined;
  if (!payload && !item.categories?.length && !item.pushNotificationsSentAt)
    return toContentJsonValue(item.payload);
  return toContentJsonValue({
    ...payload,
    ...(item.pushNotificationsSentAt
      ? { pushNotificationsSentAt: item.pushNotificationsSentAt }
      : {}),
    ...(item.categories?.length ? { categories: item.categories } : {}),
    mainserverCategoryIds: directCategoryIds(item.categories),
  });
};

export const mapNewsItem = (
  item: MainserverNewsItem,
  instanceId: string,
  permissions: readonly PermissionView[]
): IamContentListItem => ({
  id: item.id,
  instanceId,
  contentType: item.contentType,
  title: resolveNewsTitle(item),
  createdAt: item.createdAt,
  createdBy: item.author,
  updatedAt: item.updatedAt,
  updatedBy: item.author,
  authorDisplayMode: 'organization',
  author: item.author,
  ...mapDataProviderProjection(item.dataProvider),
  payload: mapNewsProjectionPayload(item),
  status: item.visible === false ? 'draft' : 'published',
  validationState: 'valid',
  historyRef: `mainserver:news:${item.id}`,
  publishedAt: item.publishedAt,
  access: createMainserverItemAccess(item.contentType, permissions),
});

export const mapEventItem = (
  item: MainserverEventItem,
  instanceId: string,
  permissions: readonly PermissionView[]
): IamContentListItem => ({
  id: item.id,
  instanceId,
  contentType: item.contentType,
  title: normalizeTitle(item.title, item.id),
  createdAt: item.createdAt,
  createdBy: 'mainserver',
  updatedAt: item.updatedAt,
  updatedBy: 'mainserver',
  authorDisplayMode: 'organization',
  author: 'mainserver',
  ...mapDataProviderProjection(item.dataProvider),
  payload: toContentJsonValue({
    description: item.description,
    categoryName: item.categoryName,
    categoryId: item.categoryId,
    mainserverCategoryIds: directCategoryIds(item.categories, item.categoryId),
    categories: item.categories,
    dates: item.dates,
    addresses: item.addresses,
    location: item.location,
    contacts: item.contacts,
    urls: item.urls,
    tags: item.tags,
    pointOfInterestId: item.pointOfInterestId,
  }),
  status: item.visible === false ? 'draft' : 'published',
  validationState: 'valid',
  historyRef: `mainserver:events:${item.id}`,
  access: createMainserverItemAccess(item.contentType, permissions),
});

export const mapPoiItem = (
  item: MainserverPoiItem,
  instanceId: string,
  permissions: readonly PermissionView[]
): IamContentListItem => ({
  id: item.id,
  instanceId,
  contentType: item.contentType,
  title: normalizeTitle(item.name, item.id),
  createdAt: item.createdAt,
  createdBy: 'mainserver',
  updatedAt: item.updatedAt,
  updatedBy: 'mainserver',
  authorDisplayMode: 'organization',
  author: 'mainserver',
  ...mapDataProviderProjection(item.dataProvider),
  payload: toContentJsonValue({
    description: item.description,
    mobileDescription: item.mobileDescription,
    active: item.active,
    categoryName: item.categoryName,
    categoryId: item.categoryId,
    mainserverCategoryIds: directCategoryIds(item.categories, item.categoryId),
    categories: item.categories,
    payload: item.payload,
    addresses: item.addresses,
    location: item.location,
    contact: item.contact,
    openingHours: item.openingHours,
    webUrls: item.webUrls,
    tags: item.tags,
  }),
  status: item.visible === false ? 'draft' : 'published',
  validationState: 'valid',
  historyRef: `mainserver:poi:${item.id}`,
  access: createMainserverItemAccess(item.contentType, permissions),
});

export const mapTourItem = (item: Readonly<{
  id: string;
  name?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  visible?: boolean | null;
  active?: boolean | null;
  categories: readonly Readonly<{ id: string; name?: string | null }>[];
  dataProvider?: Readonly<{ id: string; name?: string | null }> | null;
}>, instanceId: string): IamContentListItem => ({
  id: item.id,
  instanceId,
  contentType: 'tours.tour',
  title: normalizeTitle(item.name ?? undefined, item.id),
  createdAt: item.createdAt ?? item.updatedAt ?? '',
  createdBy: 'mainserver',
  updatedAt: item.updatedAt ?? item.createdAt ?? '',
  updatedBy: 'mainserver',
  authorDisplayMode: 'organization',
  author: 'mainserver',
  ...mapDataProviderProjection(item.dataProvider ? { id: item.dataProvider.id, name: item.dataProvider.name ?? undefined } : undefined),
  payload: toContentJsonValue({
    active: item.active,
    mainserverCategoryIds: item.categories.map(({ id }) => id),
    categoryNames: item.categories.flatMap(({ name }) => typeof name === 'string' ? [name] : []),
  }),
  status: item.visible === true ? 'published' : 'draft',
  validationState: 'valid',
  historyRef: `mainserver:tours:${item.id}`,
  access: createMainserverItemAccess('tours.tour', []),
});

export const mapGenericItem = (
  item: MainserverGenericItem,
  instanceId: string,
  permissions: readonly PermissionView[]
): IamContentListItem => ({
  id: item.id,
  instanceId,
  contentType: item.contentType,
  title: normalizeTitle(item.title, item.id),
  createdAt: item.createdAt,
  createdBy: item.author ?? 'mainserver',
  updatedAt: item.updatedAt,
  updatedBy: item.author ?? 'mainserver',
  authorDisplayMode: 'organization',
  author: item.author ?? 'mainserver',
  ...mapDataProviderProjection(item.dataProvider),
  payload: toContentJsonValue({
    genericType: item.genericType,
    ...(item.jobList ? { jobList: item.jobList } : {}),
    ...(item.constructionSiteList ? { constructionSiteList: item.constructionSiteList } : {}),
    ...(item.pointOfInterestId ? { pointOfInterestId: item.pointOfInterestId } : {}),
    keywords: item.keywords,
    payload: item.payload,
    mainserverCategoryIds: directCategoryIds(item.categories),
    categories: item.categories,
    contacts: item.contacts,
    webUrls: item.webUrls,
    addresses: item.addresses,
    contentBlocks: item.contentBlocks,
    openingHours: item.openingHours,
    mediaContents: item.mediaContents,
    locations: item.locations,
    dates: item.dates,
    accessibilityInformations: item.accessibilityInformations,
    priceInformations: item.priceInformations,
  }),
  status: item.visible === false ? 'draft' : 'published',
  validationState: 'valid',
  historyRef: `mainserver:generic-items:${item.id}`,
  ...(item.publishedAt ? { publishedAt: item.publishedAt } : {}),
  access: createMainserverItemAccess(item.contentType, permissions),
});

const mapSurveyStatus = (status: MainserverSurveyItem['status']): IamContentListItem['status'] => {
  switch (status) {
    case 'DRAFT':
      return 'draft';
    case 'ARCHIVED':
      return 'archived';
    default:
      return 'published';
  }
};

export const mapSurveyItem = (
  item: MainserverSurveyItem,
  instanceId: string,
  permissions: readonly PermissionView[]
): IamContentListItem => ({
  id: item.id,
  instanceId,
  contentType: item.contentType,
  title: resolveLocalizedText(item.title, item.id),
  createdAt: item.createdAt,
  createdBy: 'mainserver',
  updatedAt: item.updatedAt,
  updatedBy: 'mainserver',
  authorDisplayMode: 'organization',
  author: 'mainserver',
  ...mapDataProviderProjection(item.dataProvider),
  payload: toContentJsonValue({
    shortDescription: item.shortDescription,
    description: item.description,
    startAt: item.startAt,
    endAt: item.endAt,
    resultVisibility: item.resultVisibility,
    targetAreaIds: item.targetAreaIds,
    showResultsInApp: item.showResultsInApp,
    isAnonymous: item.isAnonymous,
    questionCount: item.questionCount,
    participationCount: item.participationCount,
    submissionCount: item.submissionCount,
  }),
  status: mapSurveyStatus(item.status),
  validationState: 'valid',
  historyRef: `mainserver:surveys:${item.id}`,
  ...(item.publishedAt ? { publishedAt: item.publishedAt } : {}),
  ...(item.startAt ? { publishFrom: item.startAt } : {}),
  ...(item.endAt ? { publishUntil: item.endAt } : {}),
  access: createMainserverItemAccess(item.contentType, permissions),
});
