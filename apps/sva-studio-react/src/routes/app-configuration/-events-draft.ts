import {
  appConfigurationRegister,
  eventsSuggestionCheck,
} from '@sva/sva-mainserver/app-configuration';
import type {
  AppConfigurationChange,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
} from '@sva/sva-mainserver';
import { text } from './-module-page';
import { displayValue } from './-module-fields';
import type { DraftModule, Review } from './-module-form';
import { conflictRowsFor, type ConflictRow } from './-module-save';
import { integerDraft, textTooLong, urlErrorCode } from './-module-validation';

/**
 * Draft of the events page (OpenSpec `add-app-events-configuration`). Texts are `undefined` when no
 * key is set and `null` for an untouched `null` in the file (decisions 2 and 3).
 */

export type Field =
  | 'eventsCalendarToggle'
  | 'eventsCalendarSubList'
  | 'eventsCalendarDotCount'
  | 'eventsLimit'
  | 'eventsDetailNumToRender'
  | 'eventsDetailShowMoreLabel'
  | 'eventsIntroText'
  | 'eventsSuggestionButton'
  | 'eventsSuggestionTitle'
  | 'eventsSuggestionUrl'
  | 'eventsSuggestionFormIntro';
export type Tab = 'list' | 'detail' | 'report';
export type Button = 'none' | 'top' | 'bottom-floating';
export type Target = 'link' | 'form';
/** The form intro: HTML stock stays untouched (`keep`) until replaced or removed (decision 5). */
export type FormIntro =
  | { mode: 'keep' }
  | { mode: 'text'; value: string | undefined }
  | { mode: 'replace'; value: string }
  | { mode: 'remove' };
type Text = string | null | undefined;
export type Draft = {
  calendarToggle: boolean | undefined;
  subList: boolean | undefined;
  dotCount: Text;
  limit: Text;
  numToRender: Text;
  showMoreLabel: Text;
  introText: string | undefined;
  button: Button;
  title: string | undefined;
  /** Both targets keep their values until saving; only the chosen one is written (decision 4). */
  target: Target;
  url: string | undefined;
  formIntro: FormIntro;
};
export type Errors = Partial<Record<Field, string>>;
type Changes = AppConfigurationSave['changes'];
type NumberField = 'eventsCalendarDotCount' | 'eventsLimit' | 'eventsDetailNumToRender';

export const tabOf: Record<Field, Tab> = {
  eventsCalendarToggle: 'list',
  eventsCalendarSubList: 'list',
  eventsCalendarDotCount: 'list',
  eventsLimit: 'list',
  eventsDetailNumToRender: 'detail',
  eventsDetailShowMoreLabel: 'detail',
  eventsIntroText: 'report',
  eventsSuggestionButton: 'report',
  eventsSuggestionTitle: 'report',
  eventsSuggestionUrl: 'report',
  eventsSuggestionFormIntro: 'report',
};

const numbers: readonly [keyof Draft & ('dotCount' | 'limit' | 'numToRender'), NumberField][] = [
  ['dotCount', 'eventsCalendarDotCount'],
  ['limit', 'eventsLimit'],
  ['numToRender', 'eventsDetailNumToRender'],
];

const valueOf = (fields: AppConfigurationFields, field: Field) => {
  const stored = fields[field];
  return stored?.state === 'value' ? stored.value : undefined;
};
const textOf = (fields: AppConfigurationFields, field: Field): Text => {
  if (fields[field]?.state === 'null') return null;
  const value = valueOf(fields, field);
  return value === undefined ? undefined : String(value);
};
const switchOf = (fields: AppConfigurationFields, field: Field) => {
  const value = valueOf(fields, field);
  return typeof value === 'boolean' ? value : undefined;
};
const isHtmlStock = (fields: AppConfigurationFields) => {
  const stored = fields.eventsSuggestionFormIntro;
  return stored?.state === 'value' && stored.html;
};

