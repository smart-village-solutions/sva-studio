import React from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Button, StudioDisclosure, StudioNotice } from '@sva/studio-ui-react';
import { appConfigurationRegister, introSlides } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationFields, AppVersionRange, IntroSlideKey } from '@sva/sva-mainserver';
import { readAppConfigurationHtmlPages } from '../../lib/app-configuration-sync-api';
import { text } from './-module-page';
import { effectHelp, FormCard, SwitchRow, ValueRow, type Effect } from './-module-fields';
import { ImageRow } from './-module-image';
import { ActionField } from './-general-intro-action';
import { type Errors, type SettingsDraft } from './-general-draft';
import {
  loadedSlides,
  moveSlide,
  slideErrorKey,
  slideProblemText,
  slideTitle,
  type IntroDraft,
  type Slide,
} from './-general-intro-draft';
import type { Follower } from './-follower-document';

/** Names of the Mainserver HTML pages for the privacy file (decision 12); only names, read-only. */
const useHtmlPages = (enabled: boolean) => {
  const read = useServerFn(readAppConfigurationHtmlPages);
  const [pages, setPages] = React.useState<string[] | undefined>();
  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    read({ data: {} })
      .then((result) => active && setPages(result.ok ? result.data : []))
      .catch(() => active && setPages([]));
    return () => {
      active = false;
    };
  }, [read, enabled]);
  return pages;
};

/**
 * The open slide. Slide ids follow the places in the file, so after a save (a new loaded state)
 * the open slide is found again by its place in the list before (review #2602).
 */
const useOpenSlide = (intro: { draft: IntroDraft; fields: AppConfigurationFields } | undefined) => {
  const [open, setOpen] = React.useState<string>();
  const fields = intro?.fields;
  const slides = intro?.draft.slides ?? [];
  const shown = React.useRef({ fields, slides });
  React.useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { fields, slides };
    if (before.fields === fields || open === undefined) return;
    const place = before.slides.findIndex((slide) => slide.uid === open);
    setOpen(place < 0 ? undefined : slides[place]?.uid);
  });
  return [open, setOpen] as const;
};

/** Part of a slide that takes the focus after the list changed. */
type SlideFocus = 'header' | 'up' | 'down';

export type SlideContext = {
  range: AppVersionRange;
  editable: boolean;
  errors: Errors;
  pages: string[] | undefined;
  chooseImage: (uid: string) => void;
};

/**
 * Reiter „Intro“ (Figma frame 02; decision 7): the intro switch of `globalSettings`, then the slides
 * of `appIntroSlides`. The slides follow their own file: missing, of other app versions or for all
 * app versions, each with its hint (contract, decisions 9 and 11).
 */
export function GeneralIntroTab({
  settings,
  settingsFields,
  onboardingEditable,
  onboardingEffect,
  onboardingDifference,
  follower,
  intro,
  introEditable,
  errors,
  chooseImage,
  onSettings,
  onIntro,
}: {
  settings: SettingsDraft;
  settingsFields: AppConfigurationFields;
  onboardingEditable: boolean;
  onboardingEffect: Effect;
  onboardingDifference?: React.ReactNode;
  follower: Follower;
  intro: { draft: IntroDraft; fields: AppConfigurationFields } | undefined;
  introEditable: boolean;
  errors: Errors;
  chooseImage: (uid: string) => void;
  onSettings: (next: Partial<SettingsDraft>) => void;
  onIntro: (next: Partial<IntroDraft>) => void;
}) {
  const [open, setOpen] = useOpenSlide(intro);
  const pages = useHtmlPages(follower.status === 'ready');
  return (
    <FormCard title={text('general.intro.title')} description={text('general.intro.description')}>
      <SwitchRow
        label={text('general.intro.switch')}
        help={effectHelp(onboardingEffect, appConfigurationRegister.onboarding.minAppVersion, [
          text('general.intro.switchHelp'),
        ])}
        value={settings.onboarding}
        stored={settingsFields.onboarding}
        editable={onboardingEditable}
        difference={onboardingDifference}
        onChange={(onboarding) => onSettings({ onboarding })}
      />
      <FollowerSlides
        follower={follower}
        intro={intro}
        context={{
          range: follower.status === 'ready' ? follower.range : ({} as AppVersionRange),
          editable: introEditable,
          errors,
          pages,
          chooseImage,
        }}
        open={open}
        onOpen={setOpen}
        onIntro={onIntro}
      />
    </FormCard>
  );
}

