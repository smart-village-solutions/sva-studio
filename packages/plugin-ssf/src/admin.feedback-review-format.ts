import { usePluginTranslation } from '@sva/plugin-sdk';

export const useFeedbackReviewText = () => {
  const pt = usePluginTranslation('ssf');
  return (key: string) => pt('administration.feedbackReview.' + key);
};

const locale = () =>
  typeof document === 'undefined' ? 'de' : document.documentElement.lang || 'de';
export const formatFeedbackNumber = (value: number) =>
  new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value);
export const formatFeedbackDate = (value: string) =>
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

export const canonicalRatingIds = ['translationQuality', 'performance', 'usability'] as const;
export const bundledQuestionIds = new Set<string>([
  ...canonicalRatingIds,
  'recommendation',
  'improvementIdeas',
]);
export const feedbackPanelClass = 'rounded-xl border border-border-subtle bg-card p-4';
