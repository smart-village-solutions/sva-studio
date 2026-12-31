import React from 'react';
import { Button } from '@sva/studio-ui-react';

import { t } from '../../../i18n';
import {
  pluginReleaseNotesSchema,
  type PluginReleaseNotes,
} from '../../../lib/studio-release-notes.shared';
import { ReleaseMarkdown } from '../../-changelog-page';

const messages = 'admin.instances.instanceModules.pluginCatalog' as const;

export const PackageVersions = ({
  pluginId,
  name,
  version,
}: {
  readonly pluginId: string;
  readonly name: string;
  readonly version: string;
}) => {
  const [result, setResult] = React.useState<PluginReleaseNotes | 'error'>();
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ pluginId, version });
    void fetch(`/api/studio/plugin-changelog?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('plugin_changelog_unavailable');
        const notes = pluginReleaseNotesSchema.parse(await response.json());
        if (!controller.signal.aborted) setResult(notes);
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult('error');
      });
    return () => controller.abort();
  }, [pluginId, version, attempt]);

  return (
    <div className="space-y-3">
      <h3 className="font-semibold">{t(`${messages}.changelogTitle`, { name, version })}</h3>
      {result === undefined && <p role="status">{t('shell.changelog.loading')}</p>}
      {result === 'error' && (
        <div className="space-y-2">
          <p role="alert">{t('shell.changelog.error')}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setResult(undefined);
              setAttempt((value) => value + 1);
            }}
          >
            {t('shell.changelog.retry')}
          </Button>
        </div>
      )}
      {result &&
        result !== 'error' &&
        (result.status === 'published' ? (
          <ReleaseMarkdown body={result.body} sourceUrl={result.sourceUrl} />
        ) : (
          <p role="status">
            {result.status === 'unpublished'
              ? t(`${messages}.unpublished`)
              : t('shell.changelog.noNotes')}
          </p>
        ))}
    </div>
  );
};
