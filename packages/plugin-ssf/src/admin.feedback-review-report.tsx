import { useState } from 'react';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { Select, StudioSection } from '@sva/studio-ui-react';

import {
  bundledQuestionIds,
  canonicalRatingIds,
  feedbackPanelClass as panel,
  formatFeedbackNumber as number,
  languageName,
  useFeedbackReviewText,
} from './admin.feedback-review-format.js';
import { FeedbackSubmissions } from './admin.feedback-review-submissions.js';
import type { FeedbackReport } from './feedback-review-contract.js';

type FeedbackRating = FeedbackReport['ratings'][number];

function groupRatings(ratings: FeedbackRating[]) {
  const groups = new Map<string, FeedbackRating[]>();
  for (const rating of ratings) {
    const key = JSON.stringify([rating.question_id, rating.kind, rating.minimum, rating.maximum]);
    const existing = groups.get(key);
    if (existing) existing.push(rating);
    else groups.set(key, [rating]);
  }
  return groups;
}

const countAnswers = (ratings: FeedbackRating[]) =>
  ratings.reduce((count, row) => count + row.count, 0);

function Bar({ label, count, max }: { label: string; count: number; max: number }) {
  return (
    <li className="grid grid-cols-[minmax(6rem,1fr)_2fr_auto] items-center gap-3 text-sm">
      <span>{label}</span>
      <progress
        aria-hidden="true"
        value={count}
        max={Math.max(max, 1)}
        className="h-2 w-full overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
      />
      <span className="min-w-6 text-right tabular-nums">{number(count)}</span>
    </li>
  );
}

function RatingMetric({ ratings }: { ratings: FeedbackRating[] }) {
  const pt = usePluginTranslation('ssf');
  const scale = ratings[0];
  const count = countAnswers(ratings);
  const average = count
    ? number(ratings.reduce((sum, row) => sum + row.score * row.count, 0) / count)
    : '—';
  return (
    <dd className="mt-1">
      <span className="text-2xl font-semibold tabular-nums">
        {scale ? average + ' / ' + number(scale.maximum) : average}
      </span>
      <span className="block text-sm text-muted-foreground">
        {scale && (
          <>
            {pt(
              'administration.feedbackReview.' +
                (scale.kind === 'scale' ? 'scaleRange' : 'ratingRange'),
              {
                min: number(scale.minimum),
                max: number(scale.maximum),
              }
            )}
            {' · '}
          </>
        )}
        {pt('administration.feedbackReview.ratingsCount', { count })}
      </span>
    </dd>
  );
}

function FeedbackMetrics({
  total,
  groups,
}: {
  total: number;
  groups: Map<string, FeedbackRating[]>;
}) {
  const reviewText = useFeedbackReviewText();
  const scales = Array.from(groups);
  return (
    <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <div className={panel}>
        <dt className="text-sm text-muted-foreground">{reviewText('submissions')}</dt>
        <dd className="mt-1 text-2xl font-semibold tabular-nums">{number(total)}</dd>
      </div>
      {canonicalRatingIds.map((id) => {
        const matchingScales = scales.filter(([, rows]) => rows[0]?.question_id === id);
        return (
          <div key={id} className={panel}>
            <dt className="text-sm text-muted-foreground">{reviewText('question.' + id)}</dt>
            {matchingScales.length ? (
              matchingScales.map(([key, rows]) => <RatingMetric key={key} ratings={rows} />)
            ) : (
              <RatingMetric ratings={[]} />
            )}
          </div>
        );
      })}
    </dl>
  );
}