export const initialDraft = (fields: AppConfigurationFields): Draft => {
  const stored = valueOf(fields, 'eventsSuggestionButton');
  const button: Button = stored === 'top' || stored === 'bottom-floating' ? stored : 'none';
  const url = textOf(fields, 'eventsSuggestionUrl') ?? undefined;
  return {
    calendarToggle: switchOf(fields, 'eventsCalendarToggle'),
    subList: switchOf(fields, 'eventsCalendarSubList'),
    dotCount: textOf(fields, 'eventsCalendarDotCount'),
    limit: textOf(fields, 'eventsLimit'),
    numToRender: textOf(fields, 'eventsDetailNumToRender'),
    showMoreLabel: textOf(fields, 'eventsDetailShowMoreLabel'),
    introText: textOf(fields, 'eventsIntroText') ?? undefined,
    button,
    title: textOf(fields, 'eventsSuggestionTitle') ?? undefined,
    target: button === 'bottom-floating' && url === undefined ? 'form' : 'link',
    url,
    formIntro: isHtmlStock(fields)
      ? { mode: 'keep' }
      : { mode: 'text', value: textOf(fields, 'eventsSuggestionFormIntro') ?? undefined },
  };
};

/** Text without visible characters counts as emptied. */
const blankAsEmpty = (value: string | undefined) => (value?.trim() === '' ? undefined : value);

/** Stored text and draft are the same text; with `trim`, surrounding spaces do not count. */
const sameText = (draft: Text, initial: Text, trim: boolean) =>
  draft === initial ||
  (trim &&
    typeof draft === 'string' &&
    typeof initial === 'string' &&
    draft.trim() === initial.trim());

/**
 * A text change: emptied = removal, unchanged = nothing; `trim` where the save rule trims. Stock
 * with surrounding spaces stays as stored until the text itself changes (review finding).
 */
const textChange = (
  draft: Text,
  initial: Text,
  trim: boolean
): AppConfigurationChange | undefined => {
  if (sameText(draft, initial, trim)) return undefined;
  const next = typeof draft === 'string' && trim ? draft.trim() : draft;
  if (next === undefined || next === '')
    return initial === undefined ? undefined : { remove: true };
  return next === null ? undefined : { set: next };
};

const numberChange = (draft: Text, initial: Text, field: NumberField) => {
  if (typeof draft !== 'string' || draft === initial) return textChange(draft, initial, false);
  const parsed = integerDraft(draft, appConfigurationRegister[field].save);
  return parsed.value === undefined || draft.trim() === initial ? undefined : { set: parsed.value };
};

const put = (changes: Changes, field: Field, change: AppConfigurationChange | undefined) => {
  if (change) (changes as Record<string, AppConfigurationChange>)[field] = change;
};

const listAndDetail = (draft: Draft, initial: Draft, changes: Changes) => {
  if (draft.calendarToggle !== undefined && draft.calendarToggle !== initial.calendarToggle)
    changes.eventsCalendarToggle = { set: draft.calendarToggle };
  if (draft.subList !== undefined && draft.subList !== initial.subList)
    changes.eventsCalendarSubList = { set: draft.subList };
  for (const [key, field] of numbers)
    put(changes, field, numberChange(draft[key], initial[key], field));
  put(
    changes,
    'eventsDetailShowMoreLabel',
    textChange(draft.showMoreLabel, initial.showMoreLabel, true)
  );
};

/** Removal of a stored form intro; HTML stock only after the confirmation (decision 4). */
const introRemoval = (draft: Draft, initial: Draft): AppConfigurationChange | undefined => {
  if (initial.formIntro.mode === 'keep')
    return draft.formIntro.mode === 'remove'
      ? { remove: true, replaceHtml: true }
      : { remove: true };
  return initial.formIntro.mode === 'text' && initial.formIntro.value !== undefined
    ? { remove: true }
    : undefined;
};

const introChange = (draft: Draft, initial: Draft): AppConfigurationChange | undefined => {
  const intro = draft.formIntro;
  if (intro.mode === 'keep') return undefined;
  if (intro.mode === 'remove') return { remove: true, replaceHtml: true };
  // An empty "Ersetzen" is an error, not a removal: HTML stock goes only after the confirmation.
  if (intro.mode === 'replace')
    return intro.value.trim() === '' ? undefined : { set: intro.value, replaceHtml: true };
  const before = initial.formIntro.mode === 'text' ? initial.formIntro.value : undefined;
  // Stock without text (`""`, `<p> </p>`) counts as empty, so loading it changes nothing.
  return textChange(blankAsEmpty(intro.value), blankAsEmpty(before), false);
};

