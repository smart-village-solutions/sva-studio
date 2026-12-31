import { describe, expect, it } from 'vitest';
import { appConfigurationSaveSchema, type AppConfigurationSave } from '../app-configuration.js';
import type { ServiceTileProjection } from '../app-configuration-kinds.js';
import {
  readAppConfigurationFields,
  reconcileAppConfiguration,
  validateAppConfigurationChanges,
} from './app-configuration-reconciliation.js';

// OpenSpec `add-app-vouchers-configuration`, task 1.5.
const read = (raw: string) => readAppConfigurationFields(raw, 'voucherHome');
const tilesOf = (raw: string) => {
  const fields = read(raw);
  return fields?.voucherTiles?.state === 'value'
    ? (fields.voucherTiles.value as ServiceTileProjection[])
    : [];
};

const all = {
  tile: 'https://bilder.example/alle.png',
  accessibilityLabel: 'Alle Gutscheine',
  routeName: 'VoucherIndex',
  params: {
    query: 'vouchers',
    title: 'Alle Gutscheine',
    showFilter: true,
    queryVariables: { limit: 20, order: 'createdAt_DESC' },
  },
};
const gastro = {
  tile: 'https://bilder.example/gastro.png',
  accessibilityLabel: 'Gastronomie',
  routeName: 'VoucherIndex',
  params: {
    query: 'vouchers',
    title: 'Gastronomie',
    queryVariables: { categoryId: '12', categoryIds: ['12', '13'] },
  },
};
const retail = {
  tile: 'https://bilder.example/handel.png',
  accessibilityLabel: 'Einzelhandel',
  routeName: 'VoucherIndex',
  unknown: { keep: true },
  params: {
    query: 'vouchers',
    title: 'Einzelhandel',
    skipResourceFilters: true,
    queryVariables: { categoryId: '14' },
  },
};
const json = (tiles: unknown[]) => JSON.stringify(tiles, null, 2);
const stock = json([all, gastro, retail]);

type Edits = { origin: number; changes: Record<string, unknown> }[];
type Options = {
  current?: string;
  revision?: string;
  choices?: Record<string, 'studio' | 'mainserver'>;
  reviewedRevision?: string;
};
/** Validates like the service, then reconciles against `current` (default: the loaded file). */
const save = (loadedRaw: string, edits: Edits, options: Options = {}) => {
  const request = appConfigurationSaveSchema.parse({
    id: '7',
    baselineRevision: 'r1',
    baseline: read(loadedRaw)!,
    changes: { voucherTiles: { tiles: edits } },
    ...(options.choices ? { choices: options.choices } : {}),
    ...(options.reviewedRevision ? { reviewedRevision: options.reviewedRevision } : {}),
  }) as AppConfigurationSave;
  const validated = validateAppConfigurationChanges(request);
  if (validated.status === 'invalid') return validated;
  const raw = options.current ?? loadedRaw;
  return reconcileAppConfiguration(raw, read(raw)!, options.revision ?? 'r1', validated.input);
};
const written = (result: ReturnType<typeof save>) =>
  result.status === 'ready' ? (JSON.parse(result.content) as typeof all[]) : result;

