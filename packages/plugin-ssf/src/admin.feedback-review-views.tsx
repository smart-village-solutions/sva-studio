import { useState } from 'react';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Select, StudioDataTable, StudioSection } from '@sva/studio-ui-react';

import {
  FEEDBACK_PAGE_SIZE,
  type FeedbackDetail,
  type FeedbackRating,
  type FeedbackReport,
} from './feedback-review-contract.js';

const locale = () =>
  typeof document === 'undefined' ? 'de' : document.documentElement.lang || 'de';
const number = (value: number) =>
  new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value);
const date = (value: string) =>
  new Intl.DateTimeFormat(locale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));

export function languageName(value: string | null, missing: string) {
  if (!value) return missing;
  try {
    return new Intl.DisplayNames(locale(), { type: 'language' }).of(value) ?? value;
  } catch {
    return value;
  }
}

const canonicalRatingIds = ['translationQuality', 'performance', 'usability'] as const;
const bundledQuestionIds = new Set<string>([
  ...canonicalRatingIds,
  'recommendation',
  'improvementIdeas',
]);
const panel = 'rounded-xl border border-border-subtle bg-card p-4';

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
  const pt = usePluginTranslation('ssf');
  const t = (key: string) => pt('administration.feedbackReview.' + key);
  const groups = groupRatings(report.ratings);
  const [pickedRating, setPickedRating] = useState('');
  const canonicalKey = JSON.stringify(['translationQuality', 'rating', 1, 5]);
  const defaultKey = groups.has(canonicalKey) ? canonicalKey : (groups.keys().next().value ?? '');
  const activeKey = groups.has(pickedRating) ? pickedRating : defaultKey;
  const activeRatings = groups.get(activeKey) ?? [];
  const activeQuestion = activeRatings[0];
  const activeAnswerCount = countAnswers(activeRatings);
  const cards = canonicalRatingIds.map((id) => {
    const ratings = groups.get(JSON.stringify([id, 'rating', 1, 5])) ?? [];
    const count = countAnswers(ratings);
    return {
      id,
      count,
      average: count
        ? number(ratings.reduce((sum, row) => sum + row.score * row.count, 0) / count) + ' / 5'
        : '—',
    };
  });
  const localeLabel = (value: string | null) => languageName(value, t('noLanguage'));
  const maxLanguageCount = Math.max(0, ...report.languages.map((bucket) => bucket.count));
  const pageEnd = offset + report.items.length;
  const questionTitle = (questionId: string) => {
    if (bundledQuestionIds.has(questionId)) return t('question.' + questionId);
    return (
      report.ratings.find((row) => row.question_id === questionId && row.question_label)
        ?.question_label ?? questionId
    );
  };

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className={panel}>
          <dt className="text-sm text-muted-foreground">{t('submissions')}</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">{number(report.total)}</dd>
        </div>
        {cards.map(({ id, count, average }) => (
          <div key={id} className={panel}>
            <dt className="text-sm text-muted-foreground">{questionTitle(id)}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{average}</dd>
            <dd className="text-sm text-muted-foreground">
              {pt('administration.feedbackReview.ratingsCount', { count })}
            </dd>
          </div>
        ))}
      </dl>
      {report.total > 0 && (
        <div className="grid gap-3 xl:grid-cols-[3fr_2fr]">
          <StudioSection className={panel} title={t('distribution')}>
            {activeQuestion ? (
              <>
                {groups.size > 1 ? (
                  <label className="block space-y-1 text-sm font-medium">
                    <span>{t('ratingQuestion')}</span>
                    <Select
                      value={activeKey}
                      onChange={(event) => setPickedRating(event.target.value)}
                    >
                      {Array.from(groups, ([key, rows]) => {
                        const question = rows[0];
                        if (!question) return null;
                        return (
                          <option key={key} value={key}>
                            {questionTitle(question.question_id)} ({question.minimum}–
                            {question.maximum})
                          </option>
                        );
                      })}
                    </Select>
                  </label>
                ) : (
                  <h3 className="text-sm font-semibold" dir="auto">
                    {questionTitle(activeQuestion.question_id)} ({activeQuestion.minimum}–
                    {activeQuestion.maximum})
                  </h3>
                )}
                <ul className="space-y-2">
                  {Array.from(
                    { length: activeQuestion.maximum - activeQuestion.minimum + 1 },
                    (_, step) => {
                      const score = activeQuestion.minimum + step;
                      const count = activeRatings.find((row) => row.score === score)?.count ?? 0;
                      return (
                        <Bar
                          key={score}
                          label={number(score)}
                          count={count}
                          max={activeAnswerCount}
                        />
                      );
                    }
                  )}
                </ul>
              </>
            ) : (
              <p>{t('noRatings')}</p>
            )}
          </StudioSection>
          <StudioSection className={panel} title={t('languageDistribution')}>
            <ul className="space-y-2">
              {report.languages.map((row) => (
                <Bar
                  key={row.locale ?? ''}
                  label={localeLabel(row.locale)}
                  count={row.count}
                  max={maxLanguageCount}
                />
              ))}
            </ul>
          </StudioSection>
        </div>
      )}
      <StudioSection className={panel} title={t('entries')}>
        <StudioDataTable<(typeof report.items)[number]>
          data={report.items}
          ariaLabel={t('entries')}
          caption={t('newestFirst')}
          labels={{
            actionsColumn: t('actions'),
            selectionColumn: t('selection'),
            loading: t('loading'),
            selectAllRows: () => t('selection'),
            selectRow: () => t('selection'),
          }}
          getRowId={(row) => row.feedback_id}
          selectionMode="none"
          sorting={{ mode: 'disabled' }}
          emptyState={offset && report.total ? t('emptyPage') : t('empty')}
          columns={[
            { id: 'date', header: t('date'), cell: (row) => date(row.created_at) },
            { id: 'language', header: t('language'), cell: (row) => localeLabel(row.locale) },
            {
              id: 'audience',
              header: t('audience'),
              cell: (row) => t('audiences.' + row.audience),
            },
            {
              id: 'score',
              header: questionTitle('translationQuality'),
              cell: (row) =>
                row.translation_quality === null ? '—' : row.translation_quality + ' / 5',
            },
            {
              id: 'text',
              header: t('text'),
              cell: (row) => t(row.has_improvements ? 'present' : 'absent'),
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
                {t('open')}
              </a>
            </Button>
          )}
        />
        {(offset > 0 || pageEnd < report.total) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {report.items.length > 0 && (
              <span className="text-sm text-muted-foreground">
                {pt('administration.feedbackReview.page', {
                  start: offset + 1,
                  end: pageEnd,
                  total: report.total,
                })}
              </span>
            )}
            <div className="flex gap-2">
              {offset > 0 && (
                <Button asChild variant="secondary">
                  <a href={pageLink(Math.max(0, offset - FEEDBACK_PAGE_SIZE))}>{t('previous')}</a>
                </Button>
              )}
              {pageEnd < report.total && report.items.length > 0 && (
                <Button asChild variant="secondary">
                  <a href={pageLink(pageEnd)}>{t('next')}</a>
                </Button>
              )}
            </div>
          </div>
        )}
      </StudioSection>
    </div>
  );
}