/** Keys per choice (decision 4); stored keys are removed only where the table says so. */
const buttonKeys = [
  'eventsSuggestionButton',
  'eventsSuggestionTitle',
  'eventsSuggestionUrl',
] as const;

const reportChanges = (draft: Draft, initial: Draft, changes: Changes) => {
  put(
    changes,
    'eventsIntroText',
    textChange(blankAsEmpty(draft.introText), blankAsEmpty(initial.introText), false)
  );
  const stored = (value: unknown) => (value === undefined ? undefined : { remove: true as const });
  if (draft.button === 'none') {
    // Legacy title and link without a button type stay until a button is chosen (decision 10).
    if (initial.button === 'none') return;
    changes.eventsSuggestionButton = { remove: true };
    put(changes, 'eventsSuggestionTitle', stored(initial.title));
    put(changes, 'eventsSuggestionUrl', stored(initial.url));
    put(changes, 'eventsSuggestionFormIntro', introRemoval(draft, initial));
    return;
  }
  if (draft.button !== initial.button) changes.eventsSuggestionButton = { set: draft.button };
  put(changes, 'eventsSuggestionTitle', textChange(draft.title, initial.title, true));
  if (draft.button === 'top' || draft.target === 'link') {
    put(changes, 'eventsSuggestionUrl', textChange(draft.url, initial.url, true));
    // A stored intro goes with the link choice, but untouched stock is no change (decision 10).
    const written = buttonKeys.some((field) => field in changes);
    if (written || draft.formIntro.mode === 'remove')
      put(changes, 'eventsSuggestionFormIntro', introRemoval(draft, initial));
  } else {
    put(changes, 'eventsSuggestionUrl', stored(initial.url));
    put(changes, 'eventsSuggestionFormIntro', introChange(draft, initial));
  }
};

export const changesOf = (draft: Draft, initial: Draft) => {
  const changes: Changes = {};
  listAndDetail(draft, initial, changes);
  reportChanges(draft, initial, changes);
  return changes;
};

/**
 * A typed number outside its bounds, an open "Ersetzen" or a changed target whose link is still
 * missing sends nothing, but is still unsaved (the target is no key of its own).
 */
const hasUnsentInput = (draft: Draft, initial: Draft) =>
  draft.formIntro.mode === 'replace' ||
  (draft.button !== 'none' && draft.target !== initial.target) ||
  numbers.some(([key, field]) => {
    const value = draft[key];
    return (
      typeof value === 'string' &&
      value !== initial[key] &&
      integerDraft(value, appConfigurationRegister[field].save).error !== undefined
    );
  });

/** Which button fields the choice shows and saves (decision 4: only the chosen target is saved). */
export const shownFields = (draft: Draft) => {
  const formTarget = draft.button === 'bottom-floating' && draft.target === 'form';
  return {
    title: draft.button !== 'none',
    url: draft.button !== 'none' && !formTarget,
    formIntro: formTarget,
  };
};

const fieldErrors = (draft: Draft, initial: Draft, errors: Errors) => {
  for (const [key, field] of numbers) {
    const value = draft[key];
    if (typeof value !== 'string' || value === initial[key]) continue;
    const { error } = integerDraft(value, appConfigurationRegister[field].save);
    if (error)
      errors[field] = text('common.fieldError.numberRange', {
        min: error.min ?? '',
        max: error.max ?? '',
      });
  }
  // Only fields the page shows and sends are checked; a hidden one must not block saving.
  const shown = shownFields(draft);
  const texts: [Field, Text, Text][] = [
    ['eventsDetailShowMoreLabel', draft.showMoreLabel, initial.showMoreLabel],
    ['eventsIntroText', draft.introText, initial.introText],
  ];
  if (shown.title) texts.push(['eventsSuggestionTitle', draft.title, initial.title]);
  if (shown.formIntro && (draft.formIntro.mode === 'text' || draft.formIntro.mode === 'replace'))
    texts.push(['eventsSuggestionFormIntro', draft.formIntro.value, undefined]);
  for (const [field, value, before] of texts) {
    const max =
      typeof value === 'string' && value !== before
        ? textTooLong(value, appConfigurationRegister[field].save as never)
        : undefined;
    if (max !== undefined) errors[field] = text('common.fieldError.textLength', { max });
  }
  const url = draft.url?.trim();
  const code =
    url && !sameText(draft.url, initial.url, true)
      ? urlErrorCode(url, appConfigurationRegister.eventsSuggestionUrl.save)
      : undefined;
  if (code && shown.url) errors.eventsSuggestionUrl = text(`common.url.${code}`);
};

