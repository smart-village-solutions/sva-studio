import { fetchIamContentHistory } from '@sva/plugin-sdk';
import { StudioContentHistory } from '@sva/studio-ui-react';

type Translate = (key: string) => string;

export function EventsDetailHistoryTab({
  contentId,
  pt,
}: Readonly<{ contentId?: string; pt: Translate }>) {
  return (
    <StudioContentHistory
      contentId={contentId}
      contentType={'events.event-record'}
      loadHistory={(id, signal) =>
        fetchIamContentHistory(id, { contentType: 'events.event-record', signal })
      }
      translate={pt}
      labels={{ empty: pt('history.empty.title') }}
    />
  );
}