function FollowerSlides({
  follower,
  intro,
  context,
  open,
  onOpen,
  onIntro,
}: {
  follower: Follower;
  intro: { draft: IntroDraft; fields: AppConfigurationFields } | undefined;
  context: SlideContext;
  open: string | undefined;
  onOpen: (uid: string | undefined) => void;
  onIntro: (next: Partial<IntroDraft>) => void;
}) {
  const [focus, setFocus] = React.useState<{ uid: string; part: SlideFocus }>();
  // Without slides the focus goes to the note that replaces them (WCAG 2.4.3, review #2602).
  const emptyNote = React.useRef<HTMLParagraphElement>(null);
  const [focusEmpty, setFocusEmpty] = React.useState(false);
  React.useEffect(() => {
    if (!focusEmpty) return;
    emptyNote.current?.focus();
    setFocusEmpty(false);
  }, [focusEmpty]);
  if (follower.status === 'loading') return <p role="status">{text('common.loading')}</p>;
  if (follower.status === 'missing')
    return <StudioNotice tone="info" role="status" title={text('common.missingFile')} />;
  // The file exists but holds no list: not „missing“ (review #2602).
  if (follower.status === 'unreadable')
    return <StudioNotice tone="error" role="alert" title={text('general.intro.unreadable')} />;
  if (follower.status === 'error')
    return <StudioNotice tone="error" role="alert" title={text('loadError')} />;
  if (follower.status === 'mismatch')
    return <StudioNotice tone="info" role="status" title={text('common.page.otherVersions')} />;
  if (follower.status !== 'ready' || !intro) return null;
  if (intro.fields.introSlides?.state === 'unsupported')
    return (
      <StudioNotice tone="warning" title={text('unsupported')}>
        {text('unsupportedHelp')}
      </StudioNotice>
    );
  const { slides } = intro.draft;
  const loaded = loadedSlides(intro.fields);
  return (
    <section className="space-y-3" aria-label={text('general.intro.slides')}>
      {follower.allVersions && <StudioNotice tone="info" title={text('common.page.allVersions')} />}
      {slides.length === 0 && (
        <p ref={emptyNote} tabIndex={-1} className="text-sm text-muted-foreground">
          {text('general.intro.empty')}
        </p>
      )}
      {slides.map((slide, place) => (
        <SlideRow
          key={slide.uid}
          slide={slide}
          stored={introSlides.loadedOf(slide, loaded)}
          place={place}
          count={slides.length}
          context={context}
          open={open === slide.uid}
          onOpenChange={(next) => onOpen(next ? slide.uid : undefined)}
          onChange={(next) =>
            onIntro({
              slides: slides.map((entry) =>
                entry.uid === slide.uid ? { ...entry, ...next } : entry
              ),
            })
          }
          focus={focus?.uid === slide.uid ? focus.part : undefined}
          onFocused={() => setFocus(undefined)}
          onMove={(step) => {
            onIntro({ slides: moveSlide(slides, slide.uid, step) });
            setFocus({ uid: slide.uid, part: step < 0 ? 'up' : 'down' });
          }}
          onRemove={() => {
            // The focus goes to the slide that takes its place, or the one before (WCAG 2.4.3).
            const neighbour = slides[place + 1] ?? slides[place - 1];
            onIntro({ slides: slides.filter((entry) => entry.uid !== slide.uid) });
            setFocus(neighbour && { uid: neighbour.uid, part: 'header' });
            setFocusEmpty(!neighbour);
          }}
        />
      ))}
    </section>
  );
}

