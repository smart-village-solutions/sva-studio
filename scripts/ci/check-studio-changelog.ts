import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import {
  compareStudioChangelogEntriesDescending,
  parseStudioChangelogEntryDocument,
  parseStudioChangelogEntryPathPrNumber,
  STUDIO_CHANGELOG_ENTRY_LIMIT,
  STUDIO_CHANGELOG_ENTRY_PATTERN,
  type StudioChangelogEntry,
} from '../../apps/sva-studio-react/src/lib/studio-changelog.shared.ts';
import { comparePluginSemanticVersions, isPluginSemanticVersion } from '../../packages/plugin-sdk/src/plugin-platform/version-range.ts';
import { isPluginRuntimePath, listPluginManifestsAt, readGitPluginManifest, readGitPluginPackage } from './generate-studio-changelog-artifact.ts';
import { resolveChangedFiles } from './pr-scope.ts';
import {
  listStudioChangelogEntryFiles,
  resolveStudioChangelogWorkspaceRoot,
} from './studio-changelog-entry-files.ts';

type PullRequestValidationResult = {
  entryPath: string;
  entry: StudioChangelogEntry;
};

type PullRequestValidationInput = {
  changedFiles: readonly string[];
  expectedPrNumber: number;
  fileExists?: (filePath: string) => boolean;
  readFile: (filePath: string) => string;
};

type RepositoryValidationInput = {
  entryFiles: readonly string[];
  readFile: (filePath: string) => string;
};

type CliOptions = {
  mode: 'pr' | 'repo';
  base: string;
  head: string;
  prNumber: number | null;
};

const parseCliOptions = (args: readonly string[]): CliOptions => {
  let mode: 'pr' | 'repo' = 'repo';
  let base = 'origin/main';
  let head = 'HEAD';
  let prNumber: number | null = null;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === '--mode') {
      const value = args[index + 1];
      if (value !== 'pr' && value !== 'repo') {
        throw new Error('Ungültiger Wert für --mode. Erlaubt sind pr oder repo.');
      }
      mode = value;
      index += 1;
      continue;
    }

    if (argument === '--base') {
      const value = args[index + 1];
      if (!value) {
        throw new Error('Fehlender Wert für --base');
      }
      base = value;
      index += 1;
      continue;
    }

    if (argument === '--head') {
      const value = args[index + 1];
      if (!value) {
        throw new Error('Fehlender Wert für --head');
      }
      head = value;
      index += 1;
      continue;
    }

    if (argument === '--pr-number') {
      const value = Number(args[index + 1]);
      if (!Number.isInteger(value) || value <= 0) {
        throw new Error('Fehlender oder ungültiger Wert für --pr-number');
      }
      prNumber = value;
      index += 1;
    }
  }

  return { mode, base, head, prNumber };
};

export const validateStudioChangelogPullRequest = ({
  changedFiles,
  expectedPrNumber,
  fileExists = () => true,
  readFile,
}: PullRequestValidationInput): PullRequestValidationResult | null => {
  const entryFiles = [...new Set(changedFiles.filter((filePath) =>
    STUDIO_CHANGELOG_ENTRY_PATTERN.test(filePath) && fileExists(filePath)))];
  const expectedEntryPath = `docs/changelog/entries/pr-${expectedPrNumber}.json`;

  if (entryFiles.length === 0) {
    return null;
  }

  for (const entryPath of entryFiles) {
    const fileNamePrNumber = parseStudioChangelogEntryPathPrNumber(entryPath);
    if (entryPath !== expectedEntryPath && fileNamePrNumber >= expectedPrNumber) {
      throw new Error(
        `Zusätzliche Studio-Changelog-Dateien müssen ältere PRs betreffen. ${entryPath} ist nicht älter als PR ${expectedPrNumber}.`
      );
    }
    const entry = parseStudioChangelogEntryDocument(entryPath, readFile(entryPath));
    if (entry.prNumber !== fileNamePrNumber) {
      throw new Error(`Dateiname ${entryPath} und JSON-prNumber ${entry.prNumber} stimmen nicht überein.`);
    }
  }

  if (!entryFiles.includes(expectedEntryPath)) return null;

  const entry = parseStudioChangelogEntryDocument(expectedEntryPath, readFile(expectedEntryPath));
  if (entry.prNumber !== expectedPrNumber) {
    throw new Error(
      `Datei ${expectedEntryPath} enthält prNumber ${entry.prNumber}, erwartet war ${expectedPrNumber}.`
    );
  }

  return { entryPath: expectedEntryPath, entry };
};

