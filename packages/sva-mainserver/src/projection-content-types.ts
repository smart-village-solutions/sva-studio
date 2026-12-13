/**
 * Content types the Mainserver adapter projects into the Studio content list. This is the
 * adapter's only list of them: the projection unions, the GraphQL list definitions and the
 * ownership support all derive from it. The host's binding table is tested against it.
 *
 * This module is client-safe.
 */

/** Upstream collection a content type is listed from. */
export type SvaMainserverProjectionSource = 'news' | 'events' | 'poi' | 'generic-items' | 'surveys';

/** Type-specific fields copied into the projected list item, in addition to the common ones. */
export type SvaMainserverProjectedPayloadField = 'languageCode' | 'pointOfInterestId';

type SvaMainserverProjectionContentTypeDefinition = Readonly<{
  source: SvaMainserverProjectionSource;
  /** `transfer`: the owner can be shown and transferred. `display`: it can only be shown. */
  ownership?: 'transfer' | 'display';
  payloadFields?: readonly SvaMainserverProjectedPayloadField[];
}>;

export const svaMainserverProjectionContentTypes = {
  'news.article': { source: 'news', ownership: 'transfer' },
  'events.event-record': { source: 'events', ownership: 'transfer' },
  'poi.point-of-interest': { source: 'poi', ownership: 'transfer' },
  'surveys.survey': { source: 'surveys', ownership: 'display' },
  'generic-items.generic-item': { source: 'generic-items', ownership: 'transfer' },
  'faq.faq': { source: 'generic-items', ownership: 'transfer', payloadFields: ['languageCode'] },
  'cockpit-cards.cockpit-card': { source: 'generic-items', ownership: 'transfer' },
  'projects.project': { source: 'generic-items', ownership: 'transfer' },
  'vouchers.voucher': { source: 'generic-items', payloadFields: ['pointOfInterestId'] },
  'construction-sites.construction-site': { source: 'generic-items', ownership: 'transfer' },
  'jobs.job': { source: 'generic-items', ownership: 'transfer' },
} as const satisfies Readonly<Record<string, SvaMainserverProjectionContentTypeDefinition>>;

type ProjectionTable = typeof svaMainserverProjectionContentTypes;
type KeysWhere<TCondition> = {
  [K in keyof ProjectionTable]: ProjectionTable[K] extends TCondition ? K : never;
}[keyof ProjectionTable];

export type SvaMainserverProjectionContentType = keyof ProjectionTable;
export type SvaMainserverGenericItemProjectionContentType = KeysWhere<{ source: 'generic-items' }>;
/** Content types whose owner the ownership routes can show. */
export type SvaMainserverOwnershipContentType = KeysWhere<{ ownership: string }>;
/** Content types whose owner can also be transferred. */
export type SvaMainserverTransferableContentType = KeysWhere<{ ownership: 'transfer' }>;

export const getSvaMainserverProjectionContentType = (
  contentType: string
): SvaMainserverProjectionContentTypeDefinition | undefined =>
  Object.prototype.hasOwnProperty.call(svaMainserverProjectionContentTypes, contentType)
    ? svaMainserverProjectionContentTypes[contentType as SvaMainserverProjectionContentType]
    : undefined;

export const isSvaMainserverProjectionContentType = (
  value: string
): value is SvaMainserverProjectionContentType =>
  getSvaMainserverProjectionContentType(value) !== undefined;

export const isSvaMainserverGenericItemProjectionContentType = (
  value: string
): value is SvaMainserverGenericItemProjectionContentType =>
  getSvaMainserverProjectionContentType(value)?.source === 'generic-items';

export const isSvaMainserverOwnershipContentType = (
  value: string
): value is SvaMainserverOwnershipContentType =>
  getSvaMainserverProjectionContentType(value)?.ownership !== undefined;

export const isSvaMainserverTransferableContentType = (
  value: string
): value is SvaMainserverTransferableContentType =>
  getSvaMainserverProjectionContentType(value)?.ownership === 'transfer';
