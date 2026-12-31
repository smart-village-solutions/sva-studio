import { ContentEditorLeaveBoundary } from '../../routing/content-editor-leave-boundary';
import { ModulePageShell } from './-module-page-shell';
import { PlacesForm } from './-places-form';

/** App › Module › Orte (#2190): opening times in the place view of the app. */
export const AppModulePlacesPage = () => (
  <ContentEditorLeaveBoundary protectContextChanges>
    <ModulePageShell
      moduleId="poi"
      titleKey="places.title"
      readOnlyTitleKey="places.titleReadOnly"
      descriptionKey="places.description"
      readOnlyTextKey="places.readOnly"
      renderForm={(props) => <PlacesForm {...props} />}
    />
  </ContentEditorLeaveBoundary>
);
