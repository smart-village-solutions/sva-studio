// @vitest-environment jsdom
import { publishSessionAccessSnapshot } from '@sva/plugin-sdk';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { SsfFeedbackReviewPage } from '../src/admin.feedback-review-page.js';
import { readSsfFeedback } from '../src/server/feedback-review.js';

const id = '11111111-2222-4333-8444-555555555555';
const item = {
  feedback_id: id,
  created_at: '2026-12-09T09:42:00Z',
  audience: 'guest',
  locale: 'ar',
  form_version: 'v2',
  configuration_revision: null,
  form_snapshot: [
    { id: 'improvementIdeas', type: 'longText', question: 'Was können wir verbessern?' },
  ],
  translation_quality: 5,
  numeric_answers: {},
  has_improvements: true,
};
const access = {
  isResolved: true,
  subjectId: 'actor',
  instanceId: 'kassel',
  permissionActions: ['ssf.feedback.review'],
  assignedModules: ['ssf'],
  roles: [],
};
const fetchRequest = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchRequest);
  publishSessionAccessSnapshot(access);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('opens an audited individual answer and links back to the same period, language and page', async () => {
  window.history.replaceState(
    null,
    '',
    '/plugins/ssf/feedback-results?days=90&language=ar&offset=25&feedbackId=' + id
  );
  fetchRequest.mockResolvedValue(
    Response.json({
      ...item,
      text_answers: { improvementIdeas: 'كانت الترجمة واضحة.' },
      translations: {
        improvementIdeas: {
          status: 'translated',
          source_language: 'ar',
          text: 'Die Übersetzung war verständlich.',
        },
      },
    })
  );
  render(<SsfFeedbackReviewPage />);
  const original = await screen.findByText('كانت الترجمة واضحة.');
  const translated = screen.getByText('Die Übersetzung war verständlich.');
  expect(original.getAttribute('dir')).toBe('auto');
  expect(translated.getAttribute('lang')).toBe('de');
  expect(
    original.compareDocumentPosition(translated) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
  expect(screen.getByRole('link', { name: /\.back$/u }).getAttribute('href')).toBe(
    '/plugins/ssf/feedback-results?days=90&language=ar&offset=25'
  );
  expect(fetchRequest.mock.calls[0]?.[0]).toBe(
    '/api/v1/plugins/ssf/feedback-review?feedbackId=' + id
  );
});

it.each(['ar', 'de-x-private', 'en-u-ca-gregory'])(
  'shows language options and preserves the %s filter',
  async (locale) => {
    window.history.replaceState(
      null,
      '',
      '/plugins/ssf/feedback-results?days=7&language=' + locale
    );
    fetchRequest.mockResolvedValue(
      Response.json({
        items: [{ ...item, locale }],
        total: 32,
        language_options: [
          { locale, count: 32 },
          { locale: null, count: 7 },
        ],
        languages: [{ locale, count: 32 }],
        ratings: [],
      })
    );
    render(<SsfFeedbackReviewPage />);
    const filter = await screen.findByRole('combobox', { name: /\.language$/u });
    expect(within(filter).getByRole('option', { name: /\.noLanguage$/u })).toBeTruthy();
    expect((filter as HTMLSelectElement).value).toBe(locale);
    expect(fetchRequest.mock.calls[0]?.[0]).toBe(
      '/api/v1/plugins/ssf/feedback-review?days=7&language=' + locale
    );
    for (const link of screen.getAllByRole('link', { name: /openDated/u })) {
      expect(link.getAttribute('href')).toContain('days=7&language=' + locale + '&feedbackId=');
    }
  }
);

it('shows weighted averages separately for each configured scale and uses the saved scale for each response', async () => {
  window.history.replaceState(null, '', '/plugins/ssf/feedback-results');
  const rating = {
    question_id: 'translationQuality',
    kind: 'rating',
    minimum: 1,
    question_label: null,
  };
  fetchRequest.mockResolvedValue(
    Response.json({
      items: [
        {
          ...item,
          translation_quality: null,
          numeric_answers: { translationQuality: 9 },
          form_snapshot: [{ id: 'translationQuality', type: 'rating', min: 1, max: 10 }],
        },
      ],
      total: 6,
      language_options: [{ locale: 'ar', count: 6 }],
      languages: [{ locale: 'ar', count: 6 }],
      ratings: [
        { ...rating, maximum: 5, score: 2, count: 1 },
        { ...rating, maximum: 5, score: 4, count: 1 },
        { ...rating, maximum: 10, score: 5, count: 1 },
        { ...rating, maximum: 10, score: 9, count: 3 },
      ],
    })
  );
  render(<SsfFeedbackReviewPage />);
  expect(await screen.findByText('3 / 5')).toBeTruthy();
  expect(screen.getByText('8 / 10')).toBeTruthy();
  expect(screen.getByRole('cell', { name: '9 / 10' })).toBeTruthy();
});

it('refuses to contact the feedback API after permission is removed', () => {
  publishSessionAccessSnapshot({ ...access, permissionActions: [] });
  render(<SsfFeedbackReviewPage />);
  expect(screen.getByRole('alert').textContent).toContain('forbidden');
  expect(fetchRequest).not.toHaveBeenCalled();
});

it.each(['ar', 'de-x-private', 'en-u-ca-gregory'])(
  'forwards the valid %s filter and rejects unrelated query parameters',
  async (locale) => {
    const forward = vi.fn().mockResolvedValue(Response.json({ items: [], total: 0 }));
    const response = await readSsfFeedback({
      request: new Request(
        'https://studio.test/api/v1/plugins/ssf/feedback-review?days=7&tenant=other&language=' +
          locale
      ),
      pluginId: 'ssf',
      handlerId: 'ssf.feedback.review',
      sessionId: 'some-session',
      scope: 'tenant',
      pathParams: {},
      actor: { id: 'actor', instanceId: 'kassel', roles: [] },
      forwardSsfRecordingRequest: forward,
    });
    expect(response.status).toBe(200);
    const target = new URL(forward.mock.calls[0]?.[0].path, 'https://test');
    expect(target.pathname).toBe('/report');
    expect(target.searchParams.get('language')).toBe(locale);
    expect(target.searchParams.has('tenant')).toBe(false);
  }
);
