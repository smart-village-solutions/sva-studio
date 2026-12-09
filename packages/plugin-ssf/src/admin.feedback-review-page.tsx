import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  Button,
  Select,
  StudioLoadingState,
  StudioPageHeader,
  StudioStateBlock,
} from '@sva/studio-ui-react';

import { SSF_ADMIN_ACTIONS } from './admin-contracts.js';
import {
  FeedbackDetailView,
  FeedbackReportView,
  languageName,
} from './admin.feedback-review-views.js';
import {
  FEEDBACK_NO_LANGUAGE,
  FEEDBACK_REVIEW_API,
  FEEDBACK_REVIEW_PAGE,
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

const path = (params: URLSearchParams) => {
  const query = params.toString();
  return query ? FEEDBACK_REVIEW_PAGE + '?' + query : FEEDBACK_REVIEW_PAGE;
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

export function SsfFeedbackReviewPage() {
  const pt = usePluginTranslation('ssf');
  const t = (key: string) => pt('administration.feedbackReview.' + key);
  const search = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const [retry, setRetry] = useState(0);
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
  const allowed =
    !!access.subjectId &&
    !!access.instanceId &&
    access.permissionActions.includes(SSF_ADMIN_ACTIONS.feedbackReview);
  const identity =
    access.isResolved && allowed && (!individual || id.success)
      ? JSON.stringify([access.instanceId, access.subjectId])
      : '';
  const state = useReviewRequest(query, individual, identity, retry);
  const go = (key: 'days' | 'language', value: string) => {
    const next = new URLSearchParams(filters);
    next.delete('offset');
    if (value) next.set(key, value);
    else next.delete(key);
    window.location.assign(path(next));
  };
  const pageLink = (pageOffset: number) => {
    const next = new URLSearchParams(filters);
    next.set('offset', String(pageOffset));
    return path(next);
  };
  const detailLink = (feedbackId: string) => {
    const next = new URLSearchParams(filters);
    next.set('feedbackId', feedbackId);
    return path(next);
  };

  const report = state.kind === 'report' ? state.data : undefined;
  const options = new Set(
    report?.language_options.map((option) => option.locale ?? FEEDBACK_NO_LANGUAGE)
  );
  if (language) options.add(language);
  const selectedLanguage = language ?? '';
  const onRetry = () => setRetry((previous) => previous + 1);

  return (
    <div className="space-y-5">
      {individual && (
        <Button asChild variant="tertiary">
          <a href={path(filters)}>{t('back')}</a>
        </Button>
      )}
      <StudioPageHeader
        title={individual ? t('individual') : pt('administration.pages.feedback-results')}
      />
      {!individual && allowed && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-40 space-y-1 text-sm font-medium">
            <span>{t('language')}</span>
            <Select
              value={selectedLanguage}
              onChange={(event) => go('language', event.target.value)}
            >
              <option value="">{t('allLanguages')}</option>
              {Array.from(options, (value) => (
                <option key={value} value={value}>
                  {languageName(value === FEEDBACK_NO_LANGUAGE ? null : value, t('noLanguage'))}
                </option>
              ))}
            </Select>
          </label>
          <label className="min-w-40 space-y-1 text-sm font-medium">
            <span>{t('period')}</span>
            <Select value={days} onChange={(event) => go('days', event.target.value)}>
              {feedbackDays.options.map((value) => (
                <option key={value} value={value}>
                  {pt('administration.feedbackReview.days', { count: Number(value) })}
                </option>
              ))}
            </Select>
          </label>
          {language && (
            <Button variant="tertiary" onClick={() => go('language', '')}>
              {t('resetLanguage')}
            </Button>
          )}
        </div>
      )}
      {access.isResolved && !allowed ? (
        <StudioStateBlock role="alert" title={t('forbidden')} />
      ) : individual && !id.success ? (
        <StudioStateBlock title={t('notFound')} />
      ) : state.kind === 'loading' ? (
        <StudioLoadingState>{t('loading')}</StudioLoadingState>
      ) : state.kind === 'error' ? (
        <StudioStateBlock
          role="alert"
          title={t(
            state.status === 401 || state.status === 403
              ? 'forbidden'
              : state.status === 404
                ? 'notFound'
                : 'error'
          )}
        >
          {state.status >= 500 && (
            <Button variant="secondary" onClick={onRetry}>
              {t('retry')}
            </Button>
          )}
        </StudioStateBlock>
      ) : state.kind === 'detail' ? (
        <FeedbackDetailView detail={state.data} onRetry={onRetry} />
      ) : (
        <FeedbackReportView
          report={state.data}
          offset={offset}
          pageLink={pageLink}
          detailLink={detailLink}
        />
      )}
    </div>
  );
}
