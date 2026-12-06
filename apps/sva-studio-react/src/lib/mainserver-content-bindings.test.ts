import {
  getSvaMainserverProjectionContentType,
  isSvaMainserverGenericItemProjectionContentType,
  svaMainserverProjectionContentTypes,
} from '@sva/sva-mainserver';
import { describe, expect, it } from 'vitest';

import {
  getMainserverContentBinding,
  isMainserverContentType,
  mainserverContentBindings,
  mainserverContentTypes,
  readMainserverPayloadFilters,
  resolveContentReadAction,
  resolveMainserverContentTypeBySegment,
} from './mainserver-content-bindings';

describe('mainserver content bindings', () => {
  it('declares each content type, segment, read action and dedicated model exactly once', () => {
    const segments = mainserverContentBindings.flatMap((binding) =>
      'collectionSegment' in binding ? [binding.collectionSegment] : []
    );
    const readActions = mainserverContentBindings.map((binding) => binding.readAction);
    // Search maps a non-GenericItem upstream model straight back to its content type.
    const dedicatedModels = mainserverContentBindings.flatMap((binding) =>
      'upstreamModel' in binding && binding.upstreamModel !== 'GenericItem'
        ? [binding.upstreamModel]
        : []
    );

    expect(new Set(mainserverContentTypes).size).toBe(mainserverContentTypes.length);
    expect(new Set(segments).size).toBe(segments.length);
    expect(new Set(readActions).size).toBe(readActions.length);
    expect(new Set(dedicatedModels).size).toBe(dedicatedModels.length);
  });

  it('binds every Mainserver adapter content type, and only host-served types besides', () => {
    const adapterContentTypes = Object.keys(svaMainserverProjectionContentTypes);

    expect(
      adapterContentTypes.filter((contentType) => !isMainserverContentType(contentType))
    ).toEqual([]);
    // Tours and static pages have their own adapter routes outside the projection list.
    expect(
      mainserverContentTypes.filter((contentType) => !adapterContentTypes.includes(contentType))
    ).toEqual(['tours.tour', 'static-pages.page']);
  });

  it('agrees with the adapter on GenericItem types and projected payload fields', () => {
    for (const binding of mainserverContentBindings) {
      const adapterType = getSvaMainserverProjectionContentType(binding.contentType);
      if (!adapterType) continue;
      expect(binding.contentType).toSatisfy(
        (contentType: string) =>
          isSvaMainserverGenericItemProjectionContentType(contentType) ===
          ('upstreamModel' in binding && binding.upstreamModel === 'GenericItem')
      );
      for (const filter of 'payloadFilters' in binding ? binding.payloadFilters : []) {
        expect(adapterType.payloadFields).toContain(filter.payloadKey);
      }
    }
  });

  it('recognizes registered content types only', () => {
    expect(isMainserverContentType('jobs.job')).toBe(true);
    expect(isMainserverContentType('static-pages.page')).toBe(true);
    expect(isMainserverContentType('generic')).toBe(false);
    expect(getMainserverContentBinding('unknown.type')).toBeUndefined();
  });

  it('resolves content types from collection segments and read actions from content types', () => {
    expect(resolveMainserverContentTypeBySegment('faqs')).toBe('faq.faq');
    expect(resolveMainserverContentTypeBySegment('construction-sites')).toBe(
      'construction-sites.construction-site'
    );
    expect(resolveMainserverContentTypeBySegment('content-ownership')).toBeUndefined();
    expect(resolveContentReadAction('construction-sites.construction-site')).toBe(
      'construction-sites.read'
    );
    expect(resolveContentReadAction('generic')).toBe('content.read');
  });

  it('reads only the payload filters the selected type declares', () => {
    const search = { languageCode: ' DE ', poiId: ' 42 ' };
    const read = (param: string) => search[param as keyof typeof search];

    expect(readMainserverPayloadFilters('faq.faq', read)).toEqual({ languageCode: 'de' });
    expect(readMainserverPayloadFilters('vouchers.voucher', read)).toEqual({ poiId: '42' });
    expect(readMainserverPayloadFilters('news.article', read)).toEqual({});
    expect(readMainserverPayloadFilters(undefined, read)).toEqual({});
  });

  it('drops payload filter values that do not match the declared format', () => {
    expect(readMainserverPayloadFilters('vouchers.voucher', () => 'poi-42')).toEqual({});
    expect(readMainserverPayloadFilters('faq.faq', () => '   ')).toEqual({});
    expect(readMainserverPayloadFilters('faq.faq', () => 7)).toEqual({});
  });
});