const codeText: Partial<Record<string, string>> = {
  missingRequired: 'events.errors.titleRequired',
  buttonNeedsUrl: 'events.errors.urlRequired',
  htmlReplaceRequired: 'events.errors.htmlReplaceRequired',
};
const messageOf = (code: string) => text(codeText[code] ?? 'common.fieldError.invalidValue');

/**
 * Client checks plus the field errors of the last save. The key table is checked by the same
 * function as on the server, so no save button shows for a change it always refuses (decision 4).
 */
export const draftErrors = (
  draft: Draft,
  initial: Draft,
  fields: AppConfigurationFields,
  serverErrors: readonly AppConfigurationFieldError[],
  reviewed: boolean
): Errors => {
  const errors: Errors = {};
  fieldErrors(draft, initial, errors);
  // "Link öffnen" needs a link also below the list, where the app would otherwise open the form.
  if (draft.button === 'bottom-floating' && draft.target === 'link' && !draft.url?.trim())
    errors.eventsSuggestionUrl ??= text('events.errors.urlRequired');
  const changes = changesOf(draft, initial);
  for (const error of eventsSuggestionCheck(changes, fields))
    errors[error.field as Field] ??= messageOf(error.code);
  // HTML stock goes only with "Ersetzen" or the removal confirmation, as on the server (decision 5).
  const intro = changes.eventsSuggestionFormIntro;
  if (intro && !intro.replaceHtml && initial.formIntro.mode === 'keep')
    errors.eventsSuggestionFormIntro ??= messageOf('htmlReplaceRequired');
  if (draft.formIntro.mode === 'replace' && draft.formIntro.value.trim() === '')
    errors.eventsSuggestionFormIntro ??= text('events.errors.replaceEmpty');
  // After a conflict the server checks the merged Mainserver state, which the page does not show:
  // every rule error then asks for a reload (decision 12).
  for (const error of serverErrors)
    errors[error.field as Field] ??= reviewed
      ? text('events.errors.reloadAfterChange')
      : messageOf(error.code);
  return errors;
};

const labels: Record<Field, string> = {
  eventsCalendarToggle: 'events.list.toggle',
  eventsCalendarSubList: 'events.list.subList',
  eventsCalendarDotCount: 'events.list.dotCount',
  eventsLimit: 'events.list.limit',
  eventsDetailNumToRender: 'events.detail.numToRender',
  eventsDetailShowMoreLabel: 'events.detail.showMore',
  eventsIntroText: 'events.report.introText',
  eventsSuggestionButton: 'events.report.button',
  eventsSuggestionTitle: 'events.report.buttonTitle',
  eventsSuggestionUrl: 'events.report.url',
  eventsSuggestionFormIntro: 'events.report.formIntro',
};
export const fieldLabel = (field: Field) => text(labels[field]);

export const buttonLabel = (button: string) =>
  text(button === 'top' ? 'events.report.buttonTop' : 'events.report.buttonBottom');

/** A projected events value as words; the button type by its label. */
export const eventsDisplay = (
  field: Field,
  value: AppConfigurationFields[keyof AppConfigurationFields] | undefined
) =>
  displayValue(field, value, (raw) =>
    field === 'eventsSuggestionButton' ? buttonLabel(String(raw)) : String(raw)
  );

/** Rows of the conflict card: "Veranstaltung melden" is one decision (decision 9). */
export const conflictRows = (
  review: Review<Field> | undefined,
  fields: AppConfigurationFields,
  changes: Changes
): ConflictRow[] =>
  review
    ? conflictRowsFor({
        conflicts: review.conflicts,
        loaded: fields,
        current: review.document.fields,
        changes,
        label: fieldLabel,
        display: eventsDisplay,
        groups: { 'events.suggestion': text('events.report.title') },
      })
    : [];

/** The events draft in the shared save flow. */
export const eventsModule: DraftModule<Draft, Field, Tab> = {
  initialDraft,
  changesOf,
  isDirty: hasUnsentInput,
  tabOf,
};
