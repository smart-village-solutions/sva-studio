import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  Button,
  StudioLoadingState,
  StudioPageHeader,
  StudioStateBlock,
} from '@sva/studio-ui-react';

import { SSF_ADMIN_ACTIONS } from './admin-contracts.js';
import { FeedbackFilters, feedbackReviewPath } from './admin.feedback-review-filters.js';
import { FeedbackDetailView } from './admin.feedback-review-detail.js';
import { FeedbackReportView } from './admin.feedback-review-report.js';
import { useFeedbackReviewText } from './admin.feedback-review-format.js';
import {
  FEEDBACK_REVIEW_API,
  feedbackDays,
  feedbackDetail,
  feedbackId,
  feedbackLanguage,
  feedbackOffset,
  feedbackReport,
  type FeedbackDetail,
  type FeedbackReport,
} from './feedback-review-contract.js';

type ReviewState =
  | { kind: 'loading' }
  | { kind: 'error'; status: number }
  | { kind: 'report'; data: FeedbackReport }
  | { kind: 'detail'; data: FeedbackDetail };

const snapshot = () => window.location.search;
const serverSnapshot = () => '';
const subscribe = (listener: () => void) => {
  window.addEventListener('popstate', listener);
  return () => window.removeEventListener('popstate', listener);
};

const useReviewRequest = (query: string, individual: boolean, identity: string, retry: number) => {
  const [result, setResult] = useState<{ key: string; state: ReviewState }>();
  const key = JSON.stringify([identity, query]);

  useEffect(() => {
    if (!identity) return;
    const controller = new AbortController();
    const publish = (state: ReviewState) => {
      if (!controller.signal.aborted) setResult({ key, state });
    };
    void (async () => {
      const response = await fetch(FEEDBACK_REVIEW_API + '?' + query, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) return publish({ kind: 'error', status: response.status });
      const value: unknown = await response.json();
      return publish(
        individual
          ? { kind: 'detail', data: feedbackDetail.parse(value) }
          : { kind: 'report', data: feedbackReport.parse(value) }
      );
    })().catch(() => publish({ kind: 'error', status: 503 }));
    return () => controller.abort();
  }, [identity, individual, key, query, retry]);

  return result?.key === key ? result.state : ({ kind: 'loading' } as const);
};

function readFeedbackLocation(search: string) {
  const supplied = new URLSearchParams(search);
  const rawId = supplied.get('feedbackId');
  const individual = rawId !== null;
  const id = feedbackId.safeParse(rawId);
  const days = feedbackDays.catch('30').parse(supplied.get('days'));
  const language = feedbackLanguage
    .optional()
    .catch(undefined)
    .parse(supplied.get('language') ?? undefined);
  const offset = feedbackOffset.catch(0).parse(supplied.get('offset') ?? '0');
  const filters = new URLSearchParams({ days });
  if (language) filters.set('language', language);
  if (offset > 0) filters.set('offset', String(offset));
  const query =
    individual && id.success
      ? new URLSearchParams({ feedbackId: id.data }).toString()
      : filters.toString();
  return { individual, id, days, language, offset, filters, query };
}

function FeedbackReviewContent({
  state,
  filters,
  offset,
  onRetry,
}: {
  state: ReviewState;
  filters: URLSearchParams;
  offset: number;
  onRetry: () => void;
}) {
  const reviewText = useFeedbackReviewText();
  if (state.kind === 'loading') {
    return <StudioLoadingState>{reviewText('loading')}</StudioLoadingState>;
  }
  if (state.kind === 'error') {
    return (
      <StudioStateBlock
        role="alert"
        title={reviewText(
          state.status === 401 || state.status === 403
            ? 'forbidden'
            : state.status === 404
              ? 'notFound'
              : 'error'
        )}
      >
        {state.status >= 500 && (
          <Button variant="secondary" onClick={onRetry}>
            {reviewText('retry')}
          </Button>
        )}
      </StudioStateBlock>
    );
  }
  if (state.kind === 'detail') {
    return <FeedbackDetailView detail={state.data} onRetry={onRetry} />;
  }
  const pageLink = (pageOffset: number) => {
    const next = new URLSearchParams(filters);
    next.set('offset', String(pageOffset));
    return feedbackReviewPath(next);
  };
  const detailLink = (feedbackId: string) => {
    const next = new URLSearchParams(filters);
    next.set('feedbackId', feedbackId);
    return feedbackReviewPath(next);
  };
  return (
    <FeedbackReportView
      report={state.data}
      offset={offset}
      pageLink={pageLink}
      detailLink={detailLink}
    />
  );
}

export function SsfFeedbackReviewPage() {
  const pt = usePluginTranslation('ssf');
  const reviewText = useFeedbackReviewText();
  const search = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const [retry, setRetry] = useState(0);
  const { individual, id, days, language, offset, filters, query } = readFeedbackLocation(search);
  const allowed =
    !!access.subjectId &&
    !!access.instanceId &&
    access.permissionActions.includes(SSF_ADMIN_ACTIONS.feedbackReview);
  const invalidDetail = individual && !id.success;
  const identity =
    access.isResolved && allowed && !invalidDetail
      ? JSON.stringify([access.instanceId, access.subjectId])
      : '';
  const state = useReviewRequest(query, individual, identity, retry);
  const report = state.kind === 'report' ? state.data : undefined;
  const onRetry = () => setRetry((previous) => previous + 1);

  return (
    <div className="space-y-5">
      {individual && (
        <Button asChild variant="tertiary">
          <a href={feedbackReviewPath(filters)}>{reviewText('back')}</a>
        </Button>
      )}
      <StudioPageHeader
        title={individual ? reviewText('individual') : pt('administration.pages.feedback-results')}
      />
      {!individual && allowed && (
        <FeedbackFilters report={report} filters={filters} days={days} language={language} />
      )}
      {access.isResolved && !allowed ? (
        <StudioStateBlock role="alert" title={reviewText('forbidden')} />
      ) : invalidDetail ? (
        <StudioStateBlock title={reviewText('notFound')} />
      ) : (
        <FeedbackReviewContent state={state} filters={filters} offset={offset} onRetry={onRetry} />
      )}
    </div>
  );
}
