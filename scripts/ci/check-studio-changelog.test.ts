import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  collectStudioChangelogEntries,
  validateStudioChangelogPullRequest,
  validateStudioChangelogRepository,
} from './check-studio-changelog.ts';

import { validateExternalEvidence } from './check-external-plugin-release.ts';

describe('check-studio-changelog', () => {
  it('requires an external package to match its successful quality run, release and lockfile', () => {
    const archive = Buffer.from('archive used by Studio');
    const sha = 'a'.repeat(40);
    const integrity = `sha512-${createHash('sha512').update(archive).digest('base64')}`;
    const digest = `sha256:${createHash('sha256').update(archive).digest('hex')}`;
    const input = {
      pluginId: 'application-workspace',
      sourceRef: '@sva/plugin-application-workspace',
      distribution: 'studio' as const,
      releaseRepository: 'example/plugin',
      pin: 'https://github.com/example/plugin/releases/download/v1.0.0/plugin.tgz',
      integrity,
      releaseEvidence: { version: '1.0.0', tag: 'v1.0.0', artifact: 'package', asset: 'plugin.tgz', commit: sha, runId: '123' },
    };
    const gh = (args: readonly string[]): string => {
      if (args.includes('download')) {
        const directory = args[args.indexOf('--dir') + 1]!;
        writeFileSync(join(directory, 'plugin.tgz'), archive);
        return '';
      }
      return args.at(-1)?.includes('/actions/runs/')
        ? JSON.stringify({ conclusion: 'success', head_sha: sha })
        : JSON.stringify({ draft: false, body: 'Externe Änderungen', assets: [{ name: 'plugin.tgz', digest }] });
    };
    expect(() => validateExternalEvidence(input, gh)).not.toThrow();
    expect(() => validateExternalEvidence({ ...input, integrity: 'sha512-wrong' }, gh)).toThrow(/Lockdatei/u);
    expect(() => validateExternalEvidence({ ...input, releaseEvidence: undefined }, gh)).toThrow(/Prüfnachweis fehlt/u);
    expect(() => validateExternalEvidence({ ...input, releaseEvidence: { ...input.releaseEvidence, commit: 'b'.repeat(40) } }, gh))
      .toThrow(/QS-Lauf passt nicht/u);
  });

  it('accepts a pull request with the current pr entry', () => {
    const changedFiles = [
      'docs/changelog/entries/pr-412.json',
      'apps/sva-studio-react/src/routes/-home-page.tsx',
    ];

    const result = validateStudioChangelogPullRequest({
      changedFiles,
      expectedPrNumber: 412,
      readFile: (filePath) => {
        if (filePath === 'docs/changelog/entries/pr-412.json') {
          return JSON.stringify({
            prNumber: 412,
            body: 'Allgemeine Verbesserungen\n\n- Stabilere Speicherung',
          });
        }

        throw new Error(`unexpected file read: ${filePath}`);
      },
    });

    expect(result).toEqual({
      entryPath: 'docs/changelog/entries/pr-412.json',
      entry: {
        prNumber: 412,
        body: 'Allgemeine Verbesserungen\n\n- Stabilere Speicherung',
      },
    });
  });

  it('accepts a pull request that also updates older changelog entries', () => {
    const changedFiles = [
      'docs/changelog/entries/pr-410.json',
      'docs/changelog/entries/pr-412.json',
      'apps/sva-studio-react/src/routes/-home-page.tsx',
    ];

    const result = validateStudioChangelogPullRequest({
      changedFiles,
      expectedPrNumber: 412,
      readFile: (filePath) => {
        if (filePath === 'docs/changelog/entries/pr-410.json') {
          return JSON.stringify({
            prNumber: 410,
            body: 'Praezisierter Alttext',
          });
        }

        if (filePath === 'docs/changelog/entries/pr-412.json') {
          return JSON.stringify({
            prNumber: 412,
            body: 'Neuer Nutzertext fuer diesen PR',
          });
        }

        throw new Error(`unexpected file read: ${filePath}`);
      },
    });

    expect(result).toEqual({
      entryPath: 'docs/changelog/entries/pr-412.json',
      entry: {
        prNumber: 412,
        body: 'Neuer Nutzertext fuer diesen PR',
      },
    });
  });

  it('accepts pull requests without a changelog entry', () => {
    expect(validateStudioChangelogPullRequest({
      changedFiles: ['apps/sva-studio-react/src/routes/-home-page.tsx'],
      expectedPrNumber: 412,
      readFile: () => { throw new Error('should not read files'); },
    })).toBeNull();
  });

  it('accepts a correction to an older changelog entry without a current entry', () => {
    expect(validateStudioChangelogPullRequest({
      changedFiles: ['docs/changelog/entries/pr-410.json'],
      expectedPrNumber: 412,
      readFile: () => JSON.stringify({ prNumber: 410, body: 'Korrigierter Nutzertext' }),
    })).toBeNull();
  });

  it('allows removal of an older technical entry while validating the current entry', () => {
    expect(validateStudioChangelogPullRequest({
      changedFiles: [
        'docs/changelog/entries/pr-410.json',
        'docs/changelog/entries/pr-412.json',
      ],
      expectedPrNumber: 412,
      fileExists: (filePath) => filePath !== 'docs/changelog/entries/pr-410.json',
      readFile: (filePath) => {
        if (filePath !== 'docs/changelog/entries/pr-412.json') {
          throw new Error(`unexpected file read: ${filePath}`);
        }
        return JSON.stringify({ prNumber: 412, body: 'Neuer Nutzertext' });
      },
    })).toEqual({
      entryPath: 'docs/changelog/entries/pr-412.json',
      entry: { prNumber: 412, body: 'Neuer Nutzertext' },
    });
  });

  it('validates an older entry even when the current PR has no entry', () => {
    expect(() => validateStudioChangelogPullRequest({
      changedFiles: ['docs/changelog/entries/pr-410.json'],
      expectedPrNumber: 412,
      readFile: () => JSON.stringify({ prNumber: 411, body: 'Falsche Nummer' }),
    })).toThrow(/stimmen nicht überein/u);
  });

  it('rejects additional changelog files for newer prs', () => {
    expect(() =>
      validateStudioChangelogPullRequest({
        changedFiles: [
          'docs/changelog/entries/pr-412.json',
          'docs/changelog/entries/pr-999999.json',
        ],
        expectedPrNumber: 412,
        readFile: (filePath) =>
          JSON.stringify({
            prNumber: Number(filePath.match(/pr-(\d+)\.json$/u)?.[1]),
            body: 'Allgemeine Verbesserungen',
          }),
      })
    ).toThrow(/ältere PRs/u);
  });

  it('rejects entries with an empty body', () => {
    expect(() =>
      validateStudioChangelogPullRequest({
        changedFiles: ['docs/changelog/entries/pr-412.json'],
        expectedPrNumber: 412,
        readFile: () =>
          JSON.stringify({
            prNumber: 412,
            body: '   ',
          }),
      })
    ).toThrow(/body.*nicht leer/);
  });

  it('rejects entries whose file name does not match the pr number', () => {
    expect(() =>
      validateStudioChangelogPullRequest({
        changedFiles: ['docs/changelog/entries/pr-412.json'],
        expectedPrNumber: 412,
        readFile: () =>
          JSON.stringify({
            prNumber: 999,
            body: 'Allgemeine Verbesserungen',
          }),
      })
    ).toThrow(/Dateiname/);
  });

  it('rejects older changelog entries whose file name and json pr number differ', () => {
    expect(() =>
      validateStudioChangelogPullRequest({
        changedFiles: [
          'docs/changelog/entries/pr-410.json',
          'docs/changelog/entries/pr-412.json',
        ],
        expectedPrNumber: 412,
        readFile: (filePath) =>
          JSON.stringify({
            prNumber: filePath.endsWith('pr-410.json') ? 999 : 412,
            body: 'Allgemeine Verbesserungen',
          }),
      })
    ).toThrow(/stimmen nicht überein/u);
  });

  it('collects repository entries sorted by descending pr number', () => {
    const result = collectStudioChangelogEntries({
      entryFiles: [
        'docs/changelog/entries/pr-2.json',
        'docs/changelog/entries/pr-1.json',
      ],
      readFile: (filePath) =>
        JSON.stringify({
          prNumber: filePath.endsWith('pr-2.json') ? 2 : 1,
          body: `Eintrag fuer ${filePath}`,
        }),
    });

    expect(result).toEqual([
      {
        prNumber: 2,
        body: 'Eintrag fuer docs/changelog/entries/pr-2.json',
      },
      {
        prNumber: 1,
        body: 'Eintrag fuer docs/changelog/entries/pr-1.json',
      },
    ]);
  });

  it('limits collected repository entries to the newest 20 items', () => {
    const entryFiles = Array.from({ length: 25 }, (_, index) => `docs/changelog/entries/pr-${index + 1}.json`);

    const result = collectStudioChangelogEntries({
      entryFiles,
      readFile: (filePath) => {
        const prNumber = Number(filePath.match(/pr-(\d+)\.json$/u)?.[1]);
        return JSON.stringify({ prNumber, body: `Eintrag ${prNumber}` });
      },
    });

    expect(result).toHaveLength(20);
    expect(result[0]?.prNumber).toBe(25);
    expect(result.at(-1)?.prNumber).toBe(6);
  });

  it('rejects repository entries with duplicate pr numbers', () => {
    expect(() =>
      validateStudioChangelogRepository({
        entryFiles: [
          'docs/changelog/entries/pr-1.json',
          'docs/changelog/entries/pr-1.json',
        ],
        readFile: () =>
          JSON.stringify({
            prNumber: 1,
            body: 'Allgemeine Verbesserungen',
          }),
      })
    ).toThrow(/Doppelter/);
  });

  it('rejects raw html in closing or self-closing tags', () => {
    expect(() =>
      validateStudioChangelogPullRequest({
        changedFiles: ['docs/changelog/entries/pr-412.json'],
        expectedPrNumber: 412,
        readFile: () =>
          JSON.stringify({
            prNumber: 412,
            body: 'Hinweis mit </p> und <br/>',
          }),
      })
    ).toThrow(/rohes HTML/);
  });

  it('sorts repository entries only by descending pr number', () => {
    const result = collectStudioChangelogEntries({
      entryFiles: [
        'docs/changelog/entries/pr-1.json',
        'docs/changelog/entries/pr-2.json',
      ],
      readFile: (filePath) =>
        JSON.stringify({
          prNumber: filePath.endsWith('pr-1.json') ? 1 : 2,
          body: `Eintrag fuer ${filePath}`,
        }),
    });

    expect(result.map((entry) => entry.prNumber)).toEqual([2, 1]);
  });
});
