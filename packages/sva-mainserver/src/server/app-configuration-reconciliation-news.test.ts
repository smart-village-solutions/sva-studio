import { describe, expect, it } from 'vitest';
import { appConfigurationSaveSchema, type AppConfigurationSave } from '../app-configuration.js';
import type { NewsSectionProjection } from '../app-configuration-news.js';
import {
  readAppConfigurationFields,
  reconcileAppConfiguration,
  validateAppConfigurationChanges,
} from './app-configuration-reconciliation.js';
import { readAppConfigurationDerived } from './app-configuration-projection.js';
import { allDerive } from './app-configuration-rules.js';

// OpenSpec `add-app-news-configuration`, task 1.3.
const general = {
  categoryTitle: 'Nachrichten',
  categoryTitleDetail: 'Nachricht',
  categoryButton: 'Alle Nachrichten',
  categoryId: 4,
};
const official = {
  rootRouteName: 'Amtsblatt',
  categoryTitle: 'Amtliche Bekanntmachungen',
  categoryTitleDetail: 'Bekanntmachung',
  parentCategoryId: 9,
  categoryId: '12',
  unknown: { keep: [1, null] },
  indexCategoryIds: ['12', '15'],
};
const settings = (sections: unknown, extra: object = {}) =>
  JSON.stringify(
    {
      settings: { tileTitleLines: 2, news: { listDateFormat: 'DD.MM.YY', other: 1 } },
      sections: {
        showNews: false,
        headlineNews: 'x',
        limitNews: 80,
        ...(sections === undefined ? {} : { categoriesNews: sections }),
      },
      ...extra,
    },
    null,
    2
  );
const stock = settings([general, official]);

const read = (raw: string) => readAppConfigurationFields(raw, 'globalSettings')!;
const sectionsOf = (raw: string) => {
  const { newsSections } = read(raw);
  return newsSections?.state === 'value' ? (newsSections.value as NewsSectionProjection[]) : [];
};
/** A loaded section as the page sends it back. */
const sent = ({ fingerprint: _fingerprint, ...section }: NewsSectionProjection) => section;
const loaded = (raw: string) => sectionsOf(raw).map(sent);

type Options = {
  current?: string;
  revision?: string;
  choices?: Record<string, 'studio' | 'mainserver'>;
  reviewedRevision?: string;
};
const save = (loadedRaw: string, changes: object, options: Options = {}) => {
  const { current = loadedRaw, revision = 'r1', ...decisions } = options;
  const request = appConfigurationSaveSchema.parse({
    id: '7',
    baselineRevision: 'r1',
    baseline: read(loadedRaw),
    changes,
    ...decisions,
  }) as AppConfigurationSave;
  const validated = validateAppConfigurationChanges(request);
  if (validated.status === 'invalid') return validated;
  return reconcileAppConfiguration(current, read(current), revision, validated.input);
};
const saveSections = (raw: string, sections: unknown[], options?: Options) =>
  save(raw, { newsSections: { set: sections } }, options);
const written = (result: ReturnType<typeof save>) => {
  if (result.status !== 'ready') throw new Error(JSON.stringify(result));
  return JSON.parse(result.content) as { settings: { news: object }; sections: Record<string, unknown> };
};
const invalid = (item?: object, code = 'invalidValue') => ({
  status: 'invalid',
  errors: [{ field: 'newsSections', code, ...(item ? { item } : {}) }],
});

