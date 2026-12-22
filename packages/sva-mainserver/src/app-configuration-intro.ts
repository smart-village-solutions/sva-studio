import { z } from 'zod';

import { defineEntryList, type EntryError, type EntryKey } from './app-configuration-entry-list.js';
import { httpsUrl } from './app-configuration-url.js';

/**
 * Intro slides of the app in the file `appIntroSlides` (OpenSpec `add-app-general-configuration`,
 * decision 7): shape, edited keys and rules, used by the server and the page alike. Slides have no
 * identity; each names its index in the loaded list (`origin`).
 */

/** Actions of „Beim Weiterblättern“ the app knows (`initializationHelper.ts`, `Initializer`). */
export const introActions = [
  'locationService',
  'pushNotifications',
  'matomoTracking',
  'termsAndConditions',
] as const;
export const introPrivacyAction = 'termsAndConditions';

const slideShape = {
  title: z.string().optional(),
  text: z.string().optional(),
  image: z.string().optional(),
  onLeaveSlide: z.string().optional(),
  contentName: z.string().optional(),
};
/** Guards for changed slides (review #2181): texts the app shows on one screen, page names. */
const maxTitle = 200;
const maxText = 2000;
/** The name rule of Mainserver HTML pages (`service-static-pages.ts`, `nameSchema`). */
const pageName = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
const tooLong = (value: string | undefined, max: number) => (value?.trim().length ?? 0) > max;
const index = z.number().int().min(0).max(9999);

export const introSlideSchema = z
  .object({
    ...slideShape,
    origin: index,
    /** Hash of the whole stored slide: a foreign change of an unknown key changes the list too. */
    fingerprint: z.string(),
  })
  .strict();
export const introSlideEditSchema = z.object({ ...slideShape, origin: index.nullable() }).strict();
export type IntroSlideProjection = z.infer<typeof introSlideSchema>;
export type IntroSlideEdit = z.infer<typeof introSlideEditSchema>;

/** The edited keys; the special variants (`video`, `button`, `layout` …) are kept as stored. */
const keys = {
  title: { path: 'title', required: true },
  text: { path: 'text', required: true },
  image: { path: 'image', required: true },
  onLeaveSlide: {
    path: 'onLeaveSlide',
    required: false,
    untrimmed: true,
    // The privacy action works from app 4.1.0 (contract, decision 1: minimum per value).
    valueMinAppVersions: { [introPrivacyAction]: '4.1.0' },
  },
  contentName: { path: 'contentName', required: false, untrimmed: true, minAppVersion: '4.1.2' },
} satisfies Record<string, EntryKey>;
export type IntroSlideKey = keyof typeof keys;
export type IntroSlideError = EntryError<IntroSlideKey>;

/** A guard against runaway lists; the app sets no limit. */
const maxSlides = 50;

/** Why the app drops a stored slide (`appIntroValidator.ts`): texts must be texts, actions known. */
export type IntroSlideProblem = 'missingTitle' | 'missingText' | 'missingImage' | 'unknownAction';
const problems = (slide: Partial<Record<IntroSlideKey, unknown>>): IntroSlideProblem[] => [
  ...(typeof slide.title === 'string' ? [] : (['missingTitle'] as const)),
  ...(typeof slide.text === 'string' ? [] : (['missingText'] as const)),
  ...(typeof slide.image === 'string' ? [] : (['missingImage'] as const)),
  ...(!slide.onLeaveSlide || introActions.includes(slide.onLeaveSlide as never)
    ? []
    : (['unknownAction'] as const)),
];

/**
 * Rules for new and changed slides (decision 7): title, text and image are required, the image is
 * an https address without credentials, a new action is one the app knows and the privacy file
 * goes only with the privacy action.
 */
const checkEntry = (slide: IntroSlideEdit, changed: readonly IntroSlideKey[]) =>
  [
    changed.includes('title') && tooLong(slide.title, maxTitle) ? ('title' as const) : undefined,
    changed.includes('text') && tooLong(slide.text, maxText) ? ('text' as const) : undefined,
    changed.includes('image') && !httpsUrl.safeParse(slide.image ?? '').success
      ? ('image' as const)
      : undefined,
    changed.includes('onLeaveSlide') &&
    slide.onLeaveSlide !== undefined &&
    !introActions.includes(slide.onLeaveSlide as never)
      ? ('onLeaveSlide' as const)
      : undefined,
    changed.includes('contentName') &&
    !!slide.contentName &&
    (slide.onLeaveSlide !== introPrivacyAction ||
      slide.contentName.length > 255 ||
      !pageName.test(slide.contentName))
      ? ('contentName' as const)
      : undefined,
  ]
    .filter((key) => key !== undefined)
    .map((key) => ({ key, code: 'invalidValue' as const }));

export const introSlides = {
  ...defineEntryList<IntroSlideKey, IntroSlideEdit>(keys, {
    checkEntry,
    isSizeAllowed: (count, loadedCount) => count <= maxSlides || count <= loadedCount,
  }),
  maxSlides,
  maxTitle,
  maxText,
  problems,
  actions: introActions,
  privacyAction: introPrivacyAction,
} as const;
