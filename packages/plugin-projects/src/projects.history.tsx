import { fetchIamContentHistory, type usePluginTranslation } from '@sva/plugin-sdk';
import { StudioContentHistory } from '@sva/studio-ui-react';

export function ProjectHistoryTab({
  pt,
  contentId,
}: Readonly<{ pt: ReturnType<typeof usePluginTranslation>; contentId?: string }>) {
  return (
    <StudioContentHistory
      contentId={contentId}
      contentType={'projects.project'}
      loadHistory={(id, signal) =>
        fetchIamContentHistory(id, { contentType: 'projects.project', signal })
      }
      translate={pt}
    />
  );
}
