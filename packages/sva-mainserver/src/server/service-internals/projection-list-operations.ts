import { projectionPosition } from './mappers-shared-schemas.js';
import type {
  SvaMainserverConnectionInput,
  SvaMainserverInstanceConfig,
  SvaMainserverGenericTypeOwnership,
  SvaMainserverListQuery,
  SvaMainserverProjectedPayloadField,
  SvaMainserverProjectionContentType,
  SvaMainserverProjectionListItem,
  SvaMainserverProjectionListResult,
  SvaMainserverProjectionSource,
} from '../../types.js';
import {
  getSvaMainserverProjectionContentType,
  svaMainserverProjectionContentTypes,
} from '../../projection-content-types.js';
import {
  svaMainserverEventProjectionListDocument,
  svaMainserverGenericItemProjectionListDocument,
  svaMainserverNewsProjectionListDocument,
  svaMainserverPoiProjectionListDocument,
  svaMainserverSurveyProjectionListDocument,
} from '../../generated/projection-lists.js';
import { loadFilteredGenericItemProjectionPage } from './projection-filtered-pagination.js';
import { mapJobListFields } from './generic-item-mappers.js';
import { mapConstructionSiteListFields } from '../construction-sites-source.js';
import { normalizeVisibleListQuery, type GraphqlExecutor } from './shared.js';

type RawItem = Record<string, unknown>;

const stringValue = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;

const localizedTitle = (value: unknown): string | undefined => {
  if (typeof value === 'string') return stringValue(value);
  if (!value || typeof value !== 'object') return undefined;
  for (const candidate of Object.values(value)) {
    const title = stringValue(candidate);
    if (title) return title;
  }
  return undefined;
};

const mapProvider = (value: unknown): SvaMainserverProjectionListItem['dataProvider'] => {
  if (!value || typeof value !== 'object') return undefined;
  const source = value as RawItem;
  const id = stringValue(source.id);
  const name = stringValue(source.name);
  return id || name ? { ...(id ? { id } : {}), ...(name ? { name } : {}) } : undefined;
};

const firstContentBlockTitle = (value: unknown): string | undefined => {
  if (!Array.isArray(value)) return undefined;
  const firstBlock = value[0];
  if (!firstBlock || typeof firstBlock !== 'object') return undefined;
  return localizedTitle((firstBlock as RawItem).title);
};

const readNestedString = (value: unknown, key: string): string | undefined =>
  value && typeof value === 'object' ? stringValue((value as RawItem)[key]) : undefined;

const payloadFieldReaders: Readonly<
  Record<SvaMainserverProjectedPayloadField, (source: RawItem) => string | undefined>
> = {
  languageCode: (source) => readNestedString(source.payload, 'languageCode'),
  pointOfInterestId: (source) => readNestedString(source.pointOfInterest, 'id'),
};

const mapPayloadFields = (
  source: RawItem,
  contentType: SvaMainserverProjectionContentType
): Partial<Record<SvaMainserverProjectedPayloadField, string>> => {
  const payloadFields = getSvaMainserverProjectionContentType(contentType)?.payloadFields ?? [];
  return Object.fromEntries(
    payloadFields.flatMap((field) => {
      const value = payloadFieldReaders[field](source);
      return value ? [[field, value]] : [];
    })
  );
};

const mapCategoryIds = (source: RawItem): Pick<SvaMainserverProjectionListItem, 'categoryIds'> => {
  const categories: unknown[] = Array.isArray(source.categories) ? source.categories : [];
  const ids = new Set<string>();
  for (const category of [source.category, ...categories]) {
    const id =
      category && typeof category === 'object' && 'id' in category
        ? stringValue(category.id)
        : undefined;
    if (id) ids.add(id);
  }
  return ids.size > 0 ? { categoryIds: [...ids] } : {};
};

const resolveTitle = (source: RawItem, definition: ProjectionListDefinition): string | undefined =>
  localizedTitle(source[definition.titleField]) ??
  (definition.titleFallback === 'firstContentBlock'
    ? firstContentBlockTitle(source.contentBlocks)
    : undefined);

const mapItem = (
  value: unknown,
  contentType: SvaMainserverProjectionContentType,
  definition: ProjectionListDefinition
): SvaMainserverProjectionListItem | null => {
  if (!value || typeof value !== 'object') return null;
  const source = value as RawItem;
  const id = stringValue(source.id);
  if (!id) return null;
  const createdAt =
    stringValue(source.createdAt) ?? stringValue(source.updatedAt) ?? new Date(0).toISOString();
  const updatedAt = stringValue(source.updatedAt) ?? createdAt;
  const title = resolveTitle(source, definition) ?? id;
  const publication = stringValue(source.publishedAt) ?? stringValue(source.publicationDate);
  const provider = mapProvider(source.dataProvider);
  const jobList = contentType === 'jobs.job' ? mapJobListFields(source) : undefined;
  const constructionSiteList = contentType === 'construction-sites.construction-site'
    ? mapConstructionSiteListFields(source)
    : undefined;
  return {
    id,
    contentType,
    title,
    createdAt,
    updatedAt,
    ...(stringValue(source.author) ? { author: stringValue(source.author) } : {}),
    ...(publication ? { publishedAt: publication } : {}),
    ...(typeof source.visible === 'boolean' ? { visible: source.visible } : {}),
    ...(typeof source.active === 'boolean' ? { active: source.active } : {}),
    ...(stringValue(source.status) ? { status: stringValue(source.status) } : {}),
    ...projectionPosition(source),
    ...mapCategoryIds(source),
    ...mapPayloadFields(source, contentType),
    ...(jobList ? { jobList } : {}),
    ...(constructionSiteList ? { constructionSiteList } : {}),
    ...(provider ? { dataProvider: provider } : {}),
  };
};