describe('Voucher tiles: document', () => {
  it('reads the list root with one projected tile per entry', () => {
    const [first, second, third] = tilesOf(stock);
    expect(first).toMatchObject({
      origin: 0,
      editable: true,
      target: { routeName: 'VoucherIndex', query: 'vouchers' },
      categoryId: null,
      categoryCount: 0,
      tile: { state: 'value', value: all.tile },
      title: { state: 'value', value: 'Alle Gutscheine' },
      showFilter: { state: 'value', value: true },
      limit: { state: 'value', value: 20 },
      order: { state: 'value', value: 'createdAt_DESC' },
      headerImage: { state: 'missing' },
    });
    expect(second).toMatchObject({ origin: 1, categoryId: '12', categoryCount: 2 });
    expect(third).toMatchObject({ origin: 2, categoryId: '14' });
    expect(new Set([first, second, third].map((tile) => tile?.identity)).size).toBe(3);
  });

  it('reads an empty list as no tiles and refuses an object, null or broken root', () => {
    expect(read('[]')).toEqual({ voucherTiles: { state: 'value', value: [] } });
    for (const raw of ['{}', 'null', '"x"', '[1,', '{"a":1,"a":2}']) expect(read(raw)).toBeNull();
  });

  it('marks icons, a top-level title and other targets', () => {
    const [icon, map] = tilesOf(
      json([
        { ...all, iconName: 'ticket', title: 'Gutscheine' },
        { ...all, routeName: 'Map', params: { query: 'pointsOfInterest' } },
      ])
    );
    expect(icon).toMatchObject({ hasIcon: true, editable: true });
    expect(map).toMatchObject({ hasIcon: false, editable: false });
  });

  it('projects the field states of the design table', () => {
    const [tile] = tilesOf(
      json([
        {
          ...all,
          tile: null,
          accessibilityLabel: null,
          params: {
            query: 'vouchers',
            title: null,
            headerImage: '',
            showFilter: null,
            queryVariables: { limit: '20', order: null },
          },
        },
      ])
    );
    expect(tile).toMatchObject({
      tile: { state: 'missing' },
      accessibilityLabel: { state: 'missing' },
      title: { state: 'missing' },
      headerImage: { state: 'missing' },
      showFilter: { state: 'missing' },
      limit: { state: 'unsupported' },
      order: { state: 'null' },
    });
    const [fraction] = tilesOf(
      json([{ ...all, params: { ...all.params, queryVariables: { limit: 2.5 } } }])
    );
    expect(fraction?.limit).toEqual({ state: 'unsupported' });
    expect(
      written(
        save(json([{ ...all, params: { ...all.params, queryVariables: { limit: 2.5 } } }]), [
          { origin: 0, changes: { title: { set: 'Neu' } } },
        ])
      )
    ).toMatchObject([{ params: { title: 'Neu', queryVariables: { limit: 2.5 } } }]);
    const [custom, random] = tilesOf(
      json([
        { ...all, params: { ...all.params, queryVariables: { order: 'publicationDate_DESC' } } },
        { ...all, params: { ...all.params, queryVariables: { order: 'random' } } },
      ])
    );
    expect(custom?.order).toEqual({ state: 'value', value: 'publicationDate_DESC' });
    expect(random?.order).toEqual({ state: 'unsupported' });
  });

  it('makes keys below a container that is no object or a duplicate key unsupported', () => {
    const raw =
      '[{"accessibilityLabel":"A","routeName":"VoucherIndex","params":{"query":"vouchers","queryVariables":"x","title":"T","title":"U"}}]';
    const [tile] = tilesOf(raw);
    expect(tile).toMatchObject({
      limit: { state: 'unsupported' },
      order: { state: 'unsupported' },
      title: { state: 'unsupported' },
      showFilter: { state: 'missing' },
    });
    expect(save(raw, [{ origin: 0, changes: { limit: { set: 10 } } }])).toEqual({
      status: 'unsupported',
    });
    expect(save(raw, [{ origin: 0, changes: { title: { set: 'Neu' } } }])).toEqual({
      status: 'unsupported',
    });
  });

  it('keeps a tile that is no object read-only', () => {
    const [tile] = tilesOf('["Kachel"]');
    expect(tile).toMatchObject({ editable: false, tile: { state: 'unsupported' } });
  });
});

