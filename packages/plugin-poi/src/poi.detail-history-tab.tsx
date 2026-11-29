import { fetchIamContentHistory } from '@sva/plugin-sdk';
import { StudioContentHistory } from '@sva/studio-ui-react';

type Translate = (key: string) => string;

export function PoiDetailHistoryTab({
  contentId,
  pt,
}: Readonly<{ contentId?: string; pt: Translate }>) {
  return (
    <StudioContentHistory
      contentId={contentId}
      contentType={'poi.point-of-interest'}
      loadHistory={(id, signal) =>
        fetchIamContentHistory(id, { contentType: 'poi.point-of-interest', signal })
      }
      translate={pt}
      labels={{ empty: pt('history.empty.title') }}
    />
  );
}
