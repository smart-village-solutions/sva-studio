import type {
  SvaMainserverEventInput,
  SvaMainserverEventItem,
  SvaMainserverPoiInput,
  SvaMainserverPoiItem,
  MainserverDataDeviation,
} from '../../types.js';
import {
  assertDegradedRelationsSubmitted,
  preserveEventSourceData,
} from './event-source-preservation.js';
import { toSvaMainserverError } from './shared.js';

export type MainserverEditorFieldClassification =
  'hard' | 'controlled' | 'passthrough' | 'readonly' | 'not_preservable';

export type MainserverEditorFieldMatrix = Readonly<
  Record<string, MainserverEditorFieldClassification>
>;

export const eventEditorFieldMatrix = {
  payload: 'passthrough',
  id: 'hard',
  title: 'controlled',
  description: 'controlled',
  externalId: 'passthrough',
  keywords: 'passthrough',
  parentId: 'passthrough',
  registrationRequired: 'controlled',
  maximumAttendees: 'controlled',
  dates: 'controlled',
  listDate: 'readonly',
  sortDate: 'readonly',
  repeat: 'controlled',
  repeatDuration: 'passthrough',
  recurringSource: 'readonly',
  recurringExceptions: 'controlled',
  pointOfInterestId: 'controlled',
  recurring: 'controlled',
  recurringType: 'controlled',
  recurringInterval: 'controlled',
  recurringWeekdays: 'controlled',
  categories: 'controlled',
  addresses: 'controlled',
  location: 'passthrough',
  contacts: 'controlled',
  urls: 'controlled',
  mediaContents: 'controlled',
  organizer: 'controlled',
  priceInformations: 'controlled',
  accessibilityInformation: 'passthrough',
  tags: 'passthrough',
  category: 'controlled',
  visible: 'controlled',
  dataProvider: 'readonly',
  createdAt: 'readonly',
  updatedAt: 'readonly',
} as const satisfies MainserverEditorFieldMatrix;

/**
 * Mainserver `EventRecord` fields that are not part of the editor contract. Every other field
 * of the checked-in schema snapshot must be classified in `eventEditorFieldMatrix`.
 */
export const eventFieldsOutsideEditorContract = {
  announcements: 'Separate Shout relation; not created by the event mutation.',
  date: 'Derived per request from a date-range query.',
  likeCount: 'App interaction counter.',
  likedByMe: 'App interaction state of the requesting user.',
  region: 'belongs_to relation; the Mainserver keeps it when the update omits it.',
  regionId: 'Foreign key of region; kept by the Mainserver when omitted.',
  settings: 'Import settings of the data provider, not of the event.',
} as const satisfies Readonly<Record<string, string>>;

export const poiEditorFieldMatrix = {
  id: 'hard',
  name: 'controlled',
  description: 'controlled',
  mobileDescription: 'passthrough',
  externalId: 'passthrough',
  keywords: 'passthrough',
  payload: 'passthrough',
  categories: 'controlled',
  addresses: 'controlled',
  contact: 'controlled',
  priceInformations: 'controlled',
  openingHours: 'controlled',
  lunches: 'passthrough',
  operatingCompany: 'controlled',
  webUrls: 'controlled',
  mediaContents: 'controlled',
  location: 'controlled',
  certificates: 'controlled',
  accessibilityInformation: 'passthrough',
  tags: 'passthrough',
  createdAt: 'readonly',
  updatedAt: 'readonly',
} as const satisfies MainserverEditorFieldMatrix;

export const newsEditorFieldMatrix = {
  id: 'hard',
  title: 'controlled',
  publishedAt: 'controlled',
  publicationDate: 'controlled',
  contentBlocks: 'controlled',
  categories: 'controlled',
  sourceUrl: 'controlled',
  address: 'controlled',
  payload: 'readonly',
  dataProvider: 'readonly',
  settings: 'readonly',
  announcements: 'readonly',
  createdAt: 'readonly',
  updatedAt: 'readonly',
} as const satisfies MainserverEditorFieldMatrix;

