import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Select } from '@sva/studio-ui-react';

import { languageName, useFeedbackReviewText } from './admin.feedback-review-format.js';
import {
  FEEDBACK_NO_LANGUAGE,
  FEEDBACK_REVIEW_PAGE,
  feedbackDays,
  type FeedbackReport,
} from './feedback-review-contract.js';

export const feedbackReviewPath = (params: URLSearchParams) => {
  const query = params.toString();
  return query ? FEEDBACK_REVIEW_PAGE + '?' + query : FEEDBACK_REVIEW_PAGE;
};

export function FeedbackFilters({
  report,
  filters,
  days,
  language,
}: {
  report?: FeedbackReport;
  filters: URLSearchParams;
  days: string;
  language?: string;
}) {
  const pt = usePluginTranslation('ssf');
  const reviewText = useFeedbackReviewText();
  const go = (key: 'days' | 'language', value: string) => {
    const next = new URLSearchParams(filters);
    next.delete('offset');
    if (value) next.set(key, value);
    else next.delete(key);
    window.location.assign(feedbackReviewPath(next));
  };
  const options = new Set(
    report?.language_options.map((option) => option.locale ?? FEEDBACK_NO_LANGUAGE)
  );
  if (language) options.add(language);
  const selectedLanguage = language ?? '';
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-40 space-y-1 text-sm font-medium">
        <span>{reviewText('language')}</span>
        <Select value={selectedLanguage} onChange={(event) => go('language', event.target.value)}>
          <option value="">{reviewText('allLanguages')}</option>
          {Array.from(options, (value) => (
            <option key={value} value={value}>
              {languageName(
                value === FEEDBACK_NO_LANGUAGE ? null : value,
                reviewText('noLanguage')
              )}
            </option>
          ))}
        </Select>
      </label>
      <label className="min-w-40 space-y-1 text-sm font-medium">
        <span>{reviewText('period')}</span>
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
          {reviewText('resetLanguage')}
        </Button>
      )}
    </div>
  );
}
