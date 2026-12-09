import { z } from 'zod';

export const FEEDBACK_REVIEW_PAGE = '/plugins/ssf/feedback-results' as const;
export const FEEDBACK_REVIEW_API = '/api/v1/plugins/ssf/feedback-review' as const;
export const FEEDBACK_PAGE_SIZE = 25;
export const FEEDBACK_NO_LANGUAGE = 'none';
const language = z
  .string()
  .regex(/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/u)
  .max(35);
export const feedbackLanguage = z.union([language, z.literal(FEEDBACK_NO_LANGUAGE)]);
export const feedbackId = z.uuid();
export const feedbackDays = z.enum(['7', '30', '90', '365']);
export const feedbackOffset = z.coerce.number().int().min(0).max(2_147_483_647);
const timestamp = z.iso.datetime({ offset: true });
const count = z.number().int().nonnegative();
const question = z.object({
  id: z.string(),
  type: z.enum(['rating', 'scale', 'longText']),
  question: z.string().optional(),
  min: z.number().int().optional(),
  max: z.number().int().optional(),
});
const feedbackSummary = z.object({
  feedback_id: feedbackId,
  created_at: timestamp,
  audience: z.enum(['guest', 'staff', 'installation']),
  locale: language.nullable(),
  form_version: z.string(),
  configuration_revision: z.string().nullable(),
  form_snapshot: z.array(question),
  translation_quality: z.number().int().nullable(),
  numeric_answers: z.record(z.string(), z.number().int()),
  has_improvements: z.boolean(),
});
const languageCount = z.object({ locale: language.nullable(), count });
const ratingCount = z.object({
  question_id: z.string(),
  kind: z.enum(['rating', 'scale']),
  minimum: z.number().int().min(0).max(10),
  maximum: z.number().int().min(1).max(10),
  score: z.number().int().min(0).max(10),
  count,
  question_label: z.string().nullable(),
});
export const feedbackReport = z.object({
  items: z.array(feedbackSummary),
  total: count,
  languages: z.array(languageCount),
  language_options: z.array(languageCount),
  ratings: z.array(ratingCount),
});
const feedbackTranslation = z.object({
  status: z.enum(['translated', 'original_german', 'unavailable']),
  source_language: language.nullable(),
  text: z.string().nullable(),
});
export const feedbackDetail = feedbackSummary.extend({
  text_answers: z.record(z.string(), z.string()),
  translations: z.record(z.string(), feedbackTranslation),
});
export type FeedbackReport = z.infer<typeof feedbackReport>;
export type FeedbackRating = z.infer<typeof ratingCount>;
export type FeedbackDetail = z.infer<typeof feedbackDetail>;