describe('Voucher tiles: editing', () => {
  it('changes only the edited key and keeps every other tile and key as it was', () => {
    const result = written(save(stock, [{ origin: 1, changes: { title: { set: ' Essen ' } } }]));
    expect(result).toEqual([all, { ...gastro, params: { ...gastro.params, title: 'Essen' } }, retail]);
  });

  it('keeps the other tiles, unknown keys, skipResourceFilters and the categories byte for byte', () => {
    const result = save(stock, [{ origin: 2, changes: { showFilter: { set: false } } }]);
    if (result.status !== 'ready') throw new Error(result.status);
    const untouched = stock.slice(0, stock.indexOf('"tile": "https://bilder.example/handel.png"'));
    expect(result.content.startsWith(untouched)).toBe(true);
    expect(result.content).toContain('"unknown": {\n      "keep": true\n    }');
    expect(result.content).toContain('"skipResourceFilters": true');
    expect(result.content).toContain('"queryVariables": {\n        "categoryId": "14"\n      }');
    expect(JSON.parse(result.content)[2]).toEqual({
      ...retail,
      params: { ...retail.params, showFilter: false },
    });
  });

  it('creates queryVariables for limit and order, and removes keys instead of writing null', () => {
    const plain = json([{ ...retail, params: { query: 'vouchers', title: 'Handel' } }]);
    expect(
      written(save(plain, [{ origin: 0, changes: { limit: { set: 10 }, order: { set: 'title_ASC' } } }]))
    ).toEqual([
      {
        ...retail,
        params: { query: 'vouchers', title: 'Handel', queryVariables: { limit: 10, order: 'title_ASC' } },
      },
    ]);
    const removed = written(
      save(stock, [{ origin: 0, changes: { limit: { remove: true }, order: { remove: true }, title: { remove: true } } }])
    );
    expect(removed).toEqual([
      { ...all, params: { query: 'vouchers', showFilter: true, queryVariables: {} } },
      gastro,
      retail,
    ]);
  });

  it('removes a header image and an order stored as null, and sets a limit stored as null', () => {
    const raw = json([{ ...all, params: { ...all.params, headerImage: 'https://bilder.example/kopf.png' } }]);
    expect(written(save(raw, [{ origin: 0, changes: { headerImage: { remove: true } } }]))).toEqual([all]);
    const nulled = json([{ ...all, params: { ...all.params, queryVariables: { limit: null, order: null } } }]);
    expect(
      written(save(nulled, [{ origin: 0, changes: { order: { remove: true }, limit: { set: 8 } } }]))
    ).toEqual([{ ...all, params: { ...all.params, queryVariables: { limit: 8 } } }]);
    // A limit stored as null counts as missing: removing it again changes nothing.
    expect(save(nulled, [{ origin: 0, changes: { limit: { remove: true } } }])).toEqual({
      status: 'ready',
      content: nulled,
    });
  });

  it('keeps an unchanged request and a stock limit above the bound', () => {
    expect(save(stock, [{ origin: 0, changes: { title: { set: 'Alle Gutscheine' } } }])).toEqual({
      status: 'ready',
      content: stock,
    });
    const high = json([{ ...all, params: { ...all.params, queryVariables: { limit: 500 } } }]);
    expect(written(save(high, [{ origin: 0, changes: { order: { set: 'title_DESC' } } }]))).toEqual([
      { ...all, params: { ...all.params, queryVariables: { limit: 500, order: 'title_DESC' } } },
    ]);
  });

  it('keeps an unknown valid order and a text limit when another key changes', () => {
    const raw = json([
      { ...all, params: { ...all.params, queryVariables: { limit: '20', order: 'publicationDate_DESC' } } },
    ]);
    expect(written(save(raw, [{ origin: 0, changes: { title: { set: 'Neu' } } }]))).toEqual([
      {
        ...all,
        params: { ...all.params, title: 'Neu', queryVariables: { limit: '20', order: 'publicationDate_DESC' } },
      },
    ]);
  });
});

describe('Voucher tiles: rules', () => {
  const invalid = (origin: number, key: string, code = 'invalidValue') => ({
    field: 'voucherTiles',
    code,
    item: { origin, key },
  });

  it('checks changed limits, orders, titles and labels', () => {
    expect(save(stock, [{ origin: 0, changes: { limit: { set: 60 } } }])).toEqual({
      status: 'invalid',
      errors: [invalid(0, 'limit')],
    });
    expect(save(stock, [{ origin: 0, changes: { limit: { set: 2.5 } } }])).toMatchObject({
      status: 'invalid',
    });
    expect(save(stock, [{ origin: 0, changes: { order: { set: 'publicationDate_DESC' } } }])).toEqual({
      status: 'invalid',
      errors: [invalid(0, 'order')],
    });
    expect(save(stock, [{ origin: 0, changes: { title: { set: 'x'.repeat(201) } } }])).toEqual({
      status: 'invalid',
      errors: [invalid(0, 'title')],
    });
    expect(save(stock, [{ origin: 1, changes: { accessibilityLabel: { set: ' ' } } }])).toEqual({
      status: 'invalid',
      errors: [invalid(1, 'accessibilityLabel')],
    });
  });

  it('refuses http, credentials and overlong image addresses, and emptying a set tile image', () => {
    for (const url of [
      'http://bilder.example/a.png',
      'https://nutzer:geheim@bilder.example/tile.png',
      `https://bilder.example/${'a'.repeat(2048)}`,
    ])
      expect(save(stock, [{ origin: 0, changes: { tile: { set: url }, headerImage: { set: url } } }])).toEqual({
        status: 'invalid',
        errors: [invalid(0, 'tile'), invalid(0, 'headerImage')],
      });
    expect(save(stock, [{ origin: 0, changes: { tile: { remove: true } } }])).toEqual({
      status: 'invalid',
      errors: [invalid(0, 'tile')],
    });
    const withoutImage = json([{ ...all, tile: undefined }]);
    expect(
      written(save(withoutImage, [{ origin: 0, changes: { tile: { set: 'https://bilder.example/neu.png' } } }]))
    ).toEqual([{ ...all, tile: 'https://bilder.example/neu.png' }]);
  });

  it('requires a screen-reader text only on a changed tile', () => {
    const raw = json([{ ...all, accessibilityLabel: undefined }, gastro]);
    expect(save(raw, [{ origin: 0, changes: { title: { set: 'Neu' } } }])).toEqual({
      status: 'invalid',
      errors: [invalid(0, 'accessibilityLabel', 'missingRequired')],
    });
    const [first, second] = written(save(raw, [{ origin: 1, changes: { title: { set: 'Essen' } } }])) as typeof all[];
    expect(first).toEqual(JSON.parse(raw)[0]);
    expect(second?.params.title).toBe('Essen');
    expect(
      written(save(raw, [{ origin: 0, changes: { title: { set: 'Neu' }, accessibilityLabel: { set: 'Alle' } } }]))
    ).toMatchObject([{ accessibilityLabel: 'Alle', params: { title: 'Neu' } }, gastro]);
  });

  it('rejects a tile with another target even when the baseline claims it is editable', () => {
    const raw = json([all, { ...all, routeName: 'Map', params: { query: 'pointsOfInterest' } }]);
    const forged = read(raw)!;
    const tiles = (forged.voucherTiles as { value: ServiceTileProjection[] }).value;
    tiles[1] = { ...tiles[1]!, editable: true };
    const request = appConfigurationSaveSchema.parse({
      id: '7',
      baselineRevision: 'r1',
      baseline: forged,
      changes: { voucherTiles: { tiles: [{ origin: 1, changes: { title: { set: 'Karte' } } }] } },
    }) as AppConfigurationSave;
    expect(reconcileAppConfiguration(raw, read(raw)!, 'r1', request)).toEqual({
      status: 'rejected',
      reason: 'tileNotEditable',
    });
  });

  it('rejects a tile with another target, an unknown origin and a doubled origin', () => {
    const raw = json([all, { ...all, routeName: 'Map', params: { query: 'pointsOfInterest' } }]);
    expect(save(raw, [{ origin: 1, changes: { title: { set: 'Karte' } } }])).toEqual({
      status: 'rejected',
      reason: 'tileNotEditable',
    });
    expect(save(stock, [{ origin: 3, changes: { title: { set: 'Neu' } } }])).toEqual({
      status: 'rejected',
      reason: 'invalidOrigin',
    });
    expect(
      save(stock, [
        { origin: 0, changes: { title: { set: 'A' } } },
        { origin: 0, changes: { limit: { set: 5 } } },
      ])
    ).toEqual({ status: 'rejected', reason: 'invalidOrigin' });
  });
});

