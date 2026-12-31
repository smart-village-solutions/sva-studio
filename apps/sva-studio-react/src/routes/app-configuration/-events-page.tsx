import { ContentEditorLeaveBoundary } from '../../routing/content-editor-leave-boundary';
import { ModulePageShell } from './-module-page-shell';
import { EventsForm } from './-events-form';

export const AppModuleEventsPage = () => (
  <ContentEditorLeaveBoundary protectContextChanges>
    <ModulePageShell
      moduleId="events"
      titleKey="events.title"
      readOnlyTitleKey="events.titleReadOnly"
      descriptionKey="events.description"
      readOnlyTextKey="events.readOnly"
      renderForm={(props) => <EventsForm {...props} />}
    />
  </ContentEditorLeaveBoundary>
);
