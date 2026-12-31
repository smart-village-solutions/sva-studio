import { ContentEditorLeaveBoundary } from '../../routing/content-editor-leave-boundary';
import { ModulePageShell } from './-module-page-shell';
import { NewsForm } from './-news-form';

/** App › Module › Nachrichten (#2188): display and sections of the news in `globalSettings`. */
export const AppModuleNewsPage = () => (
  <ContentEditorLeaveBoundary protectContextChanges>
    <ModulePageShell
      moduleId="news"
      titleKey="news.title"
      readOnlyTitleKey="news.titleReadOnly"
      descriptionKey="news.description"
      readOnlyTextKey="news.readOnly"
      renderForm={(props) => <NewsForm {...props} />}
    />
  </ContentEditorLeaveBoundary>
);
