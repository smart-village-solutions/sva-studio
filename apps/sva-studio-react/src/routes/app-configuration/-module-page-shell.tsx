import React from 'react';
import { StudioNotice, StudioPageHeader } from '@sva/studio-ui-react';
import {
  appConfigurationRegister,
  minAppVersionEffect,
} from '@sva/sva-mainserver/app-configuration';
import type {
  AppConfigurationDocument,
  AppConfigurationField,
  AppVersionRange,
} from '@sva/sva-mainserver';
import { useEffectiveAccess } from '../../providers/effective-access-provider';
import { appModuleAccess } from '../../lib/app-configuration-access';
import { useAppVersion } from './-app-versions';
import { AppVersionHeader, text, useAccessSettled, useSelectedDocument } from './-module-page';
import { SaveBar } from './-module-save';
import type { ModuleDocument, ModuleVersion, Others } from './-module-form';

/** Effect of a field in the selected variant (module contract, decision 7). */
export const moduleFieldEffect = (range: AppVersionRange, field: AppConfigurationField) =>
  minAppVersionEffect(range, appConfigurationRegister[field].minAppVersion);

/** The register fields a plugin owns: what its module page shows. */
export const moduleFields = (moduleId: string) =>
  (Object.keys(appConfigurationRegister) as AppConfigurationField[]).filter(
    (field) => appConfigurationRegister[field].plugin === moduleId
  );

/** Whether any field of the module takes effect in the variant; otherwise there is nothing to edit. */
export const moduleInVersion = (range: AppVersionRange, moduleId: string) =>
  moduleFields(moduleId).some((field) => moduleFieldEffect(range, field) !== 'none');

export type ModuleFormProps = {
  document: ModuleDocument;
  version: ModuleVersion;
  canWrite: boolean;
  others: Others;
  reportDirty: (dirty: boolean) => void;
  onSaved: (document: AppConfigurationDocument) => void;
};

/**
 * Page states of a module page: access gate, header with version selector, read-only hint,
 * missing file, loading, errors and variants before every field of the page (weather, decision 15).
 */
export function ModulePageShell(props: {
  moduleId: string;
  /** The configuration file the page edits; its variants fill the version selector. */
  document?: string;
  /** Message for a file that is not readable (default: the missing-file hint as an error). */
  unreadableKey?: string;
  titleKey: string;
  readOnlyTitleKey: string;
  descriptionKey: string;
  readOnlyTextKey: string;
  /** Page notices below the read-only hint (weather: the required interface). */
  notices?: React.ReactNode;
  renderForm: (props: ModuleFormProps) => React.ReactNode;
}) {
  return useAccessSettled() ? (
    <ModuleContent {...props} />
  ) : (
    <p role="status">{text('common.loading')}</p>
  );
}

function ModuleContent({
  moduleId,
  document: documentName = 'globalSettings',
  unreadableKey = 'common.missingFile',
  titleKey,
  readOnlyTitleKey,
  descriptionKey,
  readOnlyTextKey,
  notices,
  renderForm,
}: Parameters<typeof ModulePageShell>[0]) {
  const access = useEffectiveAccess();
  const canWrite = access.decide(appModuleAccess(moduleId).update).status === 'allowed';
  const version = useAppVersion(documentName);
  const selected = version.status === 'ready' ? version.selected : undefined;
  const { loaded, others, replace } = useSelectedDocument(version);
  const [dirty, setDirty] = React.useState(false);
  const body = () => {
    if (version.status === 'missing' || loaded.status === 'missing')
      return <MissingSettings message={text('common.missingFile')} canWrite={canWrite} />;
    if (loaded.status === 'unreadable')
      return <MissingSettings message={text(unreadableKey)} canWrite={canWrite} error />;
    if (version.status !== 'ready' || !version.selected)
      return version.status === 'loading' ? <p role="status">{text('common.loading')}</p> : null;
    if (
      loaded.status === 'idle' ||
      loaded.status === 'loading' ||
      (loaded.status === 'ready' && loaded.document.id !== version.selected.id)
    )
      return <p role="status">{text('common.loading')}</p>;
    if (loaded.status === 'error')
      return <StudioNotice tone="error" role="alert" title={text('loadError')} />;
    if (loaded.status === 'rejected')
      return (
        <StudioNotice tone="error" role="alert" title={text(`common.rejected.${loaded.reason}`)} />
      );
    if (loaded.status !== 'ready') return null;
    const range = version.selected;
    if (!moduleInVersion(range, moduleId))
      return <MissingSettings message={text('common.notInVersion')} canWrite={canWrite} />;
    const { document } = loaded;
    return (
      <React.Fragment key={`${document.id}:${String(version.editable)}`}>
        {renderForm({
          document: { ...document, fields: document.fields ?? {} },
          version: { ...version, selected: range },
          canWrite,
          others,
          reportDirty: setDirty,
          onSaved: replace,
        })}
      </React.Fragment>
    );
  };
  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <StudioPageHeader
          withTitleAccessory
          title={text(canWrite ? titleKey : readOnlyTitleKey)}
          description={text(descriptionKey)}
        />
        <AppVersionHeader
          name={documentName}
          version={version}
          locked={dirty}
          canWrite={canWrite && (!selected || moduleInVersion(selected, moduleId))}
        />
      </div>
      {!canWrite && (
        <StudioNotice tone="info" title={text('common.readOnlyTitle')}>
          {text(readOnlyTextKey)}
        </StudioNotice>
      )}
      {notices}
      {body()}
    </section>
  );
}

/**
 * A missing or unreadable file, or a variant before every field of the page: hint only. An
 * unreadable file is an error, not information (module contract, decision 9).
 */
function MissingSettings({
  message,
  canWrite,
  error = false,
}: {
  message: string;
  canWrite: boolean;
  error?: boolean;
}) {
  return (
    <>
      {error ? (
        <StudioNotice tone="error" role="alert" title={message} />
      ) : (
        <StudioNotice tone="info" role="status" title={message} />
      )}
      {canWrite && <SaveBar status={text('common.noChanges')} />}
    </>
  );
}
