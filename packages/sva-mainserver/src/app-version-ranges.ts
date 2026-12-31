import type { AppConfigurationRecord } from './app-configuration.js';

// Mirrors RubyGems `Gem::Version`, which the Mainserver uses to pick the variant for an app.
const gemVersionPattern =
  /^[0-9]+(?:\.[0-9a-zA-Z]+)*(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

type Segment = number | string;

const dropTrailingZeros = (segments: Segment[]) => {
  let end = segments.length;
  while (end > 0 && segments[end - 1] === 0) end -= 1;
  return segments.slice(0, end);
};

const canonicalSegments = (version: string): Segment[] => {
  const segments = (
    version
      .trim()
      .replace(/-/g, '.pre.')
      .match(/[0-9]+|[a-z]+/gi) ?? []
  ).map((segment): Segment => (/^\d+$/.test(segment) ? Number(segment) : segment));
  const firstString = segments.findIndex((segment) => typeof segment === 'string');
  const split = firstString === -1 ? segments.length : firstString;
  return [
    ...dropTrailingZeros(segments.slice(0, split)),
    ...dropTrailingZeros(segments.slice(split)),
  ];
};

const compareSegments = (left: Segment, right: Segment) => {
  if (typeof left !== typeof right) return typeof left === 'string' ? -1 : 1;
  if (left === right) return 0;
  return left < right ? -1 : 1;
};

export const isGemVersion = (version: string): boolean => {
  const trimmedVersion = version.trim();
  return trimmedVersion === '' || gemVersionPattern.test(trimmedVersion);
};

export const compareGemVersions = (left: string, right: string): -1 | 0 | 1 => {
  const lhs = canonicalSegments(left);
  const rhs = canonicalSegments(right);
  for (let index = 0; index < Math.max(lhs.length, rhs.length); index += 1) {
    const order = compareSegments(lhs[index] ?? 0, rhs[index] ?? 0);
    if (order !== 0) return order;
  }
  return 0;
};

export type AppVersionRange = {
  id: string;
  version: string | null;
  kind: 'newest' | 'range' | 'legacy' | 'all';
  duplicate: boolean;
  from?: string;
  to?: string;
};
export type AppVersionRanges =
  { status: 'ok'; ranges: AppVersionRange[] } | { status: 'invalid'; invalid: string[] };

// Unversioned variants serve every app below the lowest version, or every app without one.
const unversionedRanges = (records: AppConfigurationRecord[], lowest: string | undefined) =>
  records.map(
    ({ id }): AppVersionRange => ({
      id,
      version: null,
      kind: lowest === undefined ? 'all' : 'legacy',
      duplicate: records.length > 1,
      ...(lowest !== undefined && { to: lowest }),
    })
  );

/** Names each variant of one file by the app versions the Mainserver delivers it to. Newest first. */
export const resolveAppVersionRanges = (
  records: readonly AppConfigurationRecord[],
  name: string
): AppVersionRanges => {
  // The Mainserver matches names case-insensitively.
  const entries = records.filter((entry) => entry.name.toLowerCase() === name.toLowerCase());
  const invalid = entries
    .filter((entry) => entry.version !== null && !isGemVersion(entry.version))
    .map((entry) => entry.id);
  if (invalid.length) return { status: 'invalid', invalid };

  const versioned = entries
    .filter(
      (entry): entry is AppConfigurationRecord & { version: string } => entry.version !== null
    )
    .map((entry) => ({ ...entry, version: entry.version.trim() }))
    .sort((left, right) => compareGemVersions(right.version, left.version));
  const ranges = versioned.map(({ id, version }, index): AppVersionRange => {
    const equal = (other: { version: string }) => compareGemVersions(other.version, version) === 0;
    const next = versioned
      .slice(0, index)
      .reverse()
      .find((other) => !equal(other));
    return {
      id,
      version,
      kind: next ? 'range' : 'newest',
      duplicate: versioned.filter(equal).length > 1,
      from: version,
      ...(next && { to: next.version }),
    };
  });
  return {
    status: 'ok',
    ranges: [
      ...ranges,
      ...unversionedRanges(
        entries.filter((entry) => entry.version === null),
        versioned[versioned.length - 1]?.version
      ),
    ],
  };
};

/**
 * How far a field with a minimum app version takes effect in a variant (module contract,
 * decision 7): `none` when the range ends at or below it, `partial` when it starts below it,
 * otherwise `full`.
 */
export const minAppVersionEffect = (
  range: Pick<AppVersionRange, 'from' | 'to'>,
  minAppVersion: string | undefined
): 'none' | 'partial' | 'full' => {
  if (minAppVersion === undefined) return 'full';
  if (range.to !== undefined && compareGemVersions(range.to, minAppVersion) <= 0) return 'none';
  return range.from === undefined || compareGemVersions(range.from, minAppVersion) < 0
    ? 'partial'
    : 'full';
};

/** The single newest variant of a file, unless several share the newest version. */
export const newestAppVersionRange = (ranges: readonly AppVersionRange[]) => {
  const [newest, ...tied] = ranges.filter((range) => range.kind === 'newest' || range.kind === 'all');
  return newest && tied.length === 0 && !newest.duplicate ? newest : undefined;
};

const sameBound = (left: string | undefined, right: string | undefined) =>
  left === undefined || right === undefined
    ? left === right
    : compareGemVersions(left, right) === 0;

export type FollowerVariant =
  | { status: 'matched' | 'allVersions'; range: AppVersionRange }
  | { status: 'mismatch' | 'missing' | 'invalid' | 'foreignLead' };

/**
 * The variant of a follow document for the chosen variant of the lead document (contract,
 * decision 11): the versioned variant with exactly the same range. A single unversioned variant
 * serves every app and is editable only from the newest lead variant („Gilt für alle
 * App-Versionen.“). Never another variant or a duplicate (#2180).
 */
export const resolveFollowerVariant = (
  records: readonly AppConfigurationRecord[],
  lead: string,
  leadId: string,
  follower: string
): FollowerVariant => {
  const leads = resolveAppVersionRanges(records, lead);
  const followers = resolveAppVersionRanges(records, follower);
  if (leads.status === 'invalid' || followers.status === 'invalid') return { status: 'invalid' };
  const range = leads.ranges.find(({ id }) => id === leadId);
  if (!range) return { status: 'foreignLead' };
  if (followers.ranges.length === 0) return { status: 'missing' };
  // A duplicate lead variant has no unambiguous range: nothing is bound to it.
  if (range.duplicate) return { status: 'mismatch' };
  const [only] = followers.ranges;
  if (followers.ranges.length === 1 && only?.kind === 'all')
    return range === newestAppVersionRange(leads.ranges)
      ? { status: 'allVersions', range: only }
      : { status: 'mismatch' };
  const matched = followers.ranges.find(
    (candidate) =>
      candidate.kind !== 'all' && sameBound(candidate.from, range.from) && sameBound(candidate.to, range.to)
  );
  return matched && !matched.duplicate ? { status: 'matched', range: matched } : { status: 'mismatch' };
};
