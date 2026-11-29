import { fetchIamContentHistory } from '@sva/plugin-sdk';
import { StudioContentHistory } from '@sva/studio-ui-react';

import { StudioDetailCard } from '@sva/studio-ui-react';

export type SurveyDetailHistoryTabProps = Readonly<{
  contentId?: string;
  pt: (key: string, variables?: Readonly<Record<string, string | number>>) => string;
}>;

const formatError = (pt: SurveyDetailHistoryTabProps['pt'], error: unknown) => {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  return code === 'forbidden'
    ? pt('history.errors.forbidden')
    : code === 'not_found'
      ? pt('history.errors.notFound')
      : pt('history.errors.load');
};

export function SurveyDetailHistoryTab({ contentId, pt }: SurveyDetailHistoryTabProps) {
  return (
    <StudioDetailCard
      title={pt('cards.history.title')}
      description={pt('cards.history.description')}
    >
      <StudioContentHistory
        contentId={contentId}
        contentType={'surveys.survey'}
        loadHistory={(id, signal) =>
          fetchIamContentHistory(id, { contentType: 'surveys.survey', signal })
        }
        translate={pt}
        labels={{ error: pt('history.errors.load') }}
        formatError={(error) => formatError(pt, error)}
      />
    </StudioDetailCard>
  );
}