export function FeedbackDetailView({
  detail,
  onRetry,
}: {
  detail: FeedbackDetail;
  onRetry: () => void;
}) {
  const pt = usePluginTranslation('ssf');
  const t = (key: string) => pt('administration.feedbackReview.' + key);
  const questions = new Map(detail.form_snapshot.map((question) => [question.id, question]));
  const questionTitle = (id: string) =>
    questions.get(id)?.question ?? (bundledQuestionIds.has(id) ? t('question.' + id) : id);
  const orderedAnswers = <T,>(answers: Record<string, T>) => {
    const order = new Set([...questions.keys(), ...Object.keys(answers)]);
    return Array.from(order, (key) => [key, answers[key]] as const).filter(
      (entry): entry is readonly [string, T] =>
        Object.prototype.hasOwnProperty.call(answers, entry[0])
    );
  };
  const numbers = orderedAnswers(detail.numeric_answers);
  const text = orderedAnswers(detail.text_answers);
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[2fr_1fr]">
      <div className="space-y-4">
        <StudioSection className={panel} title={t('ratings')}>
          {numbers.length ? (
            <dl className="divide-y divide-border-subtle">
              {numbers.map(([id, value]) => {
                const question = questions.get(id);
                return (
                  <div key={id} className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="min-w-0 break-words" dir="auto">
                      {questionTitle(id)}
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      {question?.max !== undefined
                        ? pt('administration.feedbackReview.score', { value, max: question.max })
                        : number(value)}
                    </dd>
                  </div>
                );
              })}
            </dl>
          ) : (
            <p>{t('noRatings')}</p>
          )}
        </StudioSection>
        {text.map(([id, original]) => {
          const translation = detail.translations[id];
          const originalLanguage = translation?.source_language ?? undefined;
          return (
            <StudioSection
              key={id}
              className={panel}
              title={<span dir="auto">{questionTitle(id)}</span>}
            >
              <p className="text-sm text-muted-foreground">
                {originalLanguage
                  ? pt('administration.feedbackReview.originalLanguage', {
                      language: languageName(originalLanguage, ''),
                    })
                  : t('original')}
              </p>
              <p
                className="whitespace-pre-wrap break-words rounded-lg bg-muted p-3"
                dir="auto"
                lang={originalLanguage}
              >
                {original}
              </p>
              {translation?.status === 'translated' && translation.text !== null ? (
                <>
                  <p className="text-sm text-muted-foreground">{t('german')}</p>
                  <p
                    className="whitespace-pre-wrap break-words rounded-lg bg-muted p-3"
                    lang="de"
                    dir="ltr"
                  >
                    {translation.text}
                  </p>
                </>
              ) : (
                translation?.status !== 'original_german' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm text-muted-foreground">{t('translationUnavailable')}</p>
                    <Button variant="secondary" onClick={onRetry}>
                      {t('retryTranslation')}
                    </Button>
                  </div>
                )
              )}
            </StudioSection>
          );
        })}
      </div>
      <StudioSection className={panel} title={t('submission')}>
        <dl className="space-y-3">
          {(
            [
              ['date', date(detail.created_at)],
              ['language', languageName(detail.locale, t('noLanguage'))],
              ['audience', t('audiences.' + detail.audience)],
              ['version', detail.form_version],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{t(label)}</dt>
              <dd className="break-all font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </StudioSection>
    </div>
  );
}
