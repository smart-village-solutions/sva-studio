import { fetchIamContentHistory } from '@sva/plugin-sdk';
import { StudioContentHistory } from '@sva/studio-ui-react';

type Translate = (key: string) => string;

export const GenericItemsDetailHistoryTab = ({
  contentId,
  pt,
}: Readonly<{ contentId?: string; pt: Translate }>) => (
  <StudioContentHistory
    contentId={contentId}
    contentType={'generic-items.generic-item'}
    loadHistory={(id, signal) =>
      fetchIamContentHistory(id, { contentType: 'generic-items.generic-item', signal })
    }
    translate={pt}
  />
);