describe('News: simple fields', () => {
  it('reads missing values as missing, without a default', () => {
    expect(read('{}')).toMatchObject({
      newsListDateFormat: { state: 'missing' },
      newsDetailDateFormat: { state: 'missing' },
      newsLimit: { state: 'missing' },
      newsSections: { state: 'missing' },
    });
  });

  it('reads `null` of the dates and the number as its own state', () => {
    expect(
      read('{"settings":{"news":{"listDateFormat":null,"detailDateFormat":null}},"sections":{"limitNews":null}}')
    ).toMatchObject({
      newsListDateFormat: { state: 'null' },
      newsDetailDateFormat: { state: 'null' },
      newsLimit: { state: 'null' },
    });
  });

  it('keeps an own date format and every other byte when the number changes', () => {
    const result = save(stock, { newsLimit: { set: 20 } });
    expect(result).toEqual({
      status: 'ready',
      content: stock.replace('"limitNews": 80', '"limitNews": 20'),
    });
  });

  it('writes a chosen format next to a stored number of 80', () => {
    const result = written(save(stock, { newsDetailDateFormat: { set: 'DD.MM.YYYY, HH:mm [Uhr]' } }));
    expect(result.settings.news).toEqual({
      listDateFormat: 'DD.MM.YY',
      other: 1,
      detailDateFormat: 'DD.MM.YYYY, HH:mm [Uhr]',
    });
    expect(result.sections.limitNews).toBe(80);
  });

  it('refuses a free format and a number outside 1 to 50', () => {
    expect(save(stock, { newsListDateFormat: { set: 'YYYY' } })).toEqual({
      status: 'invalid',
      errors: [{ field: 'newsListDateFormat', code: 'invalidValue' }],
    });
    for (const count of [0, 51, 2.5])
      expect(save(stock, { newsLimit: { set: count } })).toEqual({
        status: 'invalid',
        errors: [{ field: 'newsLimit', code: 'invalidValue' }],
      });
  });

  it('refuses `null` as a change and the derived field in a request', () => {
    expect(() => save(stock, { newsLimit: null })).toThrow();
    expect(() => save(stock, { newsSections: null })).toThrow();
    expect(() => save(stock, { newsHomeOverride: { set: true } })).toThrow();
  });
});

describe('News sections: reading', () => {
  it('projects the edited keys with their types and the index', () => {
    expect(loaded(stock)).toEqual([
      { origin: 0, title: 'Nachrichten', titleDetail: 'Nachricht', button: 'Alle Nachrichten', categoryId: 4 },
      {
        origin: 1,
        title: 'Amtliche Bekanntmachungen',
        titleDetail: 'Bekanntmachung',
        categoryId: '12',
        indexCategoryIds: ['12', '15'],
      },
    ]);
  });

  it.each([
    ['no list', { categoryTitle: 'x' }],
    ['null', null],
    ['an empty list', []],
    ['an entry that is no object', [general, 'x']],
    ['a title of another type', [{ ...general, categoryTitle: 5 }]],
    ['a null key', [{ ...general, categoryButton: null }]],
    ['a category that is no ID', [{ ...general, categoryId: 'abc' }]],
    ['a further category that is no ID', [{ ...general, indexCategoryIds: [1, 'a'] }]],
  ])('is unsupported for %s, without the raw value', (_name, sections) => {
    expect(read(settings(sections)).newsSections).toEqual({ state: 'unsupported' });
  });

  it('is unsupported for a doubled key in an entry, also below an unknown key', () => {
    for (const entry of ['{"categoryTitle":"a","categoryTitle":"b"}', '{"categoryTitle":"a","x":{"y":1,"y":2}}'])
      expect(read(`{"sections":{"categoriesNews":[${entry}]}}`).newsSections).toEqual({
        state: 'unsupported',
      });
  });

  it('reads missing titles, long texts and more than 20 entries', () => {
    const many = Array.from({ length: 25 }, () => ({ categoryTitle: 'x'.repeat(200) }));
    expect(sectionsOf(settings([...many, {}]))).toHaveLength(26);
  });
});

