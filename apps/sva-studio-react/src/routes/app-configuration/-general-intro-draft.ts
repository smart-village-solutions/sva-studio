import { introSlides } from '@sva/sva-mainserver/app-configuration';
import type {
  AppConfigurationFields,
  AppConfigurationSave,
  IntroSlideEdit,
  IntroSlideKey,
  IntroSlideProjection,
} from '@sva/sva-mainserver';
import type { DraftModule } from './-module-form';
import { text } from './-module-page';
import type { Tab } from './-general-draft';

/**
 * Draft of the intro slides on the page „Allgemein“ (decision 7): the slides of `appIntroSlides` as
 * one list; `uid` tells them apart on the page, also after a move, and is never sent.
 */

type Changes = AppConfigurationSave['changes'];

export type Slide = IntroSlideEdit & { uid: string };
export type IntroDraft = { slides: Slide[] };

export const loadedSlides = (fields: AppConfigurationFields | null | undefined) => {
  const stored = fields?.introSlides;
  return stored?.state === 'value' ? (stored.value as IntroSlideProjection[]) : [];
};
export const slideUid = (position: number) => `slide-${position}`;
export const sent = ({ uid: _uid, ...slide }: Slide): IntroSlideEdit => slide;

const initialIntro = (fields: AppConfigurationFields): IntroDraft => ({
  slides: loadedSlides(fields).map(({ fingerprint: _fingerprint, ...slide }) => ({
    ...slide,
    uid: slideUid(slide.origin),
  })),
});

const introChanges = (draft: IntroDraft, fields: AppConfigurationFields): Changes => {
  const set = draft.slides.map(sent);
  return introSlides.isUnchanged(set, loadedSlides(fields)) ? {} : { introSlides: { set } };
};

export const introModule: DraftModule<IntroDraft, 'introSlides', Tab> = {
  initialDraft: initialIntro,
  changesOf: (draft, _initial, fields) => introChanges(draft, fields),
  tabOf: { introSlides: 'intro' },
  tabOfError: () => 'intro',
};

/** A new action leaves the privacy file only with the privacy action (decision 7). */
export const withAction = (slide: Slide, action: string | undefined): Slide => ({
  ...slide,
  onLeaveSlide: action,
  contentName: action === introSlides.privacyAction ? slide.contentName : undefined,
});

/** Moves a slide one place up or down; outside the list nothing happens. */
export const moveSlide = (slides: readonly Slide[], uid: string, step: -1 | 1) => {
  const from = slides.findIndex((slide) => slide.uid === uid);
  const to = from + step;
  if (from < 0 || to < 0 || to >= slides.length) return [...slides];
  const next = [...slides];
  const [moved] = next.splice(from, 1);
  if (moved) next.splice(to, 0, moved);
  return next;
};

export const slideErrorKey = (uid: string, key: IntroSlideKey) => `${uid}.${key}`;
/** Why the app does not show a stored slide, as one sentence (decision 7). */
export const slideProblemText = (slide: Partial<Record<IntroSlideKey, unknown>>) =>
  introSlides
    .problems(slide)
    .map((problem) => text(`general.intro.problems.${problem}`))
    .join(' ');

export const slideTitle = (slide: Pick<Slide, 'title'>, position: number) =>
  `${position + 1} · ${slide.title?.trim() || text('general.intro.untitled')}`;