function SlideRow({
  slide,
  stored,
  place,
  count,
  context,
  open,
  onOpenChange,
  onChange,
  onMove,
  onRemove,
  focus,
  onFocused,
}: {
  slide: Slide;
  stored: Partial<Record<IntroSlideKey, unknown>> | undefined;
  place: number;
  count: number;
  context: SlideContext;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (next: Partial<Slide>) => void;
  onMove: (step: 1 | -1) => void;
  onRemove: () => void;
  focus: SlideFocus | undefined;
  onFocused: () => void;
}) {
  const { editable, errors } = context;
  const header = React.useRef<HTMLButtonElement>(null);
  const up = React.useRef<HTMLButtonElement>(null);
  const down = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (!focus) return;
    // At the edge the used button is disabled; its neighbour keeps the focus in the slide.
    const usable = (first: typeof up, second: typeof up) =>
      first.current?.disabled ? second.current : first.current;
    const targets = {
      header: () => header.current,
      up: () => usable(up, down),
      down: () => usable(down, up),
    };
    targets[focus]()?.focus();
    onFocused();
  }, [focus, onFocused]);
  const error = (key: IntroSlideKey) => errors[slideErrorKey(slide.uid, key)];
  const invalid = introSlides.keyNames.some((key) => error(key));
  // The stored slide as the app sees it; an edited one is checked by the save rules instead.
  const problem = stored ? slideProblemText(slide) : '';
  const last = place === count - 1;
  // The buttons repeat on every slide; their names say which slide they move (WCAG 2.4.6).
  const slideAction = (action: 'up' | 'down' | 'remove') =>
    text('general.intro.slideAction', {
      action: text(`general.intro.${action}`),
      slide: slideTitle(slide, place),
    });
  const lastHint =
    last && !!slide.onLeaveSlide && slide.onLeaveSlide !== introSlides.privacyAction
      ? text('general.intro.lastSlide')
      : undefined;
  return (
    <StudioDisclosure
      headerRef={header}
      title={slideTitle(slide, place)}
      badge={
        invalid ? text('common.tabError') : problem ? text('general.intro.notShown') : undefined
      }
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="space-y-4">
        {problem && (
          <StudioNotice tone="warning" title={text('general.intro.notShown')}>
            {problem}
          </StudioNotice>
        )}
        <ValueRow
          label={text('general.intro.fields.title')}
          help={text('general.intro.fields.titleHelp', { max: introSlides.maxTitle })}
          input="text"
          stored={undefined}
          value={slide.title}
          editable={editable}
          removable={false}
          error={error('title')}
          onChange={(title) => onChange({ title })}
        />
        <ValueRow
          label={text('general.intro.fields.text')}
          help={text('general.intro.fields.textHelp', { max: introSlides.maxText })}
          input="textarea"
          stored={undefined}
          value={slide.text}
          editable={editable}
          removable={false}
          error={error('text')}
          onChange={(value) => onChange({ text: value })}
        />
        <ImageRow
          label={text('general.intro.fields.image')}
          help={text('general.intro.fields.imageHelp')}
          stored={undefined}
          value={slide.image}
          editable={editable}
          removable
          error={error('image')}
          difference={null}
          onChoose={() => context.chooseImage(slide.uid)}
          onRemove={() => onChange({ image: undefined })}
          // The removed button goes away: the focus moves to „Bild auswählen“ (WCAG 2.4.3).
          onRemoved={(choose) => choose?.focus()}
        />
        <ActionField slide={slide} context={context} hint={lastHint} onChange={onChange} />
        {editable && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              className="w-[176px]"
              ref={up}
              disabled={place === 0}
              aria-label={slideAction('up')}
              onClick={() => onMove(-1)}
            >
              {text('general.intro.up')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="w-[176px]"
              ref={down}
              disabled={last}
              aria-label={slideAction('down')}
              onClick={() => onMove(1)}
            >
              {text('general.intro.down')}
            </Button>
            <Button
              type="button"
              variant="tertiary"
              className="w-[176px]"
              aria-label={slideAction('remove')}
              onClick={onRemove}
            >
              {text('general.intro.remove')}
            </Button>
          </div>
        )}
      </div>
    </StudioDisclosure>
  );
}