const normalizeStudioChangelogRepositoryEntries = ({
  entryFiles,
  readFile,
}: RepositoryValidationInput): StudioChangelogEntry[] =>
  [...entryFiles].map((entryPath) => {
    const expectedPrNumber = parseStudioChangelogEntryPathPrNumber(entryPath);
    const entry = parseStudioChangelogEntryDocument(entryPath, readFile(entryPath));
    if (entry.prNumber !== expectedPrNumber) {
      throw new Error(`Dateiname ${entryPath} und JSON-prNumber ${entry.prNumber} stimmen nicht überein.`);
    }

    return entry;
  });

export const collectStudioChangelogEntries = ({
  entryFiles,
  readFile,
}: RepositoryValidationInput): StudioChangelogEntry[] => {
  return normalizeStudioChangelogRepositoryEntries({
    entryFiles,
    readFile,
  })
    .sort(compareStudioChangelogEntriesDescending)
    .slice(0, STUDIO_CHANGELOG_ENTRY_LIMIT);
};

export const validateStudioChangelogRepository = (input: RepositoryValidationInput): StudioChangelogEntry[] => {
  const allEntries = normalizeStudioChangelogRepositoryEntries(input);
  const seenPrNumbers = new Set<number>();

  for (const entry of allEntries) {
    if (seenPrNumbers.has(entry.prNumber)) {
      throw new Error(`Doppelter Studio-Changelog-Eintrag für PR ${entry.prNumber}.`);
    }
    seenPrNumbers.add(entry.prNumber);
  }

  return allEntries.sort(compareStudioChangelogEntriesDescending).slice(0, STUDIO_CHANGELOG_ENTRY_LIMIT);
};

const git = (args: readonly string[]): string =>
  execFileSync('git', [...args], { encoding: 'utf8' }).trim();

const manifestVersionChanged = (
  base: ReturnType<typeof readGitPluginManifest> | undefined,
  head: ReturnType<typeof readGitPluginManifest>
): boolean => base === undefined || base.version !== head.version;

const pluginManifestPath = 'plugin.manifest.json';

const comparablePluginManifest = (manifest: ReturnType<typeof readGitPluginManifest>, baseline: boolean) => {
  const { version: _version, status, ...other } = manifest;
  return { ...other, ...(!baseline ? { status } : {}) };
};

const readGitJson = <T>(commit: string, filePath: string): T =>
  JSON.parse(git(['show', `${commit}:${filePath}`])) as T;

export const validateWorkspacePluginReleaseChanges = (
  base: string,
  head: string,
  changedFiles: readonly string[],
  notes: StudioChangelogEntry['plugins'],
  repositoryRoot = process.cwd()
): void => {
  const currentPaths = listPluginManifestsAt(repositoryRoot, head);
  const previousPaths = new Set(listPluginManifestsAt(repositoryRoot, base));
  const documented = new Set(Object.keys(notes ?? {}));
  for (const filePath of currentPaths) {
    const directory = dirname(filePath);
    const files = changedFiles.filter((file) => file.startsWith(`${directory}/`));
    const manifest = readGitPluginManifest(repositoryRoot, head, filePath);
    const hasNotes = documented.delete(manifest.pluginId);
    if (files.length === 0 && !hasNotes) continue;
    const previous = previousPaths.has(filePath) ? readGitPluginManifest(repositoryRoot, base, filePath) : undefined;
    const packagePath = `${directory}/package.json`;
    const currentPackage = readGitPluginPackage(repositoryRoot, head, packagePath);
    if (!isPluginSemanticVersion(manifest.version) || currentPackage.version !== manifest.version) {
      throw new Error(`Plugin-Version des Manifests und des Pakets stimmen nicht überein: ${manifest.pluginId}.`);
    }
    const changedVersion = manifestVersionChanged(previous, manifest);
    if (changedVersion && previous && comparePluginSemanticVersions(manifest.version, previous.version) <= 0) {
      throw new Error(`Die Plugin-Version muss steigen: ${manifest.pluginId}.`);
    }
    const changedRuntime = !previous ||
      JSON.stringify(comparablePluginManifest(previous, previous.status === undefined)) !==
      JSON.stringify(comparablePluginManifest(manifest, previous.status === undefined)) ||
      files.some((file) => isPluginRuntimePath(file.slice(directory.length + 1))) ||
      (files.includes(packagePath) &&
        JSON.stringify(readGitPluginPackage(repositoryRoot, base, packagePath).runtime) !== JSON.stringify(currentPackage.runtime));
    // Initial previews may be prepared without publishing a release. Every later version
    // change, including in a preview, must already have notes for its intended version.
    if (!previous && manifest.status === 'in-development' && !hasNotes) continue;
    if (changedRuntime && !changedVersion) {
      throw new Error(`Änderung an ${directory}/${pluginManifestPath} oder auslieferungsrelevanten Dateien erfordert einen Versionssprung.`);
    }
    if (changedVersion !== hasNotes || (hasNotes && notes?.[manifest.pluginId]?.version !== manifest.version)) {
      throw new Error(`PR-Changelog und neue Version müssen für ${manifest.pluginId}@${manifest.version} zusammen vorliegen.`);
    }
    if (changedVersion && git(['-C', repositoryRoot, 'tag', '--list', `plugin-${manifest.pluginId}-v${manifest.version}`])) {
      throw new Error(`Plugin-Version ${manifest.pluginId}@${manifest.version} wurde bereits veröffentlicht.`);
    }
  }
  if (documented.size) {
    throw new Error(`Unbekannte Workspace-Plugins im Changelog: ${[...documented].join(', ')}.`);
  }
};

