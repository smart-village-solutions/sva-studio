import { ContentEditorLeaveBoundary } from '../../routing/content-editor-leave-boundary';
import { ModulePageShell } from './-module-page-shell';
import { GeneralForm } from './-general-form';

/** App › Allgemein (#2181): location features and intro in `globalSettings` and `appIntroSlides`. */
export const AppGeneralPage = () => (
  <ContentEditorLeaveBoundary protectContextChanges>
    <ModulePageShell
      moduleId="app-general"
      titleKey="general.title"
      readOnlyTitleKey="general.titleReadOnly"
      descriptionKey="general.description"
      readOnlyTextKey="general.readOnly"
      renderForm={(props) => <GeneralForm {...props} />}
    />
  </ContentEditorLeaveBoundary>
);
