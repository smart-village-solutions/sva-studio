import { ContentEditorLeaveBoundary } from '../../routing/content-editor-leave-boundary';
import { ModulePageShell } from './-module-page-shell';
import { EventsForm } from './-events-form';
import { tabOf, type Field } from './-events-draft';

/** The variant has events settings when any of its fields takes effect there (from app 3.1.1). */
const eventsFields = Object.keys(tabOf) as Field[];

export const AppModuleEventsPage = () => (
  <ContentEditorLeaveBoundary protectContextChanges>
    <ModulePageShell
      moduleId="events"
      fields={eventsFields}
      titleKey="events.title"
      readOnlyTitleKey="events.titleReadOnly"
      descriptionKey="events.description"
      readOnlyTextKey="events.readOnly"
      renderForm={(props) => <EventsForm {...props} />}
    />
  </ContentEditorLeaveBoundary>
);
