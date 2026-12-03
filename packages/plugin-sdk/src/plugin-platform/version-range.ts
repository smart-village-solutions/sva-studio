// SemVer 2.0.0, including prerelease identifiers and build metadata.
const semanticVersionPattern =
  /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u;

export const isPluginSemanticVersion = (value: unknown): value is string =>
  typeof value === 'string' && value === value.trim() && semanticVersionPattern.test(value);

const compareVersionIdentifier = (left: string, right: string): number => {
  if (left === right) return 0;
  const leftNumeric = /^\d+$/u.test(left);
  const rightNumeric = /^\d+$/u.test(right);
  if (leftNumeric && rightNumeric) return left.length - right.length || (left < right ? -1 : 1);
  if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
  return left < right ? -1 : 1;
};

// Both inputs have already passed the SemVer validator. Build metadata does not affect precedence.
export const comparePluginSemanticVersions = (left: string, right: string): number => {
  const split = (version: string): [string, string | undefined] => {
    const coreAndPrerelease = version.split('+', 1)[0]!;
    const start = coreAndPrerelease.indexOf('-');
    return start === -1
      ? [coreAndPrerelease, undefined]
      : [coreAndPrerelease.slice(0, start), coreAndPrerelease.slice(start + 1)];
  };
  const [leftCore, leftPrerelease] = split(left);
  const [rightCore, rightPrerelease] = split(right);
  const leftCoreParts = leftCore.split('.');
  const rightCoreParts = rightCore.split('.');
  for (let index = 0; index < 3; index += 1) {
    const comparison = compareVersionIdentifier(leftCoreParts[index]!, rightCoreParts[index]!);
    if (comparison !== 0) return comparison;
  }
  if (leftPrerelease === undefined || rightPrerelease === undefined) {
    return Number(leftPrerelease === undefined) - Number(rightPrerelease === undefined);
  }
  const leftIdentifiers = leftPrerelease.split('.');
  const rightIdentifiers = rightPrerelease.split('.');
  for (const [index, identifier] of leftIdentifiers.entries()) {
    const other = rightIdentifiers[index];
    if (other === undefined) return 1;
    const comparison = compareVersionIdentifier(identifier, other);
    if (comparison !== 0) return comparison;
  }
  return leftIdentifiers.length - rightIdentifiers.length;
};

const parseVersion = (
  rawVersion: string
): { readonly major: number; readonly minor: number; readonly patch: number } | undefined => {
  const match = rawVersion.trim().match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) {
    return undefined;
  }

  return {
    major: Number.parseInt(match[1] ?? '', 10),
    minor: Number.parseInt(match[2] ?? '', 10),
    patch: Number.parseInt(match[3] ?? '', 10),
  };
};

const compareVersions = (
  left: { readonly major: number; readonly minor: number; readonly patch: number },
  right: { readonly major: number; readonly minor: number; readonly patch: number }
): number => {
  if (left.major !== right.major) {
    return left.major - right.major;
  }
  if (left.minor !== right.minor) {
    return left.minor - right.minor;
  }

  return left.patch - right.patch;
};

export const satisfiesVersionRange = (version: string, range: string): boolean => {
  const normalizedRange = range.trim();
  if (normalizedRange === '*') {
    return true;
  }

  const parsedVersion = parseVersion(version);
  if (!parsedVersion) {
    return false;
  }

  if (normalizedRange.startsWith('^')) {
    const baseVersion = parseVersion(normalizedRange.slice(1));
    if (!baseVersion) {
      return false;
    }
    if (compareVersions(parsedVersion, baseVersion) < 0) {
      return false;
    }

    if (baseVersion.major > 0) {
      return parsedVersion.major === baseVersion.major;
    }
    if (baseVersion.minor > 0) {
      return parsedVersion.major === 0 && parsedVersion.minor === baseVersion.minor;
    }

    return (
      parsedVersion.major === 0 &&
      parsedVersion.minor === 0 &&
      parsedVersion.patch === baseVersion.patch
    );
  }

  const exactVersion = parseVersion(normalizedRange);
  return exactVersion ? compareVersions(parsedVersion, exactVersion) === 0 : false;
};
