import React from 'react';
import { StudioNotice, StudioPageHeader } from '@sva/studio-ui-react';
import { ContentEditorLeaveBoundary } from '../../routing/content-editor-leave-boundary';
import { useEffectiveAccess } from '../../providers/effective-access-provider';
import { appModuleAccess } from '../../lib/app-configuration-access';
import { useAppVersion } from './-app-versions';
import { AppVersionHeader, text, useAccessSettled, useSelectedDocument } from './-module-page';
import { SaveBar } from './-module-save';
import type { AppVersionRange } from '@sva/sva-mainserver';
import { WeatherForm, weatherFieldEffect } from './-weather-form';

export const AppModuleWeatherPage = () => (
  <ContentEditorLeaveBoundary protectContextChanges>
    <WeatherPage />
  </ContentEditorLeaveBoundary>
);

function WeatherPage() {
  return useAccessSettled() ? <WeatherContent /> : <p role="status">{text('common.loading')}</p>;
}

/** Whether the variant has a weather field at all; without one there is nothing to unlock. */
const inVersion = (range: AppVersionRange) =>
  weatherFieldEffect(range, 'weatherAlerts') !== 'none' ||
  weatherFieldEffect(range, 'waterTemperatureUrl') !== 'none';

function WeatherContent() {
  const access = useEffectiveAccess();
  const canWrite = access.decide(appModuleAccess('weather').update).status === 'allowed';
  const version = useAppVersion('globalSettings');
  const selected = version.status === 'ready' ? version.selected : undefined;
  const { loaded, others, replace } = useSelectedDocument(version);
  const [dirty, setDirty] = React.useState(false);
  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <StudioPageHeader
          withTitleAccessory
          title={text(canWrite ? 'weather.title' : 'weather.titleReadOnly')}
          description={text('weather.description')}
        />
        <AppVersionHeader
          name="globalSettings"
          version={version}
          locked={dirty}
          canWrite={canWrite && (!selected || inVersion(selected))}
        />
      </div>
      {!canWrite && (
        <StudioNotice tone="info" title={text('common.readOnlyTitle')}>
          {text('weather.readOnly')}
        </StudioNotice>
      )}
      <StudioNotice tone="info" title={text('weather.interfaceTitle')}>
        {text('weather.interfaceText')}
      </StudioNotice>
      {(() => {
        if (version.status === 'missing' || loaded.status === 'missing')
          return <MissingSettings message={text('common.missingFile')} canWrite={canWrite} />;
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
            <StudioNotice
              tone="error"
              role="alert"
              title={text(`common.rejected.${loaded.reason}`)}
            />
          );
        if (loaded.status !== 'ready') return null;
        const range = version.selected;
        if (!inVersion(range))
          return <MissingSettings message={text('common.notInVersion')} canWrite={canWrite} />;
        const { document } = loaded;
        return (
          <WeatherForm
            key={`${document.id}:${String(version.editable)}`}
            document={{ ...document, fields: document.fields ?? {} }}
            version={{ ...version, selected: range }}
            canWrite={canWrite}
            others={others}
            reportDirty={setDirty}
            onSaved={replace}
          />
        );
      })()}
    </section>
  );
}

/** A missing or unreadable file, or a variant before every field of the page: hint only. */
function MissingSettings({ message, canWrite }: { message: string; canWrite: boolean }) {
  return (
    <>
      <StudioNotice tone="info" role="status" title={message} />
      {canWrite && <SaveBar status={text('common.noChanges')} />}
    </>
  );
}
