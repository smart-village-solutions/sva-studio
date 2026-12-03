import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { isPluginSemanticVersion } from '../../packages/plugin-sdk/src/plugin-platform/version-range.ts';

const git = (args: readonly string[]): string =>
  execFileSync('git', [...args], { encoding: 'utf8' }).trim();

const readGitJson = <T>(commit: string, filePath: string): T =>
  JSON.parse(git(['show', `${commit}:${filePath}`])) as T;

type ExternalPluginEntry = {
  pluginId: string;
  sourceRef: string;
  sourceType: string;
  distribution: 'studio' | 'ssf';
  releaseRepository?: string;
  releaseEvidence?: { version: string; tag: string; artifact: string; asset: string; commit: string; runId: string };
};

const appRoot = 'apps/sva-studio-react';
export const externalPluginCatalogInputs = [
  `${appRoot}/plugin-catalog.json`,
  `${appRoot}/package.json`,
  'pnpm-lock.yaml',
];
const readExternalEntries = (commit: string) => {
  const catalog = readGitJson<ExternalPluginEntry[]>(commit, `${appRoot}/plugin-catalog.json`);
  const { dependencies } = readGitJson<{ dependencies: Record<string, string> }>(commit, `${appRoot}/package.json`);
  const lockfile = git(['show', `${commit}:pnpm-lock.yaml`]).split('\n');
  return catalog.filter((entry) => entry.sourceType === 'installed-distribution')
    .map(({ pluginId, sourceRef, distribution, releaseRepository, releaseEvidence }) => {
      const pin = dependencies[sourceRef];
      const key = lockfile.indexOf(`  '${sourceRef}@${pin}':`);
      const integrity = key < 0 ? undefined : lockfile[key + 1]?.match(/integrity: (sha512-[A-Za-z0-9+/=]+)[,}]/u)?.[1];
      return { pluginId, sourceRef, distribution, releaseRepository, releaseEvidence, pin, integrity };
    });
};

const isValidReleaseEvidence = (
  repository: string,
  evidence: NonNullable<ExternalPluginEntry['releaseEvidence']>
): boolean =>
  /^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/u.test(repository) &&
  isPluginSemanticVersion(evidence.version) &&
  /^[1-9][0-9]*$/u.test(evidence.runId) &&
  /^[a-f0-9]{40}$/u.test(evidence.commit) &&
  /^[A-Za-z0-9][A-Za-z0-9._+-]*$/u.test(evidence.tag) &&
  /^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(evidence.artifact) &&
  /^[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$/u.test(evidence.asset);

export const validateExternalEvidence = (
  entry: ReturnType<typeof readExternalEntries>[number],
  gh: (args: readonly string[]) => string = (args) =>
    execFileSync('gh', [...args], { encoding: 'utf8', timeout: 60_000 })
): void => {
  const { releaseEvidence: evidence, releaseRepository: repository, pin, pluginId } = entry;
  if (!repository || !evidence || !isValidReleaseEvidence(repository, evidence)) {
    throw new Error(`Externer Paket-Pin oder Prüfnachweis fehlt für ${pluginId}.`);
  }
  if (pin !== `https://github.com/${repository}/releases/download/${evidence.tag}/${evidence.asset}`) {
    throw new Error(`Externer Paket-Pin oder Prüfnachweis fehlt für ${pluginId}.`);
  }
  const run = JSON.parse(gh(['api', `repos/${repository}/actions/runs/${evidence.runId}`])) as {
    conclusion?: string; head_sha?: string;
  };
  if (run.conclusion !== 'success' || run.head_sha !== evidence.commit) {
    throw new Error(`Plugin-QS-Lauf passt nicht zum Paket: ${pluginId}.`);
  }
  const release = JSON.parse(gh(['api', `repos/${repository}/releases/tags/${encodeURIComponent(evidence.tag)}`])) as {
    draft?: boolean; body?: string; assets?: { name: string; digest: string }[];
  };
  const expectedDigest = release.assets?.find((asset) => asset.name === evidence.asset)?.digest;
  if (release.draft !== false || !release.body?.trim() || !expectedDigest) {
    throw new Error(`Veröffentlichtes Paket oder Release Notes fehlen für ${pluginId}.`);
  }
  const directory = mkdtempSync(join(tmpdir(), 'studio-plugin-evidence-'));
  try {
    gh(['run', 'download', evidence.runId, '--repo', repository, '--name', evidence.artifact, '--dir', directory]);
    const artifact = readFileSync(join(directory, evidence.asset));
    const digest = `sha256:${createHash('sha256').update(artifact).digest('hex')}`;
    const integrity = `sha512-${createHash('sha512').update(artifact).digest('base64')}`;
    if (digest !== expectedDigest || integrity !== entry.integrity) {
      throw new Error(`Paket, QS-Artefakt und Lockdatei stimmen für ${pluginId} nicht überein.`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

export const validateExternalPluginUpdates = (
  base: string,
  head: string,
  verify = validateExternalEvidence
): readonly ('studio' | 'ssf')[] => {
  const previous = new Map(readExternalEntries(base).map((entry) => [entry.pluginId, entry]));
  const changedProfiles = new Set<'studio' | 'ssf'>();
  for (const entry of readExternalEntries(head)) {
    if (JSON.stringify(previous.get(entry.pluginId)) === JSON.stringify(entry)) continue;
    verify(entry);
    changedProfiles.add(entry.distribution);
  }
  return [...changedProfiles];
};
