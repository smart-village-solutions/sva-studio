import { describe, expect, it } from 'vitest';

import {
  getSvaMainserverProjectionContentType,
  isSvaMainserverGenericItemProjectionContentType,
  isSvaMainserverOwnershipContentType,
  isSvaMainserverProjectionContentType,
  isSvaMainserverTransferableContentType,
  svaMainserverProjectionContentTypes,
} from './projection-content-types.js';

const contentTypesWhere = (predicate: (contentType: string) => boolean) =>
  Object.keys(svaMainserverProjectionContentTypes).filter(predicate).sort();

describe('Mainserver projection content types', () => {
  it('derives GenericItem, ownership and transfer support from one table', () => {
    expect(contentTypesWhere(isSvaMainserverGenericItemProjectionContentType)).toEqual([
      'cockpit-cards.cockpit-card',
      'construction-sites.construction-site',
      'faq.faq',
      'generic-items.generic-item',
      'jobs.job',
      'projects.project',
      'vouchers.voucher',
    ]);
    expect(contentTypesWhere(isSvaMainserverOwnershipContentType)).toEqual([
      'cockpit-cards.cockpit-card',
      'construction-sites.construction-site',
      'events.event-record',
      'faq.faq',
      'generic-items.generic-item',
      'jobs.job',
      'news.article',
      'poi.point-of-interest',
      'projects.project',
      'surveys.survey',
    ]);
    expect(contentTypesWhere(isSvaMainserverTransferableContentType)).toEqual(
      contentTypesWhere(isSvaMainserverOwnershipContentType).filter(
        (contentType) => contentType !== 'surveys.survey'
      )
    );
  });

  it('knows only its own content types, including inherited object keys', () => {
    expect(isSvaMainserverProjectionContentType('faq.faq')).toBe(true);
    expect(isSvaMainserverProjectionContentType('tours.tour')).toBe(false);
    expect(isSvaMainserverProjectionContentType('toString')).toBe(false);
    expect(getSvaMainserverProjectionContentType('vouchers.voucher')).toEqual({
      source: 'generic-items',
      payloadFields: ['pointOfInterestId'],
    });
  });
});