describe('News sections: writing', () => {
  const [first, second] = loaded(stock);

  it('writes nothing for the same list, also with another formatting in the Mainserver', () => {
    const compact = JSON.stringify(JSON.parse(stock));
    expect(saveSections(stock, [first, second])).toEqual({ status: 'ready', content: stock });
    expect(
      saveSections(stock, [first, second], { current: compact, revision: 'r2', reviewedRevision: 'r2' })
    ).toEqual({ status: 'ready', content: compact });
  });

  it('keeps every key of an entry when reordering', () => {
    const result = written(saveSections(stock, [second, first]));
    expect(result.sections.categoriesNews).toEqual([official, general]);
    expect(result.sections).toMatchObject({ showNews: false, headlineNews: 'x', limitNews: 80 });
  });

  it('keeps the bytes outside the list', () => {
    const result = saveSections(stock, [second, first]);
    if (result.status !== 'ready') throw new Error('not ready');
    const start = stock.indexOf('[', stock.indexOf('categoriesNews'));
    expect(result.content.slice(0, start)).toBe(stock.slice(0, start));
    expect(result.content.endsWith(stock.slice(stock.lastIndexOf(']') + 1))).toBe(true);
  });

  it('changes only the edited key, in place, and keeps text IDs as text', () => {
    const result = written(saveSections(stock, [first, { ...second, title: ' Amtsblatt ' }]));
    const [, entry] = result.sections.categoriesNews as object[];
    expect(entry).toEqual({ ...official, categoryTitle: 'Amtsblatt' });
    expect(Object.keys(entry ?? {})).toEqual(Object.keys(official));
  });

  it('adds a new section at the end with only the edited keys', () => {
    const added = { origin: null, title: 'Vereine', titleDetail: 'Meldung', button: ' ', categoryId: 7, indexCategoryIds: [] };
    const result = written(saveSections(stock, [first, second, added]));
    expect(result.sections.categoriesNews).toEqual([
      general,
      official,
      { categoryTitle: 'Vereine', categoryTitleDetail: 'Meldung', categoryId: 7 },
    ]);
  });

  it('creates the list and allows several new sections', () => {
    const added = { origin: null, title: 'A', titleDetail: 'B' };
    expect(written(saveSections('{}', [added, added])).sections.categoriesNews).toEqual([
      { categoryTitle: 'A', categoryTitleDetail: 'B' },
      { categoryTitle: 'A', categoryTitleDetail: 'B' },
    ]);
  });

  it('removes the keys of an emptied button, category and further categories', () => {
    const cleared = { origin: 1, title: second?.title, titleDetail: second?.titleDetail };
    const result = written(saveSections(stock, [{ ...first, button: '' }, cleared]));
    const { categoryButton: _button, ...withoutButton } = general;
    const { categoryId: _id, indexCategoryIds: _ids, ...withoutCategories } = official;
    expect(result.sections.categoriesNews).toEqual([withoutButton, withoutCategories]);
  });

  it('removes one section and, as its own change, the whole key', () => {
    expect(written(saveSections(stock, [second])).sections.categoriesNews).toEqual([official]);
    const result = written(save(stock, { newsSections: { remove: true } }));
    expect(result.sections).toEqual({ showNews: false, headlineNews: 'x', limitNews: 80 });
  });

  it('saves the list together with a simple field', () => {
    const result = written(
      save(stock, { newsLimit: { set: 10 }, newsSections: { set: [second, first] } })
    );
    expect(result.sections).toMatchObject({ limitNews: 10, categoriesNews: [official, general] });
  });
});

describe('News sections: rules', () => {
  const [first, second] = loaded(stock);

  it('never accepts an empty list', () => {
    expect(saveSections(stock, [])).toEqual(invalid());
    expect(saveSections('{}', [])).toEqual(invalid());
  });

  it('requires both titles on new and changed sections', () => {
    expect(saveSections(stock, [{ ...first, title: '  ' }, second])).toEqual(
      invalid({ index: 0, key: 'title' }, 'missingRequired')
    );
    expect(saveSections(stock, [first, second, { origin: null, title: 'Neu' }])).toEqual(
      invalid({ index: 2, key: 'titleDetail' }, 'missingRequired')
    );
  });

  it('limits a changed text to 80 characters', () => {
    for (const key of ['title', 'titleDetail', 'button'])
      expect(saveSections(stock, [{ ...first, [key]: 'x'.repeat(81) }, second])).toEqual(
        invalid({ index: 0, key })
      );
    expect(saveSections(stock, [{ ...first, title: 'x'.repeat(80) }, second]).status).toBe('ready');
  });

  it('never checks stock: a section without title or with long texts does not block others', () => {
    const raw = settings([{ categoryId: 3 }, { ...general, categoryButton: 'x'.repeat(200) }]);
    const [untitled, long] = loaded(raw);
    const result = written(saveSections(raw, [untitled, { ...long, title: 'Neu' }]));
    expect(result.sections.categoriesNews).toEqual([
      { categoryId: 3 },
      { ...general, categoryButton: 'x'.repeat(200), categoryTitle: 'Neu' },
    ]);
  });

  it('refuses a 21st section, but a longer stock stays editable while it does not grow', () => {
    const added = { origin: null, title: 'A', titleDetail: 'B' };
    const twenty = settings(Array.from({ length: 20 }, () => general));
    expect(saveSections(twenty, [...loaded(twenty), added])).toEqual(invalid());
    const more = settings(Array.from({ length: 25 }, () => general));
    const sections = loaded(more);
    expect(saveSections(more, [...sections.slice(1), added]).status).toBe('ready');
    expect(saveSections(more, [...sections, added])).toEqual(invalid());
  });

  it('rejects an origin outside the list or named twice', () => {
    const rejected = { status: 'rejected', reason: 'invalidOrigin' };
    expect(saveSections(stock, [first, { ...second, origin: 7 }])).toEqual(rejected);
    expect(saveSections(stock, [first, { ...first }])).toEqual(rejected);
    expect(saveSections('{}', [first])).toEqual(rejected);
  });

  it('refuses a change of an unsupported list, while another field saves and keeps it', () => {
    const raw = '{"sections":{"categoriesNews":[{"categoryTitle":"a","categoryTitle":"b"}],"limitNews":5}}';
    expect(saveSections(raw, [{ origin: null, title: 'A', titleDetail: 'B' }])).toEqual({ status: 'unsupported' });
    expect(save(raw, { newsSections: { remove: true } })).toEqual({ status: 'unsupported' });
    expect(save(raw, { newsLimit: { set: 6 } })).toEqual({
      status: 'ready',
      content: raw.replace('5}', '6}'),
    });
  });
});

