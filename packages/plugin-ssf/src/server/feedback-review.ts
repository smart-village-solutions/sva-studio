import type { PluginServerExecutionHandler } from '@sva/plugin-sdk';
import {
  FEEDBACK_PAGE_SIZE,
  feedbackDays,
  feedbackId,
  feedbackLanguage,
  feedbackOffset,
} from '../feedback-review-contract.js';

const error = (status: number) =>
  Response.json({}, { status, headers: { 'Cache-Control': 'no-store' } });
const DAY_MS = 86_400_000;

export const readSsfFeedback: PluginServerExecutionHandler = async (context) => {
  if (
    context.scope !== 'tenant' ||
    !context.actor.instanceId ||
    !context.forwardSsfRecordingRequest
  )
    return error(403);

  const search = new URL(context.request.url).searchParams;
  const individualId = search.get('feedbackId');
  let path: string;
  if (individualId !== null) {
    const id = feedbackId.safeParse(individualId);
    if (!id.success) return error(400);
    path = '/' + id.data;
  } else {
    const days = feedbackDays.safeParse(search.get('days') ?? '30');
    const language = feedbackLanguage.optional().safeParse(search.get('language') ?? undefined);
    const offset = feedbackOffset.safeParse(search.get('offset') ?? '0');
    if (!days.success || !language.success || !offset.success) return error(400);
    const now = new Date();
    const params = new URLSearchParams({
      start: new Date(now.getTime() - Number(days.data) * DAY_MS).toISOString(),
      end: now.toISOString(),
      limit: String(FEEDBACK_PAGE_SIZE),
      offset: String(offset.data),
    });
    if (language.data) params.set('language', language.data);
    path = '/report?' + params.toString();
  }

  return context.forwardSsfRecordingRequest({ path, method: 'GET' });
};