type ExternalPluginEntry = {
  pluginId: string;
  sourceRef: string;
  sourceType: string;
  distribution: 'studio' | 'ssf';
  releaseRepository?: string;
  releaseEvidence?: { version: string; tag: string; artifact: string; asset: string; commit: string; runId: string };
};

const appRoot = 'apps/sva-studio-react';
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

export const validateExternalEvidence = (
  entry: ReturnType<typeof readExternalEntries>[number],
  gh: (args: readonly string[]) => string = (args) =>
    execFileSync('gh', [...args], { encoding: 'utf8', timeout: 60_000 })
): void => {
  const { releaseEvidence: evidence, releaseRepository: repository, pin, pluginId } = entry;
  if (!repository || !/^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/u.test(repository) ||
      !evidence || !isPluginSemanticVersion(evidence.version) || !/^[1-9][0-9]*$/u.test(evidence.runId) || !/^[a-f0-9]{40}$/u.test(evidence.commit) ||
      !/^[A-Za-z0-9][A-Za-z0-9._+-]*$/u.test(evidence.tag) ||
      !/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(evidence.artifact) ||
      !/^[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$/u.test(evidence.asset) ||
      pin !== `https://github.com/${repository}/releases/download/${evidence.tag}/${evidence.asset}`) {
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

const readEntryFile = (filePath: string): string => readFileSync(filePath, 'utf8');

export const runStudioChangelogCheck = (args: readonly string[]): number => {
  const options = parseCliOptions(args);

  if (options.mode === 'pr') {
    if (options.prNumber === null) {
      throw new Error('PR-Modus erfordert --pr-number <Nummer>.');
    }

    const base = git(['merge-base', options.base, options.head]);
    const changedFiles = resolveChangedFiles(base, options.head);
    const result = validateStudioChangelogPullRequest({
      changedFiles,
      expectedPrNumber: options.prNumber,
      fileExists: existsSync,
      readFile: readEntryFile,
    });

    if (changedFiles.some((file) => file.startsWith('packages/plugin-') || STUDIO_CHANGELOG_ENTRY_PATTERN.test(file))) {
      validateWorkspacePluginReleaseChanges(base, options.head, changedFiles, result?.entry.plugins);
    }
    const externalProfiles = changedFiles.some((file) =>
      [`${appRoot}/plugin-catalog.json`, `${appRoot}/package.json`, 'pnpm-lock.yaml'].includes(file)
    ) ? validateExternalPluginUpdates(base, options.head) : [];
    console.log(
      JSON.stringify(
        {
          mode: 'pr',
          externalProfiles,
          validatedEntry: result?.entryPath ?? null,
          prNumber: result?.entry.prNumber ?? null,
        },
        null,
        2
      )
    );
    return 0;
  }

  const entries = validateStudioChangelogRepository({
    entryFiles: listStudioChangelogEntryFiles(resolveStudioChangelogWorkspaceRoot()),
    readFile: readEntryFile,
  });

  console.log(
    JSON.stringify(
      {
        mode: 'repo',
        validatedEntries: entries.length,
      },
      null,
      2
    )
  );
  return 0;
};

if (import.meta.url === new URL(process.argv[1]!, 'file://').href) {
  process.exit(runStudioChangelogCheck(process.argv.slice(2)));
}