describe('News sections: conflicts', () => {
  const [first, second] = loaded(stock);
  const change = [{ ...first, title: 'Neu' }, second];
  const review = { status: 'review', conflicts: ['newsSections'] };

  it.each([
    ['an inserted entry', [{ categoryTitle: 'Fremd' }, general, official]],
    ['a foreign title', [{ ...general, categoryTitle: 'Fremd' }, official]],
    ['a foreign category', [general, { ...official, categoryId: 99 }]],
    ['a foreign change of an unknown key', [general, { ...official, rootRouteName: 'Anders' }]],
    ['another order', [official, general]],
  ])('is one conflict of the whole list for %s; only the Mainserver state is allowed', (_name, sections) => {
    const current = settings(sections);
    const foreign = { current, revision: 'r2' };
    expect(saveSections(stock, change, foreign)).toEqual(review);
    expect(
      saveSections(stock, change, { ...foreign, reviewedRevision: 'r2', choices: { newsSections: 'studio' } })
    ).toEqual({ status: 'rejected', reason: 'listConflict' });
    expect(
      saveSections(stock, change, { ...foreign, reviewedRevision: 'r2', choices: { newsSections: 'mainserver' } })
    ).toEqual({ status: 'ready', content: current });
  });

  it('is a conflict for a removal and for a list that appeared since loading', () => {
    const foreign = { current: settings([general]), revision: 'r2' };
    expect(save(stock, { newsSections: { remove: true } }, foreign)).toEqual(review);
    expect(
      saveSections(settings(undefined), [{ origin: null, title: 'A', titleDetail: 'B' }], foreign)
    ).toEqual(review);
  });

  it('only asks to confirm when something else changed', () => {
    const current = stock.replace('"headlineNews": "x"', '"headlineNews": "y"');
    expect(saveSections(stock, change, { current, revision: 'r2' })).toEqual({
      status: 'review',
      conflicts: [],
    });
    const result = written(saveSections(stock, change, { current, revision: 'r2', reviewedRevision: 'r2' }));
    expect(result.sections).toMatchObject({ headlineNews: 'y' });
    expect(result.sections.categoriesNews).toMatchObject([{ categoryTitle: 'Neu' }, {}]);
  });

  it('answers list and field conflicts together and keeps my other change', () => {
    const current = settings([official]).replace('"limitNews": 80', '"limitNews": 30');
    const changes = { newsLimit: { set: 10 }, newsSections: { set: change } };
    const foreign = { current, revision: 'r2' };
    const both = save(stock, changes, foreign);
    expect(both.status === 'review' && [...both.conflicts].sort()).toEqual(['newsLimit', 'newsSections']);
    const decided = written(
      save(stock, changes, {
        ...foreign,
        reviewedRevision: 'r2',
        choices: { newsLimit: 'studio', newsSections: 'mainserver' },
      })
    );
    expect(decided.sections).toMatchObject({ limitNews: 10, categoriesNews: [official] });
  });
});

describe('News: own sections of the home screen', () => {
  const override = (homeScreenConfig?: unknown) =>
    readAppConfigurationDerived(
      JSON.stringify(homeScreenConfig === undefined ? {} : { homeScreenConfig }),
      'globalSettings',
      allDerive()
    ).newsHomeOverride;

  it('is true for a news block with its own sections or number', () => {
    expect(override([{ query: 'events' }, { query: 'newsItems', categoriesNews: [] }])).toBe(true);
    expect(override([{ query: 'newsItems', limitNews: 3 }])).toBe(true);
  });

  it('is false without such a block', () => {
    for (const config of [undefined, null, {}, [null, 'x'], [{ query: 'newsItems' }], [{ query: 'events', limitNews: 3 }]])
      expect(override(config), JSON.stringify(config)).toBe(false);
  });
});
