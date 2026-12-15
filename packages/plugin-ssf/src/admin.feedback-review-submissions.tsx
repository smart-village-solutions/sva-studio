import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, StudioDataTable, StudioSection } from '@sva/studio-ui-react';

import {
  feedbackPanelClass as panel,
  formatFeedbackDate as date,
  formatFeedbackNumber as number,
  languageName,
  useFeedbackReviewText,
} from './admin.feedback-review-format.js';
import { FEEDBACK_PAGE_SIZE, type FeedbackReport } from './feedback-review-contract.js';

function translationQualityScore(row: FeedbackReport['items'][number]) {
  const score = row.numeric_answers.translationQuality ?? row.translation_quality;
  if (score === null) return '—';
  const question = row.form_snapshot.find(({ id }) => id === 'translationQuality');
  return question?.max === undefined ? number(score) : number(score) + ' / ' + number(question.max);
}

export function FeedbackSubmissions({
  report,
  offset,
  pageLink,
  detailLink,
}: {
  report: FeedbackReport;
  offset: number;
  pageLink: (offset: number) => string;
  detailLink: (id: string) => string;
}) {
  const pt = usePluginTranslation('ssf');
  const reviewText = useFeedbackReviewText();
  const localeLabel = (value: string | null) => languageName(value, reviewText('noLanguage'));
  return (
    <StudioSection className={panel} title={reviewText('entries')}>
      <StudioDataTable<(typeof report.items)[number]>
        data={report.items}
        ariaLabel={reviewText('entries')}
        caption={reviewText('newestFirst')}
        labels={{
          actionsColumn: reviewText('actions'),
          selectionColumn: reviewText('selection'),
          loading: reviewText('loading'),
          selectAllRows: () => reviewText('selection'),
          selectRow: () => reviewText('selection'),
        }}
        getRowId={(row) => row.feedback_id}
        selectionMode="none"
        sorting={{ mode: 'disabled' }}
        emptyState={offset && report.total ? reviewText('emptyPage') : reviewText('empty')}
        columns={[
          { id: 'date', header: reviewText('date'), cell: (row) => date(row.created_at) },
          {
            id: 'language',
            header: reviewText('language'),
            cell: (row) => localeLabel(row.locale),
          },
          {
            id: 'audience',
            header: reviewText('audience'),
            cell: (row) => reviewText('audiences.' + row.audience),
          },
          {
            id: 'score',
            header: reviewText('question.translationQuality'),
            cell: translationQualityScore,
          },
          {
            id: 'text',
            header: reviewText('text'),
            cell: (row) => reviewText(row.has_improvements ? 'present' : 'absent'),
          },
        ]}
        rowActions={(row) => (
          <Button asChild variant="tertiary">
            <a
              href={detailLink(row.feedback_id)}
              aria-label={pt('administration.feedbackReview.openDated', {
                date: date(row.created_at),
              })}
            >
              {reviewText('open')}
            </a>
          </Button>
        )}
      />
      <FeedbackPagination
        total={report.total}
        itemCount={report.items.length}
        offset={offset}
        pageLink={pageLink}
      />
    </StudioSection>
  );
}

function FeedbackPagination({
  total,
  itemCount,
  offset,
  pageLink,
}: {
  total: number;
  itemCount: number;
  offset: number;
  pageLink: (offset: number) => string;
}) {
  const pt = usePluginTranslation('ssf');
  const reviewText = useFeedbackReviewText();
  const pageEnd = offset + itemCount;
  if (offset === 0 && pageEnd >= total) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {itemCount > 0 && (
        <span className="text-sm text-muted-foreground">
          {pt('administration.feedbackReview.page', {
            start: offset + 1,
            end: pageEnd,
            total,
          })}
        </span>
      )}
      <div className="flex gap-2">
        {offset > 0 && (
          <Button asChild variant="secondary">
            <a href={pageLink(Math.max(0, offset - FEEDBACK_PAGE_SIZE))}>
              {reviewText('previous')}
            </a>
          </Button>
        )}
        {pageEnd < total && itemCount > 0 && (
          <Button asChild variant="secondary">
            <a href={pageLink(pageEnd)}>{reviewText('next')}</a>
          </Button>
        )}
      </div>
    </div>
  );
}
