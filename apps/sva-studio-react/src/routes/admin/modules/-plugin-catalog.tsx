import React from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sva/studio-ui-react';

import { Card } from '../../../components/ui/card';
import { t } from '../../../i18n';
import { studioPluginCatalog } from '../../../lib/plugins';
import {
  pluginReleaseNotesSchema,
  type PluginReleaseNotes,
} from '../../../lib/studio-release-notes.shared';
import { ReleaseMarkdown } from '../../-changelog-page';
import { resolveModuleDescription, resolveModuleName } from './-module-description';

const messages = 'admin.instances.instanceModules.pluginCatalog' as const;

const VersionChangelog = ({
  pluginId,
  name,
  version,
}: {
  readonly pluginId: string;
  readonly name: string;
  readonly version: string;
}) => {
  const [open, setOpen] = React.useState(false);
  const [result, setResult] = React.useState<PluginReleaseNotes | 'error'>();
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (!open) return;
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
  }, [open, pluginId, version, attempt]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setResult(undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="tertiary"
          aria-label={t(`${messages}.versionLink`, { name, version })}
        >
          {version}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t(`${messages}.changelogTitle`, { name, version })}</DialogTitle>
          <DialogDescription>{t(`${messages}.changelogDescription`)}</DialogDescription>
        </DialogHeader>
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
      </DialogContent>
    </Dialog>
  );
};

export const PluginCatalog = () => (
  <Card className="space-y-3 p-4" role="region" aria-labelledby="plugin-catalog-heading">
    <h2 id="plugin-catalog-heading" className="font-medium">{t(`${messages}.title`)}</h2>
    <ul className="space-y-2">
      {studioPluginCatalog.map(({ pluginId, manifest }) => (
        <li
          key={pluginId}
          className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border p-3"
        >
          <div className="space-y-1">
            <p className="font-medium">{resolveModuleName(pluginId)}</p>
            <p className="text-sm text-muted-foreground">{resolveModuleDescription(pluginId)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">
              {manifest.status === 'active'
                ? t(`${messages}.active`)
                : t(`${messages}.inDevelopment`)}
            </span>
            <VersionChangelog
              pluginId={pluginId}
              name={resolveModuleName(pluginId)}
              version={manifest.version}
            />
          </div>
        </li>
      ))}
    </ul>
  </Card>
);
