import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, StudioSection } from '@sva/studio-ui-react';

import {
  bundledQuestionIds,
  feedbackPanelClass as panel,
  formatFeedbackDate as date,
  formatFeedbackNumber as number,
  languageName,
  useFeedbackReviewText,
} from './admin.feedback-review-format.js';
import type { FeedbackDetail } from './feedback-review-contract.js';

export function FeedbackDetailView({
  detail,
  onRetry,
}: {
  detail: FeedbackDetail;
  onRetry: () => void;
}) {
  const pt = usePluginTranslation('ssf');
  const reviewText = useFeedbackReviewText();
  const questions = new Map(detail.form_snapshot.map((question) => [question.id, question]));
  const questionTitle = (id: string) =>
    questions.get(id)?.question ?? (bundledQuestionIds.has(id) ? reviewText('question.' + id) : id);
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
        <StudioSection className={panel} title={reviewText('ratings')}>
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
            <p>{reviewText('noRatings')}</p>
          )}
        </StudioSection>
        {text.map(([id, original]) => (
          <FeedbackTextAnswer
            key={id}
            title={questionTitle(id)}
            original={original}
            translation={detail.translations[id]}
            onRetry={onRetry}
          />
        ))}
      </div>
      <StudioSection className={panel} title={reviewText('submission')}>
        <dl className="space-y-3">
          {(
            [
              ['date', date(detail.created_at)],
              ['language', languageName(detail.locale, reviewText('noLanguage'))],
              ['audience', reviewText('audiences.' + detail.audience)],
              ['version', detail.form_version],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{reviewText(label)}</dt>
              <dd className="break-all font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </StudioSection>
    </div>
  );
}

function FeedbackTextAnswer({
  title,
  original,
  translation,
  onRetry,
}: {
  title: string;
  original: string;
  translation?: FeedbackDetail['translations'][string];
  onRetry: () => void;
}) {
  const pt = usePluginTranslation('ssf');
  const reviewText = useFeedbackReviewText();
  const originalLanguage = translation?.source_language ?? undefined;
  return (
    <StudioSection className={panel} title={<span dir="auto">{title}</span>}>
      <p className="text-sm text-muted-foreground">
        {originalLanguage
          ? pt('administration.feedbackReview.originalLanguage', {
              language: languageName(originalLanguage, ''),
            })
          : reviewText('original')}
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
          <p className="text-sm text-muted-foreground">{reviewText('german')}</p>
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
            <p className="text-sm text-muted-foreground">{reviewText('translationUnavailable')}</p>
            <Button variant="secondary" onClick={onRetry}>
              {reviewText('retryTranslation')}
            </Button>
          </div>
        )
      )}
    </StudioSection>
  );
}