describe('Voucher tiles: reconciliation', () => {
  const retitled = (tiles: unknown[], index: number, title: string) =>
    json(
      tiles.map((tile, position) =>
        position === index
          ? { ...(tile as typeof all), params: { ...(tile as typeof all).params, title } }
          : tile
      )
    );

  it('keeps a foreign change of another tile after confirming the new revision', () => {
    const current = retitled([all, gastro, retail], 2, 'Läden');
    const edit = [{ origin: 0, changes: { order: { set: 'title_ASC' as const } } }];
    expect(save(stock, edit, { current, revision: 'r2' })).toEqual({ status: 'review', conflicts: [] });
    expect(written(save(stock, edit, { current, revision: 'r2', reviewedRevision: 'r2' }))).toEqual([
      { ...all, params: { ...all.params, queryVariables: { limit: 20, order: 'title_ASC' } } },
      gastro,
      { ...retail, params: { ...retail.params, title: 'Läden' } },
    ]);
  });

  it('keeps a foreign change of another key of the same tile', () => {
    const current = json([{ ...all, accessibilityLabel: 'Alle Angebote' }, gastro, retail]);
    expect(
      written(
        save(stock, [{ origin: 0, changes: { title: { set: 'Neu' } } }], {
          current,
          revision: 'r2',
          reviewedRevision: 'r2',
        })
      )
    ).toMatchObject([{ accessibilityLabel: 'Alle Angebote', params: { title: 'Neu' } }, gastro, retail]);
  });

  it('asks per key when the same key changed, with both choices', () => {
    const current = retitled([all, gastro, retail], 0, 'Angebote');
    const edit = [{ origin: 0, changes: { title: { set: 'Meine' } } }];
    const options = { current, revision: 'r2', reviewedRevision: 'r2' };
    expect(save(stock, edit, options)).toEqual({ status: 'review', conflicts: ['voucherTiles[0].title'] });
    expect(
      written(save(stock, edit, { ...options, choices: { 'voucherTiles[0].title': 'studio' } }))
    ).toMatchObject([{ params: { title: 'Meine' } }, gastro, retail]);
    expect(save(stock, edit, { ...options, choices: { 'voucherTiles[0].title': 'mainserver' } })).toEqual({
      status: 'ready',
      content: current,
    });
  });

  it('sees no conflict when the Mainserver already has my value', () => {
    const current = retitled([all, gastro, retail], 0, 'Meine');
    expect(
      save(stock, [{ origin: 0, changes: { title: { set: 'Meine' } } }], {
        current,
        revision: 'r2',
        reviewedRevision: 'r2',
      })
    ).toEqual({ status: 'ready', content: current });
  });

  it('makes a changed count, order, target or category a conflict of the whole list', () => {
    const edit = [{ origin: 0, changes: { title: { set: 'Neu' } } }];
    const changed = [
      json([all, gastro, retail, { ...retail, params: { ...retail.params, queryVariables: { categoryId: '15' } } }]),
      json([gastro, all, retail]),
      json([all, gastro, { ...retail, routeName: 'Map' }]),
      json([all, { ...gastro, params: { ...gastro.params, queryVariables: { categoryId: '99', categoryIds: ['12', '13'] } } }, retail]),
    ];
    for (const current of changed) {
      expect(save(stock, edit, { current, revision: 'r2', reviewedRevision: 'r2' })).toEqual({
        status: 'review',
        conflicts: ['voucherTiles'],
      });
      expect(
        save(stock, edit, { current, revision: 'r2', reviewedRevision: 'r2', choices: { voucherTiles: 'studio' } })
      ).toEqual({ status: 'rejected', reason: 'listConflict' });
      expect(
        save(stock, edit, { current, revision: 'r2', reviewedRevision: 'r2', choices: { voucherTiles: 'mainserver' } })
      ).toEqual({ status: 'ready', content: current });
    }
  });

  it('uses the list rule for two tiles with the same identity', () => {
    const twins = json([all, { ...all, params: { ...all.params, title: 'Auch alle' } }]);
    const edit = [{ origin: 1, changes: { limit: { set: 5 } } }];
    expect(written(save(twins, edit))).toMatchObject([
      all,
      { params: { title: 'Auch alle', queryVariables: { limit: 5 } } },
    ]);
    const current = json([all, { ...all, params: { ...all.params, title: 'Geändert' } }]);
    expect(save(twins, edit, { current, revision: 'r2', reviewedRevision: 'r2' })).toEqual({
      status: 'review',
      conflicts: ['voucherTiles'],
    });
    expect(
      save(twins, edit, { current, revision: 'r2', reviewedRevision: 'r2', choices: { voucherTiles: 'studio' } })
    ).toEqual({ status: 'rejected', reason: 'listConflict' });
  });

  it('sees a swap of two tiles of equal identity that differ only in unknown keys (PR #2580 review)', () => {
    const one = { ...all, unknown: 'eins' };
    const two = { ...all, unknown: 'zwei' };
    const loadedRaw = json([one, two]);
    const swapped = json([two, one]);
    const edit = [{ origin: 0, changes: { limit: { set: 5 } } }];
    expect(save(loadedRaw, edit, { current: swapped, revision: 'r2', reviewedRevision: 'r2' })).toEqual({
      status: 'review',
      conflicts: ['voucherTiles'],
    });
    // Unchanged twins still save at their index.
    expect(written(save(loadedRaw, edit))).toMatchObject([{ unknown: 'eins', params: { queryVariables: { limit: 5 } } }, two]);
  });

  it('refuses studio for the whole list even with the same structure', () => {
    expect(
      save(stock, [{ origin: 0, changes: { title: { set: 'Neu' } } }], { choices: { voucherTiles: 'studio' } })
    ).toEqual({ status: 'rejected', reason: 'listConflict' });
  });
});

describe('Voucher tiles: request shape', () => {
  it('accepts decisions only for writable fields and tile keys of a tile list', () => {
    const base = {
      id: '7',
      baselineRevision: 'r1',
      baseline: {},
      changes: {},
    };
    for (const key of ['voucherTiles', 'voucherTiles[3].title', 'tileTitleLines'])
      expect(appConfigurationSaveSchema.safeParse({ ...base, choices: { [key]: 'studio' } }).success).toBe(true);
    for (const key of ['voucherTiles[3].routeName', 'tileTitleLines[0].title', 'voucherTiles.title', 'unknown'])
      expect(appConfigurationSaveSchema.safeParse({ ...base, choices: { [key]: 'studio' } }).success).toBe(false);
  });

  it('refuses an edit of a key the page does not edit', () => {
    expect(
      appConfigurationSaveSchema.safeParse({
        id: '7',
        baselineRevision: 'r1',
        baseline: {},
        changes: { voucherTiles: { tiles: [{ origin: 0, changes: { routeName: { set: 'Map' } } }] } },
      }).success
    ).toBe(false);
  });
});
