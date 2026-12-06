import { describe, expect, it } from 'vitest';

import {
  resolveContentOwnershipSupport,
  resolveMainserverDetailUrl,
} from './mainserver-resource-principal';

describe('resolveMainserverDetailUrl', () => {
  it.each([
    ['news.article', '/api/v1/mainserver/news/item%2F1'],
    ['faq.faq', '/api/v1/mainserver/faqs/item%2F1'],
    ['tours.tour', '/api/v1/mainserver/tours/item%2F1'],
    ['construction-sites.construction-site', '/api/v1/mainserver/construction-sites/item%2F1'],
  ])('reads %s from its own collection', (contentType, url) => {
    expect(resolveMainserverDetailUrl(contentType, 'item/1')).toBe(url);
  });

  it('falls back to generic items for types without a collection segment', () => {
    expect(resolveMainserverDetailUrl('static-pages.page', '7')).toBe(
      '/api/v1/mainserver/generic-items/7'
    );
    expect(resolveMainserverDetailUrl('unknown.type', '7')).toBe(
      '/api/v1/mainserver/generic-items/7'
    );
  });
});

describe('resolveContentOwnershipSupport', () => {
  it.each([
    ['faq.faq', { owner: true, transfer: true }],
    ['news.article', { owner: true, transfer: true }],
    ['surveys.survey', { owner: true, transfer: false }],
    ['jobs.job', { owner: false, transfer: false }],
    ['vouchers.voucher', { owner: false, transfer: false }],
    ['construction-sites.construction-site', { owner: false, transfer: false }],
    ['tours.tour', { owner: false, transfer: false }],
  ])('follows the adapter for %s', (contentType, support) => {
    expect(resolveContentOwnershipSupport(contentType, '7')).toEqual(support);
  });

  it('supports nothing without a content id', () => {
    expect(resolveContentOwnershipSupport('faq.faq', '')).toEqual({
      owner: false,
      transfer: false,
    });
    expect(resolveContentOwnershipSupport('faq.faq', undefined)).toEqual({
      owner: false,
      transfer: false,
    });
  });
});
