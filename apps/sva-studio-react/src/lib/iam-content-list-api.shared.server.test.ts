import { describe, expect, it } from 'vitest';

import {
  EMPTY_VISIBLE_TYPE_SENTINEL,
  createListErrorResponse,
  isMainserverContentType,
  normalizeApiErrorCode,
  readContentListQuery,
} from './iam-content-list-api.shared.js';

describe('iam content list api shared helpers', () => {
  it('normalizes list query search params and drops empty sentinels', () => {
    expect(
      readContentListQuery(
        new Request(
          `https://studio.test/api/content?page=0&pageSize=999&q=%20Suche%20&type=all&status=published&sortBy=title&sortDirection=asc&visibleType=news.article&visibleType=${EMPTY_VISIBLE_TYPE_SENTINEL}&visibleType=%20`
        )
      )
    ).toEqual({
      page: 1,
      pageSize: 100,
      q: 'Suche',
      status: 'published',
      visibleTypes: ['news.article'],
      sortBy: 'title',
      sortDirection: 'asc',
    });
  });

  it('preserves the empty visible-type sentinel when it is the only requested type', () => {
    expect(
      readContentListQuery(
        new Request(`https://studio.test/api/content?visibleType=${EMPTY_VISIBLE_TYPE_SENTINEL}`)
      )
    ).toEqual({
      page: 1,
      pageSize: 25,
      visibleTypes: [EMPTY_VISIBLE_TYPE_SENTINEL],
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });
  });

  it('accepts category IDs and rejects malformed filter parameters', () => {
    expect(readContentListQuery(new Request('https://studio.test/api/content?categoryId=category%2F1')))
      .toMatchObject({ categoryId: 'category/1' });
    expect(() => readContentListQuery(new Request('https://studio.test/api/content?categoryId=bad%0Avalue')))
      .toThrow();
  });

  it('accepts a numeric POI filter only for vouchers', () => {
    expect(readContentListQuery(new Request('https://studio.test/api/content?type=vouchers.voucher&poiId=%2033394%20')))
      .toMatchObject({ type: 'vouchers.voucher', poiId: '33394' });
    for (const suffix of ['type=news.article&poiId=33394', 'type=vouchers.voucher&poiId=invalid'])
      expect(readContentListQuery(new Request(`https://studio.test/api/content?${suffix}`)))
        .not.toHaveProperty('poiId');
  });

  it('accepts Jobs filters and rejects malformed Jobs queries', () => {
    const url = 'https://studio.test/api/content?type=jobs.job';
    const suffix = '&employmentType=%20Vollzeit%20&visible=false&temporal=planned';
    expect(readContentListQuery(new Request(url + suffix))).toMatchObject({
      jobFilters: { employmentType: 'Vollzeit', visible: 'false', temporal: 'planned' },
    });
    expect(readContentListQuery(new Request(url.replace('jobs.job', 'news.article') + suffix)))
      .not.toHaveProperty('jobFilters');
    for (const invalid of ['visible=yes', 'temporal=later', `q=${'x'.repeat(501)}`]) {
      expect(() => readContentListQuery(new Request(`${url}&${invalid}`)))
        .toThrow('invalid_content_list_query');
    }
  });

  it('reads construction site filters and rejects invalid or inverted dates', () => {
    const url = 'https://studio.test/api/content?type=construction-sites.construction-site';
    const filters = '&category=Stra%C3%9Fe%20%26%20Br%C3%BCcke&dateStart=2026-03-03&dateEnd=2026-03-10';
    expect(readContentListQuery(new Request(url + filters))).toMatchObject({
      constructionSiteFilters: {
        category: 'Straße & Brücke', dateStart: '2026-03-03', dateEnd: '2026-03-10',
      },
    });
    for (const invalid of ['dateStart=2026-02-29', 'dateStart=2026-03-10&dateEnd=2026-03-03']) {
      expect(() => readContentListQuery(new Request(`${url}&${invalid}`)))
        .toThrow('invalid_content_list_query');
    }
  });

  it('normalizes the FAQ language filter and ignores it for other content types', () => {
    expect(
      readContentListQuery(
        new Request('https://studio.test/api/content?type=faq.faq&languageCode=%20DE-de%20')
      )
    ).toMatchObject({ type: 'faq.faq', languageCode: 'de-de' });

    expect(
      readContentListQuery(
        new Request('https://studio.test/api/content?type=news.article&languageCode=de')
      )
    ).not.toHaveProperty('languageCode');
  });

  it.each(['faq.faq', 'cockpit-cards.cockpit-card'])(
    'leaves the editorial ordering of %s in place unless a sort is requested',
    (type) => {
      const url = `https://studio.test/api/v1/iam/contents?type=${type}`;
      expect(readContentListQuery(new Request(url)).sortBy).toBeUndefined();
      expect(
        readContentListQuery(new Request(`${url}&sortBy=title&sortDirection=asc`))
      ).toMatchObject({ sortBy: 'title', sortDirection: 'asc' });
    }
  );

  it('accepts every supported sort field and handles error and content type values', async () => {
    expect(
      readContentListQuery(
        new Request(
          'https://studio.test/api/content?page=abc&pageSize=-5&type=plugin.custom&status=deleted&sortBy=createdAt'
        )
      )
    ).toEqual({
      page: 1,
      pageSize: 1,
      type: 'plugin.custom',
      sortBy: 'createdAt',
      sortDirection: 'desc',
    });
    expect(normalizeApiErrorCode('forbidden')).toBe('forbidden');
    expect(normalizeApiErrorCode('unknown')).toBe('internal_error');
    expect(isMainserverContentType('events.event-record')).toBe(true);
    expect(isMainserverContentType('plugin.custom')).toBe(false);
    expect(() =>
      readContentListQuery(new Request('https://studio.test/api/content?sortBy=status'))
    ).toThrow('invalid_content_list_query');
    expect(() =>
      readContentListQuery(new Request('https://studio.test/api/content?sortDirection=sideways'))
    ).toThrow('invalid_content_list_query');

    const response = createListErrorResponse(429, 'rate_limited', 'Zu viele Anfragen', 'req-1');
    await expect(response.json()).resolves.toEqual({
      error: { code: 'rate_limited', message: 'Zu viele Anfragen' },
      requestId: 'req-1',
    });
  });
});

