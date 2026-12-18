import { constructionSiteInputSchema as clientInputSchema } from '../../../plugin-construction-sites/src/contract.js';
import { constructionSiteInputSchema as serverInputSchema } from './construction-sites-contract.js';
import { describe, expect, it } from 'vitest';
import { buildClientSchema, parse, validate, type IntrospectionQuery } from 'graphql';
import schemaSnapshot from '../generated/schema.snapshot.json';
import {
  constructionSiteDetailDocument,
  constructionSiteListDocument,
  constructionSiteWriteDocument,
  constructionSiteWriteFields,
  constructionSiteOperationDocument,
} from '../generated/construction-sites.js';
import {
  buildConstructionSiteWrite,
  constructionSiteRead,
  constructionSiteFingerprint,
  assertConstructionSiteWritable,
} from './construction-sites-snapshot.js';
import type { WriteShape } from './vouchers-snapshot.js';

const blank = (shape: WriteShape) =>
  Object.fromEntries(
    Object.entries(shape).map(([key, value]) => [key, typeof value === 'object' ? [] : null])
  );
function fixture() {
  return {
    ...blank(constructionSiteWriteFields),
    id: '42',
    title: 'Brückenbau',
    genericType: 'ConstructionSite',
    visible: false,
    dataProvider: { id: 'provider-1', name: 'Redaktion' },
    updatedAt: '2026-11-01T10:00:00Z',
    ancestry: null,
    memberId: null,
    pointOfInterest: null,
    quota: null,
    discountType: null,
    genericItems: [],
    genericItemMessages: [],
    pushNotifications: [],
    payload: {
      opaque: { untouched: [1, 2] },
      direction: 'Nord',
      cause: 'Arbeiten',
      restrictions: [{ description: 'Einspurig', extra: { preserve: true } }],
    },
    categories: [{ name: 'Verkehr' }],
    dates: [
      {
        ...blank(constructionSiteWriteFields.dates),
        dateStart: '2026-11-01',
        dateEnd: '2026-11-30',
        weekday: 'Monday',
      },
    ],
    contentBlocks: [
      { ...blank(constructionSiteWriteFields.contentBlocks), title: 'Zusatz', body: '<p>Alt</p>' },
      { ...blank(constructionSiteWriteFields.contentBlocks), body: 'Zweiter Block' },
    ],
    locations: [
      {
        ...blank(constructionSiteWriteFields.locations),
        name: 'Brücke',
        district: 'Mitte',
        geoLocation: { latitude: 0, longitude: 13 },
      },
    ],
  };
}
describe('ConstructionSite Bestandserhalt', () => {
  it.each([
    constructionSiteDetailDocument,
    constructionSiteListDocument,
    constructionSiteWriteDocument,
    constructionSiteOperationDocument,
  ])('uses the existing GraphQL schema', (document) => {
    const schema = buildClientSchema(schemaSnapshot.data as unknown as IntrospectionQuery);
    expect(validate(schema, parse(document)).map((error) => error.message)).toEqual([]);
  });
  it('preserves opaque payloads, restriction metadata, secondary blocks and location metadata', () => {
    const stored = fixture();
    const input = constructionSiteRead(stored).input;
    const write = buildConstructionSiteWrite({ ...input, title: 'Neuer Titel' }, stored);
    expect(write.title).toBe('Neuer Titel');
    expect(write.payload).toEqual(stored.payload);
    expect(write.contentBlocks).toEqual(stored.contentBlocks);
    expect(write.dates).toEqual(stored.dates);
    expect(write.locations).toEqual(stored.locations);
    expect(stored.title).toBe('Brückenbau');
  });
  it('accepts active-only categories without inventing hidden memberships', () => {
    const stored = fixture();
    // The Mainserver read excludes an inactive, non-default membership.
    const originalMemberships = [
      { name: 'Verkehr', active: true },
      { name: 'Alt', active: false },
    ];
    stored.categories = originalMemberships
      .filter((item) => item.active)
      .map(({ name }) => ({ name }));
    const write = buildConstructionSiteWrite(constructionSiteRead(stored).input, stored);
    expect(write.categories).toEqual([{ name: 'Verkehr' }]);
    expect(write.payload).toEqual(stored.payload);
  });
  it('projects LBV geometry and source fields without adding them to the edit draft', () => {
    const stored = fixture();
    const coordinates = [
      [
        [9.1, 54.2],
        [9.3, 54.4],
        [9.2, 54.45],
      ],
    ];
    const item = {
      ...stored,
      payload: {
        ...stored.payload,
        source: 'lbv-sh',
        geometry: { type: 'MultiLineString', coordinates },
        lbv: { Dauer_der_Bauphase: '18.12. 8:00–15:00', Verkehrseinschränkung: 'Einspurig' },
      },
      webUrls: [{ url: 'https://example.test/roadwork', description: 'Verkehrsmeldung' }],
    };
    const remained = constructionSiteRead(item);
    expect(remained.sourcePreview).toEqual({
      periods: ['18.12. 8:00–15:00'],
      restrictions: ['Einspurig'],
      links: item.webUrls,
      attribution: '© Geokompetenz/LVermGeo SH/CC BY 4.0',
      geometry: {
        bounds: [9.1, 54.2, 9.3, 54.45],
        data: {
          type: 'FeatureCollection',
          features: [
            { type: 'Feature', geometry: { type: 'MultiLineString', coordinates }, properties: {} },
          ],
        },
      },
    });
    expect(remained.input.geometry).toBeUndefined();
    expect(
      buildConstructionSiteWrite({ ...remained.input, title: 'Neuer Titel' }, item).payload
    ).toEqual(item.payload);
  });
  it('reads source details across providers and keeps unsafe links and invalid coordinates out', () => {
    const stored = fixture();
    const item = {
      ...stored,
      dates: [{ ...stored.dates[0], timeDescription: 'Nächtliche Sperrung' }],
      webUrls: [{ url: 'javascript:alert(1)' }, { url: 'https://stadt.example/baustellen' }],
    };
    const shape = {
      type: 'LineString',
      coordinates: [
        [11, 51],
        [12, 52],
      ],
    };
    expect(
      constructionSiteRead({
        ...item,
        payload: {
          ...item.payload,
          geometry: { type: 'Feature', geometry: shape, properties: { ignored: 'metadata' } },
        },
      }).sourcePreview
    ).toMatchObject({
      geometry: { bounds: [11, 51, 12, 52] },
      periods: ['Nächtliche Sperrung'],
      links: [{ url: 'https://stadt.example/baustellen' }],
    });
    expect(
      constructionSiteRead({
        ...item,
        payload: {
          ...item.payload,
          geometry: {
            type: 'LineString',
            coordinates: [
              [190, 51],
              [12, 52],
            ],
          },
        },
      }).sourcePreview
    ).toEqual({
      periods: ['Nächtliche Sperrung'],
      restrictions: ['Einspurig'],
      links: [{ url: 'https://stadt.example/baustellen' }],
    });
  });
  it.each([
    ['08:00', '15:00'],
    ['08:00:15', '15:00:45'],
  ])('preserves the source clock values %s and %s', (timeStart, timeEnd) => {
    const stored = fixture();
    const site = constructionSiteRead({
      ...stored,
      dates: [{ ...stored.dates[0], timeStart, timeEnd }],
      payload: {
        ...stored.payload,
        geometry: {
          type: 'LineString',
          coordinates: [
            [11, 51],
            [12, 52],
          ],
        },
      },
    });
    expect(site.sourcePreview).toMatchObject({
      periods: [],
      dateRanges: [{ dateStart: '2026-11-01', dateEnd: '2026-11-30', timeStart, timeEnd }],
    });
  });
  it.each([
    { geometry: undefined, timeStart: '08:00', timeEnd: '15:00' },
    { geometry: { type: 'LineString', coordinates: [] }, timeStart: undefined, timeEnd: undefined },
  ])(
    'shows structured source windows even with missing or invalid geometry',
    ({ geometry, timeStart, timeEnd }) => {
      const stored = fixture();
      const site = constructionSiteRead({
        ...stored,
        dates: [{ ...stored.dates[0], timeStart, timeEnd }],
        payload: { ...stored.payload, geometry },
      });

      expect(site.sourcePreview).toEqual({
        periods: [],
        restrictions: ['Einspurig'],
        links: [],
        dateRanges: [{ dateStart: '2026-11-01', dateEnd: '2026-11-30', timeStart, timeEnd }],
      });
    }
  );
  it.each([
    { source: 'municipal-feed', restrictions: [{ description: 'Einspurig' }] },
    { lbv: { Verkehrseinschränkung: 'Einspurig' } },
    {
      geometry: { type: 'LineString', coordinates: [] },
      restrictions: [{ description: 'Einspurig' }],
    },
  ])('shows imported restrictions independently of other source details', (payload) => {
    const site = constructionSiteRead({
      ...fixture(),
      dates: [],
      payload,
    });

    expect(site.sourcePreview).toEqual({ periods: [], restrictions: ['Einspurig'], links: [] });
  });
  it('keeps editorial dates and restrictions out of the source preview', () => {
    expect(constructionSiteRead(fixture()).sourcePreview).toBeUndefined();
  });
  it('keeps a structured window alongside another date entry with free text', () => {
    const stored = fixture();
    const site = constructionSiteRead({
      ...stored,
      dates: [
        { ...stored.dates[0], timeDescription: 'Sperrung am Vormittag' },
        {
          ...stored.dates[0],
          dateStart: '2026-12-20',
          dateEnd: '2026-12-20',
          timeStart: '12:00',
          timeEnd: '13:00',
        },
      ],
    });
    expect(site.sourcePreview).toMatchObject({
      periods: ['Sperrung am Vormittag'],
      dateRanges: [
        { dateStart: '2026-12-20', dateEnd: '2026-12-20', timeStart: '12:00', timeEnd: '13:00' },
      ],
    });
  });
  it('blocks incomplete reads and non-restorable dependents before writing', () => {
    const incomplete: Record<string, unknown> = fixture();
    delete incomplete.companies;
    expect(() => assertConstructionSiteWritable(incomplete)).toThrow();
    expect(constructionSiteRead(incomplete).writeBlockedReason).toBe(
      'construction_site_incomplete'
    );
    for (const key of ['genericItems', 'genericItemMessages', 'pushNotifications']) {
      expect(() =>
        assertConstructionSiteWritable({ ...fixture(), [key]: [{ id: 'dependent-1' }] })
      ).toThrow('construction_site_dependents_unsupported');
    }
    expect(() => assertConstructionSiteWritable({ ...fixture(), ancestry: '1' })).toThrow(
      'construction_site_dependents_unsupported'
    );
  });
  it('retains damaged read information instead of treating filtered lists as safe', () => {
    const malformed = { ...fixture(), webUrls: [{ url: 42 }] };
    expect(constructionSiteRead(malformed).writeBlockedReason).toBe('construction_site_incomplete');
    expect(() =>
      buildConstructionSiteWrite(constructionSiteRead(fixture()).input, malformed)
    ).toThrow();
    expect(() => assertConstructionSiteWritable({ ...fixture(), companies: null })).toThrow(
      'construction_site_incomplete'
    );
    expect(() =>
      assertConstructionSiteWritable({
        ...fixture(),
        companies: [{ ...blank(constructionSiteWriteFields.companies), name: 42 }],
      })
    ).toThrow('construction_site_incomplete');
  });
  it('detects opaque changes even when updatedAt is unchanged', () => {
    const stored = fixture();
    expect(constructionSiteFingerprint({ ...stored, payload: { changed: true } })).not.toBe(
      constructionSiteFingerprint(stored)
    );
  });
  it('rejects forged indices and sanitizes changed content', () => {
    const stored = fixture();
    const input = constructionSiteRead(stored).input;
    expect(() =>
      buildConstructionSiteWrite(
        { ...input, locations: [{ ...input.locations[0]!, sourceIndex: 99 }] },
        stored
      )
    ).toThrow('construction_site_content_conflict');
    const write = buildConstructionSiteWrite(
      { ...input, contentBlocks: [{ body: '<script>bad()</script><p>Sicher</p>' }] },
      stored
    );
    expect(write.contentBlocks).toEqual([{ body: '<p>Sicher</p>' }]);
  });
  it('preserves nullable and absent optional fields when editing only the title', () => {
    const stored = fixture();
    stored.payload = { opaque: true, direction: null, restrictions: null };
    (stored.contentBlocks as Record<string, unknown>[])[0]!.body = null;
    (stored.locations as Record<string, unknown>[])[0]!.name = null;
    const input = constructionSiteRead(stored).input;
    input.title = 'Only the title';
    const write = buildConstructionSiteWrite(input, stored);
    expect(write.payload).toEqual(stored.payload);
    expect(write.contentBlocks).toEqual(stored.contentBlocks);
    expect(write.locations).toEqual(stored.locations);
    expect(write.dates).toEqual(stored.dates);
  });
});