type ProjectionListDefinition = Readonly<{
  document: string;
  operationName: string;
  responseField: string;
  titleField: 'title' | 'name';
  /** Where to read a title from when the record has none. */
  titleFallback?: 'firstContentBlock';
  order: string;
  paginated: boolean;
}>;

/** One GraphQL list per upstream collection; content types pick theirs by `source`. */
const listDefinitions: Readonly<Record<SvaMainserverProjectionSource, ProjectionListDefinition>> = {
  news: {
    document: svaMainserverNewsProjectionListDocument,
    operationName: 'SvaMainserverNewsProjectionList',
    responseField: 'newsItems',
    titleField: 'title',
    titleFallback: 'firstContentBlock',
    order: 'updatedAt_DESC',
    paginated: true,
  },
  events: {
    document: svaMainserverEventProjectionListDocument,
    operationName: 'SvaMainserverEventProjectionList',
    responseField: 'eventRecords',
    titleField: 'title',
    order: 'updatedAt_DESC',
    paginated: true,
  },
  poi: {
    document: svaMainserverPoiProjectionListDocument,
    operationName: 'SvaMainserverPoiProjectionList',
    responseField: 'pointsOfInterest',
    titleField: 'name',
    order: 'updatedAt_DESC',
    paginated: true,
  },
  'generic-items': {
    document: svaMainserverGenericItemProjectionListDocument,
    operationName: 'SvaMainserverGenericItemProjectionList',
    responseField: 'genericItems',
    titleField: 'title',
    order: 'updatedAt_DESC',
    paginated: true,
  },
  surveys: {
    document: svaMainserverSurveyProjectionListDocument,
    operationName: 'SvaMainserverSurveyProjectionList',
    responseField: 'surveys',
    titleField: 'title',
    order: 'updatedAt_DESC',
    paginated: false,
  },
};

export const createProjectionListOperations = (executeGraphqlWithConfig: GraphqlExecutor) => ({
  listProjectionWithConfig: async (
    contentType: SvaMainserverProjectionContentType,
    input: SvaMainserverConnectionInput & SvaMainserverListQuery,
    config: SvaMainserverInstanceConfig,
    genericTypeOwnership: SvaMainserverGenericTypeOwnership
  ): Promise<SvaMainserverProjectionListResult> => {
    const { source } = svaMainserverProjectionContentTypes[contentType];
    const definition = listDefinitions[source];
    const { pageSize } = normalizeVisibleListQuery(input);
    // Background projection continues past the interactive list offset limit.
    const query = { page: Math.max(1, Math.trunc(input.page)), pageSize };
    if (source === 'generic-items') {
      const page = await loadFilteredGenericItemProjectionPage({
        executeGraphqlWithConfig,
        definition,
        contentType,
        connectionInput: input,
        config,
        page: query.page,
        pageSize: query.pageSize,
        ...(input.genericItemScanOffset !== undefined
          ? { genericItemScanOffset: input.genericItemScanOffset }
          : {}),
        genericTypeOwnership,
      });
      const mapped = page.items.map((item) => mapItem(item, contentType, definition));
      const skippedInvalidCount = mapped.filter((item) => item === null).length;
      return {
        data: mapped.filter((item): item is SvaMainserverProjectionListItem => item !== null),
        skippedInvalidCount,
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          hasNextPage: page.hasNextPage,
          ...(page.nextGenericItemScanOffset !== undefined
            ? { nextGenericItemScanOffset: page.nextGenericItemScanOffset }
            : {}),
        },
      };
    }
    const response = await executeGraphqlWithConfig<Record<string, unknown>>(
      {
        ...input,
        document: definition.document,
        operationName: definition.operationName,
        variables: definition.paginated
          ? {
              limit: query.pageSize + 1,
              skip: (query.page - 1) * query.pageSize,
              order: definition.order,
            }
          : { order: definition.order },
      },
      config
    );
    const responseItems = response[definition.responseField];
    if (!Array.isArray(responseItems)) {
      throw new Error(`Invalid projection page structure for ${definition.responseField}.`);
    }
    const upstreamPageItems = definition.paginated
      ? responseItems.slice(0, query.pageSize)
      : responseItems;
    const rawItems: readonly unknown[] = upstreamPageItems;
    const mapped = rawItems.map((item) => mapItem(item, contentType, definition));
    const skippedInvalidCount = mapped.filter((item) => item === null).length;
    const data = mapped.filter((item): item is SvaMainserverProjectionListItem => item !== null);
    const pageData = definition.paginated ? data.slice(0, query.pageSize) : data;
    return {
      data: pageData,
      skippedInvalidCount,
      pagination: {
        page: query.page,
        pageSize: definition.paginated ? query.pageSize : Math.max(1, data.length),
        hasNextPage: definition.paginated && responseItems.length > query.pageSize,
        ...(!definition.paginated ? { total: data.length } : {}),
      },
    };
  },
});
