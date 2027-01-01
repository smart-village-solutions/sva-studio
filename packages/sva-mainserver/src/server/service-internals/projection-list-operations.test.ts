import { describe, expect, it, vi } from 'vitest';

import { createProjectionListOperations } from './projection-list-operations.js';
import { mapGenericItem } from './generic-item-mappers.js';

const config = {
  instanceId: 'de-musterhausen',
  providerKey: 'sva_mainserver' as const,
  graphqlBaseUrl: 'https://mainserver.example.invalid/graphql',
  oauthTokenUrl: 'https://mainserver.example.invalid/oauth/token',
  enabled: true,
};

const input = {
  instanceId: 'de-musterhausen',
  keycloakSubject: 'subject-1',
  page: 1,
  pageSize: 100,
};

const genericTypeOwnership = {
  FAQ: 'faq.faq',
  COCKPIT_CARD: 'cockpit-cards.cockpit-card',
  FeaturedProject: 'projects.project',
} as const;

describe('projection list operations', () => {
  it.each([
    ['news.article', 'newsItems', 'address'],
    ['events.event-record', 'eventRecords', 'location'],
    ['poi.point-of-interest', 'pointsOfInterest', 'addresses'],
    ['generic-items.generic-item', 'genericItems', 'locations'],
  ] as const)('projects only valid coordinates from %s', async (type, field, place) => {
    const point = { geoLocation: { latitude: '0', longitude: '-13.25' }, street: 'private' };
    const raw = {
      id: '1',
      genericType: 'ARTICLE',
      [place]:
        place === 'addresses' || place === 'locations'
          ? [{ geoLocation: { latitude: '52x', longitude: 13 } }, point]
          : point,
    };
    const execute = vi.fn().mockResolvedValue({ [field]: [raw] });
    const result = await createProjectionListOperations(execute).listProjectionWithConfig(
      type,
      input,
      config,
      genericTypeOwnership
    );
    expect(execute.mock.calls[0][0].document).toContain('geoLocation { latitude longitude }');
    expect(result.data[0]?.mapPosition).toEqual({ latitude: 0, longitude: -13.25 });
    expect(JSON.stringify(result.data)).not.toContain('private');
  });

  it('rejects repeated raw pages even if no item matches', async () => {
    const execute = vi
      .fn()
      .mockResolvedValue({
        genericItems: Array.from({ length: 101 }, (_, i) => ({
          id: String(i),
          genericType: 'FAQ',
        })),
      });
    await expect(
      createProjectionListOperations(execute).listProjectionWithConfig(
        'generic-items.generic-item',
        input,
        config,
        genericTypeOwnership
      )
    ).rejects.toThrow('Repeated upstream');
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('continues past 10000 upstream rows even across empty filtered sections', async () => {
    const execute = vi
      .fn()
      .mockImplementation(({ variables: { skip, limit } }) => ({
        newsItems: [],
        genericItems:
          skip < 10000
            ? Array.from({ length: limit }, (_, i) => ({
                id: String(skip + i),
                genericType: 'FAQ',
              }))
            : [{ id: 'next', genericType: 'ARTICLE' }],
      }));
    const ops = createProjectionListOperations(execute);
    const first = await ops.listProjectionWithConfig(
      'generic-items.generic-item',
      input,
      config,
      genericTypeOwnership
    );
    expect(first.pagination.hasNextPage).toBe(true);
    expect(first.data).toHaveLength(0);
    const next = await ops.listProjectionWithConfig(
      'generic-items.generic-item',
      { ...input, page: 2, genericItemScanOffset: first.pagination.nextGenericItemScanOffset },
      config,
      genericTypeOwnership
    );
    expect(next.data[0].id).toBe('next');
    await ops.listProjectionWithConfig(
      'news.article',
      { ...input, page: 101 },
      config,
      genericTypeOwnership
    );
    expect(execute.mock.lastCall?.[0].variables.skip).toBe(10000);
  });

  it('projects the Jobs columns using the same normalized fields as a single-item read', async () => {
    const item = {
      id: 'job-1',
      title: 'Ausbildung',
      genericType: 'Job',
      visible: false,
      publicationDate: '2026-02-01T00:00:00Z',
      payload: { employmentType: 'Vollzeit' },
      dates: [{ dateEnd: '2026-04-30T00:00:00Z' }],
      companies: [
        { name: 'Stadt', address: { geoLocation: { latitude: '52', longitude: 13 } } },
        { name: 'Zweitstelle' },
      ],
    };
    const execute = vi.fn().mockResolvedValue({ genericItems: [item] });
    const result = await createProjectionListOperations(execute).listProjectionWithConfig(
      'jobs.job', input, config, { ...genericTypeOwnership, Job: 'jobs.job' }
    );
    const fields = {
      employer: 'Stadt',
      employmentType: 'Vollzeit',
      publicationDate: '2026-02-01',
      dateEnd: '2026-04-30',
      visible: false,
    };
    expect(result.data[0]?.mapPosition).toEqual({ latitude: 52, longitude: 13 });
    expect(mapGenericItem(item).mapPosition).toEqual({ latitude: 52, longitude: 13 });
    expect(result.data[0]?.jobList).toEqual(fields);
    expect(mapGenericItem(item).jobList).toEqual(fields);
    expect(execute.mock.calls[0]?.[0].variables).toMatchObject({ includeJobFields: true });
  });

  it('projects the same construction site fields in list and single-item reads', async () => {
    const item = {
      id: 'site-1',
      title: 'Brückenbau',
      genericType: 'ConstructionSite',
      categories: [{ id: '1', name: 'Verkehr' }],
      dates: [{ dateStart: '2026-03-01', dateEnd: '2026-03-15' }],
      locations: [{ name: 'Brücke' }, { name: 'Nebenstraße' }],
    };
    const execute = vi.fn().mockResolvedValue({ genericItems: [item] });
    const result = await createProjectionListOperations(execute).listProjectionWithConfig(
      'construction-sites.construction-site', input, config,
      { ...genericTypeOwnership, ConstructionSite: 'construction-sites.construction-site' }
    );
    const fields = {
      location: 'Brücke', categoryNames: ['Verkehr'],
      dateStart: '2026-03-01', dateEnd: '2026-03-15',
    };
    expect(result.data[0]?.constructionSiteList).toEqual(fields);
    expect(mapGenericItem(item).constructionSiteList).toEqual(fields);
    expect(execute.mock.calls[0]?.[0].variables).toMatchObject({
      includeConstructionSiteFields: true, includeDates: true,
    });
  });

  it('loads only allowlisted compact fields and skips invalid rows', async () => {
    const execute = vi.fn().mockResolvedValue({
      newsItems: [
        {
          id: 'news-1',
          title: '',
          categories: [{ id: '10', children: [{ id: '11' }] }, { id: '10' }, { name: 'Ohne ID' }],
          contentBlocks: [{ title: 'Headline aus dem ersten Inhaltsblock' }],
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-02T00:00:00Z',
        },
        { id: 'news-2', title: null, contentBlocks: [{ title: null }] },
        { title: 'Ohne ID' },
      ],
    });
    const operations = createProjectionListOperations(execute);

    const result = await operations.listProjectionWithConfig(
      'news.article',
      input,
      config,
      genericTypeOwnership
    );

    expect(result.data).toEqual([
      expect.objectContaining({
        id: 'news-1',
        title: 'Headline aus dem ersten Inhaltsblock',
        categoryIds: ['10'],
      }),
      expect.objectContaining({ id: 'news-2', title: 'news-2' }),
    ]);
    expect(result.skippedInvalidCount).toBe(1);
    const request = execute.mock.calls[0]?.[0] as { document: string; variables: unknown };
    expect(request.variables).toEqual({ limit: 101, skip: 0, order: 'updatedAt_DESC' });
    expect(request.document).toMatch(/contentBlocks\s*\{\s*title\s*\}/);
    expect(request.document).toMatch(/categories\s*\{\s*id\s*\}/);
    expect(request.document).not.toMatch(/\b(payload|media|addresses)\b/);
  });

  it('prefers the news title over the first content-block headline', async () => {
    const execute = vi.fn().mockResolvedValue({
      newsItems: [
        {
          id: 'news-1',
          title: 'News-Titel',
          contentBlocks: [{ title: 'Headline aus dem ersten Inhaltsblock' }],
        },
      ],
    });
    const operations = createProjectionListOperations(execute);

    const result = await operations.listProjectionWithConfig(
      'news.article',
      input,
      config,
      genericTypeOwnership
    );

    expect(result.data[0]?.title).toBe('News-Titel');
  });

  it('loads surveys in one complete request without pagination variables', async () => {
    const execute = vi.fn().mockResolvedValue({ surveys: [{ id: 'survey-1', title: 'Umfrage' }] });
    const operations = createProjectionListOperations(execute);

    const result = await operations.listProjectionWithConfig(
      'surveys.survey',
      input,
      config,
      genericTypeOwnership
    );

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        document: expect.not.stringMatching(/\barchived\s*:/),
        variables: { order: 'updatedAt_DESC' },
      })
    );
    expect(result.pagination).toEqual({ page: 1, pageSize: 1, hasNextPage: false, total: 1 });
  });

  it('keeps claimed FAQ items out of the complementary generic projection', async () => {
    const faqItems = Array.from({ length: 99 }, (_, index) => ({
      id: `faq-${index + 1}`,
      title: `Frage ${index + 1}`,
      genericType: 'FAQ',
    }));
    const execute = vi.fn().mockImplementation(({ variables }) =>
      variables.skip === 0
        ? {
            genericItems: [
              { id: 'generic-1', title: 'Allgemein', genericType: 'ARTICLE' },
              ...faqItems,
              { id: 'faq-sentinel', title: 'Nächste Frage', genericType: 'FAQ' },
            ],
          }
        : { genericItems: [] }
    );
    const operations = createProjectionListOperations(execute);

    const faqResult = await operations.listProjectionWithConfig(
      'faq.faq',
      input,
      config,
      genericTypeOwnership
    );
    const genericResult = await operations.listProjectionWithConfig(
      'generic-items.generic-item',
      input,
      config,
      genericTypeOwnership
    );

    expect(faqResult.data).toHaveLength(100);
    expect(faqResult.data.map((item) => item.id)).toContain('faq-sentinel');
    expect(genericResult.data.map((item) => item.id)).toEqual(['generic-1']);
    expect(faqResult.pagination.hasNextPage).toBe(false);
    expect(genericResult.pagination.hasNextPage).toBe(false);
  });

  it('carries the FAQ language code through the slim projection contract', async () => {
    const execute = vi.fn().mockResolvedValue({
      genericItems: [
        {
          id: 'faq-1',
          title: 'Frage',
          genericType: 'FAQ',
          payload: { languageCode: ' DE ', sortWeight: 2 },
        },
      ],
    });
    const operations = createProjectionListOperations(execute);

    const result = await operations.listProjectionWithConfig(
      'faq.faq',
      input,
      config,
      genericTypeOwnership
    );

    expect(result.data).toEqual([
      expect.objectContaining({ id: 'faq-1', languageCode: 'DE' }),
    ]);
  });

  it('carries the voucher POI ID through the slim projection contract', async () => {
    const execute = vi.fn().mockResolvedValue({
      genericItems: [
        {
          id: 'faq-1',
          title: 'Frage',
          genericType: 'Voucher',
          pointOfInterest: { id: '33394' },
        },
      ],
    });
    const operations = createProjectionListOperations(execute);

    const result = await operations.listProjectionWithConfig(
      'vouchers.voucher',
      input,
      config,
      { ...genericTypeOwnership, Voucher: 'vouchers.voucher' }
    );

    expect(result.data).toEqual([
      expect.objectContaining({ id: 'faq-1', pointOfInterestId: '33394' }),
    ]);
  });

  it('continues scanning when an upstream page contains only claimed GenericItems', async () => {
    const execute = vi.fn().mockImplementation(({ variables }) =>
      variables.skip === 0
        ? {
            genericItems: Array.from({ length: 26 }, (_, index) => ({
              id: `faq-${index + 1}`,
              title: `FAQ ${index + 1}`,
              genericType: 'FAQ',
            })),
          }
        : {
            genericItems: [{ id: 'generic-1', title: 'Allgemein', genericType: 'ARTICLE' }],
          }
    );
    const operations = createProjectionListOperations(execute);

    const result = await operations.listProjectionWithConfig(
      'generic-items.generic-item',
      { ...input, pageSize: 25 },
      config,
      genericTypeOwnership
    );

    expect(execute.mock.calls.map((call) => call[0].variables)).toEqual([
      { limit: 26, skip: 0, order: 'updatedAt_DESC' },
      { limit: 26, skip: 26, order: 'updatedAt_DESC' },
    ]);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(result.data.map((item) => item.id)).toEqual(['generic-1']);
    expect(result.pagination.hasNextPage).toBe(false);
  });

  it('continues filtered pagination from the prior upstream scan offset', async () => {
    const upstreamItems = [
      ...Array.from({ length: 26 }, (_, index) => ({
        id: `faq-${index + 1}`,
        title: `FAQ ${index + 1}`,
        genericType: 'FAQ',
      })),
      ...Array.from({ length: 30 }, (_, index) => ({
        id: `generic-${index + 1}`,
        title: `Allgemein ${index + 1}`,
        genericType: 'ARTICLE',
      })),
    ];
    const execute = vi.fn().mockImplementation(({ variables }) => ({
      genericItems: upstreamItems.slice(variables.skip, variables.skip + variables.limit),
    }));
    const operations = createProjectionListOperations(execute);

    const firstPage = await operations.listProjectionWithConfig(
      'generic-items.generic-item',
      { ...input, pageSize: 25 },
      config,
      genericTypeOwnership
    );
    const secondPage = await operations.listProjectionWithConfig(
      'generic-items.generic-item',
      {
        ...input,
        page: 2,
        pageSize: 25,
        genericItemScanOffset: firstPage.pagination.nextGenericItemScanOffset,
      },
      config,
      genericTypeOwnership
    );

    expect(firstPage.data).toHaveLength(25);
    expect(firstPage.pagination).toEqual({
      page: 1,
      pageSize: 25,
      hasNextPage: true,
      nextGenericItemScanOffset: 51,
    });
    expect(secondPage.data.map((item) => item.id)).toEqual([
      'generic-26',
      'generic-27',
      'generic-28',
      'generic-29',
      'generic-30',
    ]);
    expect(execute.mock.calls.map((call) => call[0].variables.skip)).toEqual([0, 26, 51]);
  });

  it('keeps only unclaimed discriminators in generic projections', async () => {
    const execute = vi.fn().mockResolvedValue({
      genericItems: [
        { id: 'project-1', title: 'Projekt', genericType: 'FeaturedProject' },
        { id: 'faq-1', title: 'FAQ', genericType: 'FAQ' },
        { id: 'card-1', title: 'Kachel', genericType: 'COCKPIT_CARD' },
        { id: 'future-1', title: 'Zukünftiger Typ', genericType: 'FUTURE_TYPE' },
        { id: 'prototype-1', title: 'Prototyp', genericType: 'toString' },
        { id: 'prototype-2', title: 'Prototyp 2', genericType: '__proto__' },
      ],
    });
    const operations = createProjectionListOperations(execute);

    const result = await operations.listProjectionWithConfig(
      'generic-items.generic-item',
      input,
      config,
      genericTypeOwnership
    );

    expect(result.data.map((item) => item.id)).toEqual(['future-1', 'prototype-1', 'prototype-2']);
  });

  it('fails closed for a specialized generic-item projection without a matching owner', async () => {
    const execute = vi.fn().mockResolvedValue({
      genericItems: [{ id: 'faq-1', title: 'FAQ', genericType: 'FAQ' }],
    });
    const operations = createProjectionListOperations(execute);

    const result = await operations.listProjectionWithConfig('faq.faq', input, config, {});

    expect(result.data).toEqual([]);
  });

  it('projects FeaturedProject items without requiring local Studio records', async () => {
    const execute = vi.fn().mockResolvedValue({
      genericItems: [
        { id: 'project-1', title: 'Projekt', genericType: 'FeaturedProject' },
        { id: 'legacy-1', title: 'Alt', genericType: 'PROJECT' },
        {
          id: 'deleted-project',
          title: 'Gelöscht',
          genericType: 'FeaturedProject',
          payload: { deleted: true },
        },
        { id: 'faq-1', title: 'FAQ', genericType: 'FAQ' },
      ],
    });
    const operations = createProjectionListOperations(execute);

    const result = await operations.listProjectionWithConfig(
      'projects.project',
      input,
      config,
      genericTypeOwnership
    );

    const request = execute.mock.calls[0]?.[0] as { document: string };
    expect(request.document).toMatch(/genericType\s+author\s+payload/);
    expect(result.data).toEqual([
      expect.objectContaining({
        id: 'project-1',
        contentType: 'projects.project',
        title: 'Projekt',
      }),
      expect.objectContaining({
        id: 'deleted-project',
        contentType: 'projects.project',
        title: 'Gelöscht',
      }),
    ]);
  });

  it('rejects malformed projection pages', async () => {
    const operations = createProjectionListOperations(
      vi.fn().mockResolvedValue({ newsItems: null })
    );

    await expect(
      operations.listProjectionWithConfig('news.article', input, config, genericTypeOwnership)
    ).rejects.toThrow('Invalid projection page structure');
  });
});