describe('construction site geometry persistence', () => {
  const geometry = {
    version: 1,
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: '8b51428e-832b-49ea-a9f7-537608e344e1',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [
            [13, 52],
            [13.001, 52.001],
          ],
        },
      },
    ],
  };
  it('roundtrips geometry without changing points or opaque payload fields', () => {
    const stored = fixture();
    const input = constructionSiteRead(stored).input;
    const write = buildConstructionSiteWrite(
      { ...input, geometry: geometry as NonNullable<typeof input.geometry> },
      stored
    );
    const reread = constructionSiteRead({ ...stored, ...write });
    expect(reread.input.geometry).toEqual(geometry);
    expect(write.locations).toEqual(stored.locations);
    expect(write.payload).toMatchObject({ opaque: stored.payload.opaque });
    const { geometry: _omit, ...legacyInput } = reread.input;
    expect(buildConstructionSiteWrite(legacyInput, { ...stored, ...write }).payload).toEqual(
      write.payload
    );
  });
  it('removes geometry from the complete upstream payload for explicit input null', () => {
    const stored = {
      ...fixture(),
      payload: { ...fixture().payload, constructionSiteGeometry: geometry },
    };
    const write = buildConstructionSiteWrite(
      { ...constructionSiteRead(stored).input, geometry: null },
      stored
    );
    expect(write.payload).not.toHaveProperty('constructionSiteGeometry');
    expect(write.payload).toMatchObject({ opaque: { untouched: [1, 2] } });
  });
  it('blocks writes of unknown versions or invalid stored geometry', () => {
    for (const constructionSiteGeometry of [
      null,
      { ...geometry, version: 2 },
      { malformed: true },
    ]) {
      const stored = { ...fixture(), payload: { ...fixture().payload, constructionSiteGeometry } };
      expect(constructionSiteRead(stored).writeBlockedReason).toBe(
        'construction_site_geometry_unsupported'
      );
      expect(() => buildConstructionSiteWrite(constructionSiteRead(stored).input, stored)).toThrow(
        'construction_site_geometry_unsupported'
      );
    }
  });
});

