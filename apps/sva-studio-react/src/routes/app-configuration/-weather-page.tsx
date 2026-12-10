import { StudioNotice } from '@sva/studio-ui-react';
import { ContentEditorLeaveBoundary } from '../../routing/content-editor-leave-boundary';
import { text } from './-module-page';
import { ModulePageShell } from './-module-page-shell';
import { WeatherForm } from './-weather-form';

/** The variant has weather settings when either area takes effect there. */
const weatherFields = ['weatherAlerts', 'waterTemperatureUrl'] as const;

export const AppModuleWeatherPage = () => (
  <ContentEditorLeaveBoundary protectContextChanges>
    <ModulePageShell
      moduleId="weather"
      fields={weatherFields}
      titleKey="weather.title"
      readOnlyTitleKey="weather.titleReadOnly"
      descriptionKey="weather.description"
      readOnlyTextKey="weather.readOnly"
      notices={
        <StudioNotice tone="info" title={text('weather.interfaceTitle')}>
          {text('weather.interfaceText')}
        </StudioNotice>
      }
      renderForm={(props) => <WeatherForm {...props} />}
    />
  </ContentEditorLeaveBoundary>
);