export const genericItemEditorFieldMatrix = {
  id: 'hard',
  genericType: 'hard',
  title: 'controlled',
  description: 'controlled',
  payload: 'passthrough',
  categories: 'controlled',
  contacts: 'controlled',
  webUrls: 'controlled',
  addresses: 'controlled',
  contentBlocks: 'controlled',
  openingHours: 'controlled',
  mediaContents: 'controlled',
  locations: 'controlled',
  dates: 'controlled',
  accessibilityInformations: 'controlled',
  priceInformations: 'controlled',
  createdAt: 'readonly',
  updatedAt: 'readonly',
} as const satisfies MainserverEditorFieldMatrix;

const preserveDefined = <T>(current: T | undefined, submitted: T | undefined): T | undefined =>
  submitted === undefined ? current : submitted;

const preserveDefinedUnlessDegraded = <T>(
  fieldGroup: string,
  current: T | undefined,
  submitted: T | undefined,
  degradedFields: ReadonlySet<string>
): T | undefined =>
  submitted === undefined && degradedFields.has(fieldGroup)
    ? undefined
    : preserveDefined(current, submitted);

export const mergeEventUpdateWithCurrent = (
  current: SvaMainserverEventItem,
  submitted: SvaMainserverEventInput,
  deviations: readonly Pick<MainserverDataDeviation, 'fieldGroup'>[] = []
): SvaMainserverEventInput => {
  const degradedFields = new Set(deviations.map(({ fieldGroup }) => fieldGroup));
  assertDegradedRelationsSubmitted(submitted, degradedFields);
  return {
    ...submitted,
    registrationRequired: preserveDefinedUnlessDegraded(
      'registrationRequired',
      current.registrationRequired,
      submitted.registrationRequired,
      degradedFields
    ),
    maximumAttendees: preserveDefinedUnlessDegraded(
      'maximumAttendees',
      current.maximumAttendees,
      submitted.maximumAttendees,
      degradedFields
    ),
    ...preserveEventSourceData(current, submitted),
    payload: preserveDefinedUnlessDegraded(
      'payload',
      current.payload,
      submitted.payload,
      degradedFields
    ),
    externalId: preserveDefinedUnlessDegraded(
      'externalId',
      current.externalId,
      submitted.externalId,
      degradedFields
    ),
    keywords: preserveDefinedUnlessDegraded(
      'keywords',
      current.keywords,
      submitted.keywords,
      degradedFields
    ),
    parentId: preserveDefinedUnlessDegraded(
      'parentId',
      current.parentId,
      submitted.parentId,
      degradedFields
    ),
    accessibilityInformation: preserveDefinedUnlessDegraded(
      'accessibilityInformation',
      current.accessibilityInformation,
      submitted.accessibilityInformation,
      degradedFields
    ),
    tags: preserveDefinedUnlessDegraded('tags', current.tags, submitted.tags, degradedFields),
  };
};

export const mergePoiUpdateWithCurrent = (
  current: SvaMainserverPoiItem,
  submitted: SvaMainserverPoiInput,
  deviations: readonly Pick<MainserverDataDeviation, 'fieldGroup'>[] = []
): SvaMainserverPoiInput => {
  const degradedFields = new Set(deviations.map(({ fieldGroup }) => fieldGroup));
  // Mainserver replaces lunches even when omitted; use only the immediate server read.
  if (!current.lunches || degradedFields.has('lunches')) {
    throw toSvaMainserverError({
      code: 'invalid_response',
      message: 'poi_lunch_snapshot_incomplete',
      statusCode: 502,
    });
  }
  return {
    ...submitted,
    lunches: current.lunches,
    active: preserveDefinedUnlessDegraded(
      'active',
      current.active,
      submitted.active,
      degradedFields
    ),
    mobileDescription: preserveDefinedUnlessDegraded(
      'mobileDescription',
      current.mobileDescription,
      submitted.mobileDescription,
      degradedFields
    ),
    externalId: preserveDefinedUnlessDegraded(
      'externalId',
      current.externalId,
      submitted.externalId,
      degradedFields
    ),
    keywords: preserveDefinedUnlessDegraded(
      'keywords',
      current.keywords,
      submitted.keywords,
      degradedFields
    ),
    payload: preserveDefinedUnlessDegraded(
      'payload',
      current.payload,
      submitted.payload,
      degradedFields
    ),
    accessibilityInformation: preserveDefinedUnlessDegraded(
      'accessibilityInformation',
      current.accessibilityInformation,
      submitted.accessibilityInformation,
      degradedFields
    ),
    tags: preserveDefinedUnlessDegraded('tags', current.tags, submitted.tags, degradedFields),
  };
};
