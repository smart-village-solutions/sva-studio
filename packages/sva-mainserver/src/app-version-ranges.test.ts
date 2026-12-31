import { describe, expect, it } from 'vitest';
import type { AppConfigurationRecord } from './app-configuration.js';
import {
  compareGemVersions,
  isGemVersion,
  minAppVersionEffect,
  resolveAppVersionRanges,
  resolveFollowerVariant,
} from './app-version-ranges.js';

const record = (id: string, version: string | null, name = 'globalSettings') =>
  ({ id, name, version, updatedAt: '2026-12-01T00:00:00Z' }) satisfies AppConfigurationRecord;

const ok = (records: AppConfigurationRecord[]) => {
  const result = resolveAppVersionRanges(records, 'globalSettings');
  if (result.status !== 'ok') throw new Error('expected ok');
  return result.ranges;
};

// Reference model of Mainserver `find_static_content`: highest version <= app version, the first
// entry wins on equal versions, the unversioned entry is the fallback.
const findStaticContent = (records: AppConfigurationRecord[], appVersion: string) => {
  let match: AppConfigurationRecord | undefined;
  for (const entry of records) {
    if (entry.version === null || compareGemVersions(entry.version, appVersion) > 0) continue;
    if (!match?.version || compareGemVersions(match.version, entry.version) < 0) match = entry;
  }
  return match ?? records.find((entry) => entry.version === null);
};

describe('compareGemVersions', () => {
  it.each([
    ['2.10.0', '2.9.0', 1],
    ['2.1', '2.1.0', 0],
    ['3.0.0rc1', '3.0.0', -1],
    ['2.1.0.beta9', '2.1.0.beta10', -1],
    ['2.1.0-beta', '2.1.0', -1],
    ['2.1.0-beta', '2.0.0', 1],
    ['1.0.a', '1.0.b', -1],
    ['1.0.0.0', '1', 0],
  ])('%s <=> %s is %i', (left, right, expected) => {
    expect(compareGemVersions(left, right)).toBe(expected);
  });
});

describe('resolveAppVersionRanges', () => {
  it('treats a single unversioned entry as valid for all app versions', () => {
    expect(ok([record('1', null)])).toEqual([
      { id: '1', version: null, kind: 'all', duplicate: false },
    ]);
  });

  it('names legacy, range and newest variants, newest first', () => {
    expect(ok([record('1', null), record('2', '2.1.0'), record('3', '3.0.0')])).toEqual([
      { id: '3', version: '3.0.0', kind: 'newest', duplicate: false, from: '3.0.0' },
      { id: '2', version: '2.1.0', kind: 'range', duplicate: false, from: '2.1.0', to: '3.0.0' },
      { id: '1', version: null, kind: 'legacy', duplicate: false, to: '2.1.0' },
    ]);
  });

  it('sorts numerically', () => {
    expect(ok([record('1', '2.10.0'), record('2', '2.9.0')]).map((range) => range.id)).toEqual([
      '1',
      '2',
    ]);
  });

  it('marks equal versions as duplicates and keeps their range kind', () => {
    expect(ok([record('1', '2.1'), record('2', '2.1.0'), record('3', '1.0.0')])).toEqual([
      { id: '1', version: '2.1', kind: 'newest', duplicate: true, from: '2.1' },
      { id: '2', version: '2.1.0', kind: 'newest', duplicate: true, from: '2.1.0' },
      { id: '3', version: '1.0.0', kind: 'range', duplicate: false, from: '1.0.0', to: '2.1.0' },
    ]);
  });

  it('counts prerelease versions like Gem::Version', () => {
    expect(ok([record('1', '2.0.0'), record('2', '2.1.0-beta')])[0]).toMatchObject({
      id: '2',
      kind: 'newest',
      from: '2.1.0-beta',
    });
  });

  it.each(['v3', '2. 1', '2.1.0 beta', '-1'])('rejects the unreadable version %j', (version) => {
    expect(
      resolveAppVersionRanges([record('1', '2.0.0'), record('7', version)], 'globalSettings')
    ).toEqual({ status: 'invalid', invalid: ['7'] });
  });

  it('accepts surrounding whitespace like Gem::Version', () => {
    expect(ok([record('1', ' 2.0.0 ')])[0]).toMatchObject({ kind: 'newest', from: '2.0.0' });
    expect(isGemVersion('\t 2.0.0-beta.1 \n')).toBe(true);
    expect(isGemVersion('\t \n')).toBe(true);
    expect(isGemVersion('2.\t0.0')).toBe(false);
  });

  it('only considers entries of the given file', () => {
    expect(
      ok([record('1', '2.0.0'), record('2', '9.0.0', 'voucherHome'), record('3', 'v3', 'other')])
    ).toEqual([{ id: '1', version: '2.0.0', kind: 'newest', duplicate: false, from: '2.0.0' }]);
  });

  it.each(['1.0.0', '2.1.0', '2.5.3', '3.0.0', '4.2.0'])(
    'places app version %s in the range of the variant the Mainserver delivers',
    (appVersion) => {
      const records = [record('1', null), record('2', '2.1.0'), record('3', '3.0.0')];
      const delivered = findStaticContent(records, appVersion)?.id;
      const containing = ok(records).find(({ kind, from, to }) =>
        kind === 'legacy'
          ? compareGemVersions(appVersion, '2.1.0') < 0
          : compareGemVersions(appVersion, from!) >= 0 &&
            (to === undefined || compareGemVersions(appVersion, to) < 0)
      );
      expect(containing?.id).toBe(delivered);
    }
  );
});