describe.each([
  ['client', clientInputSchema],
  ['server', serverInputSchema],
])('%s geometry trust boundary', (_name, schema) => {
  const input = () => constructionSiteRead(fixture()).input;
  const geometry = (coordinates: number[][], type: 'LineString' | 'Polygon' = 'LineString') => ({
    version: 1,
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: '8b51428e-832b-49ea-a9f7-537608e344e1',
        properties: {},
        geometry: { type, coordinates: type === 'Polygon' ? [coordinates] : coordinates },
      },
    ],
  });
  it('accepts the shape and position limits and rejects their next values independently', () => {
    const points = Array.from({ length: 500 }, (_, index) => [13 + index / 100000, 52]);
    const collection = geometry(points);
    const first = collection.features[0]!;
    const second = { ...first, id: 'bd220cea-58b3-43ad-a477-8322aa2fa908' };
    expect(
      schema.safeParse({ ...input(), geometry: { ...collection, features: [first, second] } })
        .success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...input(),
        geometry: {
          ...collection,
          features: [
            { ...first, geometry: { type: 'LineString', coordinates: points.slice(0, 499) } },
            second,
            {
              ...first,
              id: 'a0b714ae-92f0-4e36-81da-38dd231c5a17',
              geometry: { type: 'LineString', coordinates: points.slice(0, 2) },
            },
          ],
        },
      }).success
    ).toBe(false);
    const shapes = Array.from({ length: 11 }, (_, index) => ({
      ...first,
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      geometry: { type: 'LineString', coordinates: points.slice(0, 2) },
    }));
    expect(
      schema.safeParse({ ...input(), geometry: { ...collection, features: shapes.slice(0, 10) } })
        .success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input(), geometry: { ...collection, features: shapes } }).success
    ).toBe(false);
  });
  it('accepts a valid polygon and rejects self-intersection, non-finite values and rounded collapse', () => {
    expect(
      schema.safeParse({
        ...input(),
        geometry: geometry(
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
          ],
          'Polygon'
        ),
      }).success
    ).toBe(true);
    for (const shape of [
      geometry([], 'Polygon'),
      geometry([], 'LineString'),
      geometry(
        [
          [0, 0],
          [2, 2],
          [0, 2],
          [2, 0],
          [0, 0],
        ],
        'Polygon'
      ),
      geometry([
        [0, 0],
        [Infinity, 1],
      ]),
      geometry([
        [0, 0],
        [0.00000001, 0],
      ]),
    ])
      expect(schema.safeParse({ ...input(), geometry: shape }).success).toBe(false);
  });
});