function RatingDistribution({
  groups,
  ratings,
}: {
  groups: Map<string, FeedbackRating[]>;
  ratings: FeedbackRating[];
}) {
  const reviewText = useFeedbackReviewText();
  const [pickedRating, setPickedRating] = useState('');
  const canonicalKey = JSON.stringify(['translationQuality', 'rating', 1, 5]);
  const defaultKey = groups.has(canonicalKey) ? canonicalKey : (groups.keys().next().value ?? '');
  const activeKey = groups.has(pickedRating) ? pickedRating : defaultKey;
  const activeRatings = groups.get(activeKey) ?? [];
  const activeQuestion = activeRatings[0];
  const activeAnswerCount = countAnswers(activeRatings);
  const questionTitle = (questionId: string) => {
    if (bundledQuestionIds.has(questionId)) return reviewText('question.' + questionId);
    return (
      ratings.find((row) => row.question_id === questionId && row.question_label)?.question_label ??
      questionId
    );
  };
  return (
    <StudioSection className={panel} title={reviewText('distribution')}>
      {activeQuestion ? (
        <>
          <RatingQuestion
            groups={groups}
            activeKey={activeKey}
            activeQuestion={activeQuestion}
            questionTitle={questionTitle}
            onChange={setPickedRating}
          />
          <ul className="space-y-2">
            {Array.from(
              { length: activeQuestion.maximum - activeQuestion.minimum + 1 },
              (_, step) => {
                const score = activeQuestion.minimum + step;
                const count = activeRatings.find((row) => row.score === score)?.count ?? 0;
                return (
                  <Bar key={score} label={number(score)} count={count} max={activeAnswerCount} />
                );
              }
            )}
          </ul>
        </>
      ) : (
        <p>{reviewText('noRatings')}</p>
      )}
    </StudioSection>
  );
}

function RatingQuestion({
  groups,
  activeKey,
  activeQuestion,
  questionTitle,
  onChange,
}: {
  groups: Map<string, FeedbackRating[]>;
  activeKey: string;
  activeQuestion: FeedbackRating;
  questionTitle: (id: string) => string;
  onChange: (value: string) => void;
}) {
  const reviewText = useFeedbackReviewText();
  return groups.size > 1 ? (
    <label className="block space-y-1 text-sm font-medium">
      <span>{reviewText('ratingQuestion')}</span>
      <Select value={activeKey} onChange={(event) => onChange(event.target.value)}>
        {Array.from(groups, ([key, rows]) => {
          const question = rows[0];
          if (!question) return null;
          return (
            <option key={key} value={key}>
              {questionTitle(question.question_id)} ({question.minimum}–{question.maximum})
            </option>
          );
        })}
      </Select>
    </label>
  ) : (
    <h3 className="text-sm font-semibold" dir="auto">
      {questionTitle(activeQuestion.question_id)} ({activeQuestion.minimum}–{activeQuestion.maximum}
      )
    </h3>
  );
}

function LanguageDistribution({ languages }: { languages: FeedbackReport['languages'] }) {
  const reviewText = useFeedbackReviewText();
  const localeLabel = (value: string | null) => languageName(value, reviewText('noLanguage'));
  const maxLanguageCount = Math.max(0, ...languages.map((bucket) => bucket.count));
  return (
    <StudioSection className={panel} title={reviewText('languageDistribution')}>
      <ul className="space-y-2">
        {languages.map((row) => (
          <Bar
            key={row.locale ?? ''}
            label={localeLabel(row.locale)}
            count={row.count}
            max={maxLanguageCount}
          />
        ))}
      </ul>
    </StudioSection>
  );
}

export function FeedbackReportView({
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
  const groups = groupRatings(report.ratings);
  return (
    <div className="space-y-5">
      <FeedbackMetrics total={report.total} groups={groups} />
      {report.total > 0 && (
        <div className="grid gap-3 xl:grid-cols-[3fr_2fr]">
          <RatingDistribution groups={groups} ratings={report.ratings} />
          <LanguageDistribution languages={report.languages} />
        </div>
      )}
      <FeedbackSubmissions
        report={report}
        offset={offset}
        pageLink={pageLink}
        detailLink={detailLink}
      />
    </div>
  );
}
