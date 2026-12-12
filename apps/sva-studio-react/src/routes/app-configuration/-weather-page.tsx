import { StudioNotice } from '@sva/studio-ui-react';
import { ContentEditorLeaveBoundary } from '../../routing/content-editor-leave-boundary';
import { text } from './-module-page';
import { ModulePageShell } from './-module-page-shell';
import { WeatherForm } from './-weather-form';

export const AppModuleWeatherPage = () => (
  <ContentEditorLeaveBoundary protectContextChanges>
    <ModulePageShell
      moduleId="weather"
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
