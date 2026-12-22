import React from 'react';
import { Badge, Select, StudioField } from '@sva/studio-ui-react';
import { introSlides, minAppVersionEffect } from '@sva/sva-mainserver/app-configuration';
import { text } from './-module-page';
import { effectHelp } from './-module-fields';
import { slideErrorKey, withAction, type Slide } from './-general-intro-draft';
import type { SlideContext } from './-general-intro-tab';

/**
 * „Beim Weiterblättern“ and, with the privacy action, the privacy file (decisions 7 and 12). A
 * value with a later minimum app version is greyed out in variants that end before it (contract,
 * decision 7); a stored unknown action stays as it is until another one is chosen.
 */
export function ActionField({
  slide,
  context,
  hint,
  onChange,
}: {
  slide: Slide;
  context: SlideContext;
  hint: string | undefined;
  onChange: (next: Partial<Slide>) => void;
}) {
  const id = React.useId();
  const { range, editable, errors, pages } = context;
  const privacyMin = introSlides.keys.onLeaveSlide.valueMinAppVersions?.[introSlides.privacyAction];
  const privacyEffect = minAppVersionEffect(range, privacyMin);
  const fileMin = introSlides.keys.contentName.minAppVersion;
  const fileEffect = minAppVersionEffect(range, fileMin);
  const known = !slide.onLeaveSlide || introSlides.actions.includes(slide.onLeaveSlide as never);
  const actionError = errors[slideErrorKey(slide.uid, 'onLeaveSlide')];
  const fileError = errors[slideErrorKey(slide.uid, 'contentName')];
  const actionHelp = [
    text('general.intro.fields.actionHelp'),
    ...(privacyEffect !== 'full'
      ? [text('general.intro.fields.privacyFrom', { version: privacyMin ?? '' })]
      : []),
    ...(hint ? [hint] : []),
  ].join(' ');
  const choices = pages ?? [];
  const fileOptions =
    slide.contentName && !choices.includes(slide.contentName)
      ? [slide.contentName, ...choices]
      : choices;
  return (
    <>
      <StudioField
        id={`${id}-action`}
        label={text('general.intro.fields.action')}
        description={actionHelp}
        descriptionId={`${id}-action-help`}
        error={actionError}
      >
        <Select
          id={`${id}-action`}
          value={slide.onLeaveSlide ?? ''}
          disabled={!editable}
          aria-describedby={`${id}-action-help`}
          aria-invalid={actionError ? true : undefined}
          onChange={(event) => onChange(withAction(slide, event.target.value || undefined))}
        >
          <option value="">{text('general.intro.actions.none')}</option>
          {introSlides.actions.map((action) => (
            <option
              key={action}
              value={action}
              disabled={action === introSlides.privacyAction && privacyEffect === 'none'}
            >
              {text(`general.intro.actions.${action}`)}
            </option>
          ))}
          {!known && <option value={slide.onLeaveSlide}>{slide.onLeaveSlide}</option>}
        </Select>
      </StudioField>
      {slide.onLeaveSlide === introSlides.privacyAction && (
        <StudioField
          id={`${id}-file`}
          label={text('general.intro.fields.file')}
          description={effectHelp(fileEffect, fileMin, [text('general.intro.fields.fileHelp')])}
          descriptionId={`${id}-file-help`}
          error={fileError}
        >
          <Select
            id={`${id}-file`}
            value={slide.contentName ?? ''}
            disabled={!editable || fileEffect === 'none' || pages === undefined}
            aria-describedby={`${id}-file-help`}
            aria-invalid={fileError ? true : undefined}
            onChange={(event) => onChange({ contentName: event.target.value || undefined })}
          >
            <option value="">{text('general.intro.fields.fileNone')}</option>
            {fileOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        </StudioField>
      )}
      {!known && <Badge variant="secondary">{text('general.intro.unknownAction')}</Badge>}
    </>
  );
}
