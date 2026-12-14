import React from 'react';
import { StudioConfirmDialog } from '@sva/studio-ui-react';
import { appConfigurationRegister } from '@sva/sva-mainserver/app-configuration';
import { text } from './-module-page';
import { effectHelp, FormCard, ValueRow } from './-module-fields';
import { textTooLong, urlErrorCode } from './-module-validation';
import { changesOf, type Draft } from './-events-draft';
import { minAppVersionOf, type EventsTabProps } from './-events-tab';
import { ButtonSelect, FormIntroField, ReportNotices, TargetChoice } from './-events-report-parts';

/** Stored values that break the save rule are shown with a warning until changed (decision 10). */
const stockWarnings = ({ draft, initial }: EventsTabProps) => {
  const invalid = text('events.report.invalidStock');
  const { eventsSuggestionTitle: titleRule, eventsSuggestionUrl: urlRule } =
    appConfigurationRegister;
  return {
    title:
      initial.title !== undefined &&
      draft.title === initial.title &&
      textTooLong(initial.title, titleRule.save) !== undefined
        ? invalid
        : undefined,
    url:
      initial.url !== undefined &&
      draft.url === initial.url &&
      urlErrorCode(initial.url, urlRule.save) !== undefined
        ? invalid
        : undefined,
  };
};

/** The button group: one unreadable value locks all of it (contract; decision 10). */
const groupFields = [
  'eventsSuggestionButton',
  'eventsSuggestionTitle',
  'eventsSuggestionUrl',
  'eventsSuggestionFormIntro',
] as const;

/** Whether a choice drops the form intro: anything but „Unten, schwebend“ with the form. */
const dropsIntro = (draft: Draft) => draft.button !== 'bottom-floating' || draft.target === 'link';

/** What the tab shows for the current draft: one place for every visibility rule. */
export const reportView = ({ draft, initial, fields }: EventsTabProps) => {
  const unknown = groupFields.some((field) => fields[field]?.state === 'unsupported');
  const shown = draft.button !== 'none' || unknown;
  const formTarget = draft.button === 'bottom-floating' && draft.target === 'form';
  // A stored plain intro that the choice drops is shown as „Wird beim Speichern entfernt“, also
  // while the new choice is still incomplete (a link not typed yet).
  const choiceChanged = draft.button !== initial.button || draft.target !== initial.target;
  const plainStored = initial.formIntro.mode === 'text' && initial.formIntro.value !== undefined;
  const plainRemoved =
    draft.formIntro.mode === 'text' &&
    !formTarget &&
    (changesOf(draft, initial).eventsSuggestionFormIntro !== undefined ||
      (plainStored && choiceChanged));
  const introStored = (fields.eventsSuggestionFormIntro?.state ?? 'missing') !== 'missing';
  return {
    unknown,
    shown,
    formTarget,
    plainRemoved,
    // HTML stock, also while „Ersetzen“ is open, goes only after the question (review finding).
    htmlKept: initial.formIntro.mode === 'keep' && draft.formIntro.mode !== 'remove',
    introShown:
      draft.formIntro.mode === 'remove' ||
      plainRemoved ||
      (unknown && introStored) ||
      (shown && (formTarget || draft.formIntro.mode === 'keep')),
    legacy:
      !unknown &&
      draft.button === 'none' &&
      initial.button === 'none' &&
      (initial.title !== undefined || initial.url !== undefined),
  };
};

/** Tab „Veranstaltung melden“ (Figma frames 03 and 04; decisions 4, 5, 9 and 10). */
export function EventsReportTab({ tab }: { tab: EventsTabProps }) {
  const { draft, fields, errors } = tab;
  const [pending, setPending] = React.useState<Partial<Draft>>();
  const effect = tab.effectOf('eventsSuggestionButton');
  const { unknown, shown, formTarget, plainRemoved, htmlKept, introShown, legacy } =
    reportView(tab);
  const editable = tab.editableFor('eventsSuggestionButton') && !unknown;
  const warnings = stockWarnings(tab);
  // A choice that would drop HTML stock asks first (decision 4, „Einleitung des Formulars wird entfernt“).
  const choose = (next: Partial<Draft>) => {
    if (htmlKept && dropsIntro({ ...draft, ...next })) setPending(next);
    else tab.onChange(next);
  };
  return (
    <FormCard title={text('events.report.title')} description={text('events.report.description')}>
      <ValueRow
        label={text('events.report.introText')}
        help={effectHelp(tab.effectOf('eventsIntroText'), minAppVersionOf('eventsIntroText'), [
          text('events.report.introTextHelp'),
        ])}
        stored={fields.eventsIntroText}
        value={draft.introText}
        input="textarea"
        editable={tab.editableFor('eventsIntroText')}
        removable
        error={errors.eventsIntroText}
        difference={tab.differ('eventsIntroText')}
        onChange={(introText) => tab.onChange({ introText })}
      />
      <ReportNotices effect={effect} legacy={legacy} unknown={unknown} />
      <ButtonSelect
        value={draft.button}
        unknown={fields.eventsSuggestionButton?.state === 'unsupported'}
        help={effectHelp(effect, minAppVersionOf('eventsSuggestionButton'), [
          ...(draft.button === 'top' ? [text('events.report.buttonTopHelp')] : []),
        ])}
        editable={editable}
        difference={tab.differ('eventsSuggestionButton')}
        onChange={(button) => choose(button === 'top' ? { button, target: 'link' } : { button })}
      />
      {shown && (
        <>
          <ValueRow
            label={text('events.report.buttonTitle')}
            stored={fields.eventsSuggestionTitle}
            value={draft.title}
            input="text"
            editable={editable && tab.editableFor('eventsSuggestionTitle')}
            removable={false}
            warning={warnings.title}
            error={errors.eventsSuggestionTitle}
            difference={tab.differ('eventsSuggestionTitle')}
            onChange={(title) => tab.onChange({ title })}
          />
          <TargetChoice
            value={draft.target}
            formAllowed={draft.button !== 'top'}
            editable={editable}
            onChange={(target) => choose({ target })}
          />
          {draft.target === 'link' && (
            <ValueRow
              label={text('events.report.url')}
              help={text('events.report.urlHelp')}
              stored={fields.eventsSuggestionUrl}
              value={draft.url}
              input="url"
              editable={editable && tab.editableFor('eventsSuggestionUrl')}
              removable={false}
              warning={warnings.url}
              error={errors.eventsSuggestionUrl}
              difference={tab.differ('eventsSuggestionUrl')}
              onChange={(url) => tab.onChange({ url })}
            />
          )}
        </>
      )}
      {introShown && (
        <FormIntroField
          tab={tab}
          editable={editable && tab.editableFor('eventsSuggestionFormIntro')}
          formTarget={formTarget || unknown}
          removing={plainRemoved}
          onRequestRemove={() => setPending({})}
        />
      )}
      <StudioConfirmDialog
        open={pending !== undefined}
        title={text('events.report.removeTitle')}
        description={text('events.report.removeText')}
        confirmLabel={text('events.report.removeConfirm')}
        cancelLabel={text('events.report.removeCancel')}
        onConfirm={() => {
          tab.onChange({ ...pending, formIntro: { mode: 'remove' } });
          setPending(undefined);
        }}
        onCancel={() => setPending(undefined)}
      />
    </FormCard>
  );
}
