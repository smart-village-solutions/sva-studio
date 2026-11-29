import { fetchIamContentHistory } from '@sva/plugin-sdk';
import { StudioContentHistory } from '@sva/studio-ui-react';

type Props = Readonly<{
  contentId: string;
  pt: (key: string) => string;
}>;

export function FaqDetailHistoryTab({ contentId, pt }: Props) {
  return (
    <StudioContentHistory
      contentId={contentId}
      contentType={'faq.faq'}
      loadHistory={(id, signal) => fetchIamContentHistory(id, { contentType: 'faq.faq', signal })}
      translate={pt}
      labels={{ error: pt('history.errors.load') }}
    />
  );
}