describe('minAppVersionEffect', () => {
  it.each([
    [{ from: '3.0.0', to: '4.0.0' }, '4.0.2', 'none'],
    [{ from: '4.0.0', to: '4.0.2' }, '4.0.2', 'none'],
    [{ to: '3.0.0' }, '3.0.0', 'none'],
    [{ from: '4.0.0' }, '4.0.2', 'partial'],
    [{ from: '4.0.0', to: '5.0.0' }, '4.0.2', 'partial'],
    [{}, '4.0.2', 'partial'],
    [{ from: '4.0.2' }, '4.0.2', 'full'],
    [{ from: '2.0.0', to: '3.0.0' }, undefined, 'full'],
  ] as const)('%o with minimum %s is %s', (range, minimum, effect) => {
    expect(minAppVersionEffect(range, minimum)).toBe(effect);
  });
});

it('matches file names case-insensitively like the Mainserver', () => {
  expect(ok([record('1', '2.0.0', 'globalsettings')]).map(({ id }) => id)).toEqual(['1']);
});

describe('resolveFollowerVariant (contract, decision 11)', () => {
  const intro = (id: string, version: string | null) => record(id, version, 'appIntroSlides');
  const leads = [record('1', null), record('2', '4.1.0'), record('3', '5.0.0')];

  it('picks the follower variant with exactly the same range', () => {
    const records = [...leads, intro('11', null), intro('12', '4.1.0'), intro('13', '5.0.0')];
    expect(resolveFollowerVariant(records, 'globalSettings', '2', 'appIntroSlides')).toMatchObject({
      status: 'matched',
      range: { id: '12', from: '4.1.0', to: '5.0.0' },
    });
    expect(resolveFollowerVariant(records, 'globalSettings', '1', 'appIntroSlides')).toMatchObject({
      status: 'matched',
      range: { id: '11', to: '4.1.0' },
    });
    expect(
      resolveFollowerVariant(
        [...leads, intro('13', '5.0')],
        'globalSettings',
        '3',
        'appIntroSlides'
      )
    ).toMatchObject({ status: 'matched', range: { id: '13' } });
  });

  it('opens a single unversioned follower only from the newest lead variant', () => {
    const records = [...leads, intro('11', null)];
    expect(resolveFollowerVariant(records, 'globalSettings', '3', 'appIntroSlides')).toEqual({
      status: 'allVersions',
      range: { id: '11', version: null, kind: 'all', duplicate: false },
    });
    expect(resolveFollowerVariant(records, 'globalSettings', '2', 'appIntroSlides')).toEqual({
      status: 'mismatch',
    });
  });

  it('reports a follower without a matching variant, a missing follower and a foreign lead id', () => {
    const records = [...leads, intro('12', '4.1.0'), intro('14', '4.5.0')];
    expect(resolveFollowerVariant(records, 'globalSettings', '3', 'appIntroSlides')).toEqual({
      status: 'mismatch',
    });
    expect(resolveFollowerVariant(leads, 'globalSettings', '3', 'appIntroSlides')).toEqual({
      status: 'missing',
    });
    expect(resolveFollowerVariant(records, 'globalSettings', '12', 'appIntroSlides')).toEqual({
      status: 'foreignLead',
    });
  });

  it('binds nothing to a duplicate lead variant (review #2181)', () => {
    const records = [...leads, record('4', '5.0.0'), intro('13', '5.0.0')];
    expect(resolveFollowerVariant(records, 'globalSettings', '3', 'appIntroSlides')).toEqual({
      status: 'mismatch',
    });
  });

  it('never picks a duplicate follower variant', () => {
    const records = [...leads, intro('13', '5.0.0'), intro('15', '5.0.0')];
    expect(resolveFollowerVariant(records, 'globalSettings', '3', 'appIntroSlides')).toEqual({
      status: 'mismatch',
    });
  });

  it('refuses unreadable version numbers', () => {
    expect(
      resolveFollowerVariant([...leads, intro('16', 'x y')], 'globalSettings', '3', 'appIntroSlides')
    ).toEqual({ status: 'invalid' });
  });
});