describe('persisted credential recovery diagnostics', () => {
  it('projects only allowlisted fields and drops invalid request IDs', async () => {
    const { readCredentialRecoveryMessage } = await import('./iam-content-list-api.shared');
    expect(
      readCredentialRecoveryMessage(
        JSON.stringify({
          credentialRecovery: {
            instanceId: 'tenant',
            contentType: 'news.article',
            source: 'organization',
            outcome: 'not_possible',
            reasonCode: 'binding_not_verified',
            occurredAt: '2026-10-20T10:00:00Z',
            requestId: 'request-1',
            originalRequestId: 'invalid@example.org',
            apiSecret: 'never expose',
            keycloakSubject: 'private',
          },
        })
      )
    ).toEqual({
      instanceId: 'tenant',
      contentType: 'news.article',
      source: 'organization',
      outcome: 'not_possible',
      reasonCode: 'binding_not_verified',
      occurredAt: '2026-10-20T10:00:00Z',
      requestId: 'request-1',
    });
  });

  it('ignores ordinary errors and malformed persisted data', async () => {
    const { readCredentialRecoveryMessage } = await import('./iam-content-list-api.shared');
    for (const value of [
      'provider raw message',
      '{"credentialRecovery":',
      '{"credentialRecovery":{"source":"root"}}',
    ]) {
      expect(readCredentialRecoveryMessage(value)).toBeUndefined();
    }
  });
});
