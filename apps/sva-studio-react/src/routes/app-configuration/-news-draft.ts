import {
  appConfigurationRegister,
  newsSections,
  sameProjection,
} from '@sva/sva-mainserver/app-configuration';
import type {
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
  NewsSectionEdit,
  NewsSectionKey,
  NewsSectionProjection,
} from '@sva/sva-mainserver';
import { displayValue } from './-module-fields';
import { loadedText, numberChange, numberError, textChange, type Text } from './-module-draft';
import type { DraftModule, Review } from './-module-form';
import { text } from './-module-page';
import { conflictRowsFor, type ConflictRow } from './-module-save';
import { dateFormatLabel, defaultDateFormat } from './-news-date-format';

/**
 * Draft of the news page (OpenSpec `add-app-news-configuration`). The sections are edited as a whole
 * list; `uid` tells them apart on the page, also after a move, and is never sent.
 */

export type Field = 'newsListDateFormat' | 'newsDetailDateFormat' | 'newsLimit' | 'newsSections';
export type Tab = 'display' | 'sections';
export type Section = NewsSectionEdit & { uid: string };
export type Draft = { listDate: Text; detailDate: Text; limit: Text; sections: Section[] };
/** Messages by field; those of a section by `<uid>.<key>`. */
export type Errors = Partial<Record<string, string>>;
type Changes = AppConfigurationSave['changes'];

const tabOf: Record<Field, Tab> = {
  newsListDateFormat: 'display',
  newsDetailDateFormat: 'display',
  newsLimit: 'display',
  newsSections: 'sections',
};
export const displayFields = (Object.keys(tabOf) as Field[]).filter(
  (field) => tabOf[field] === 'display'
);
const limitRule = appConfigurationRegister.newsLimit.save;

export const loadedSections = (
  fields: AppConfigurationFields | null | undefined
): NewsSectionProjection[] => {
  const stored = fields?.newsSections;
  return stored?.state === 'value' ? (stored.value as NewsSectionProjection[]) : [];
};

const initialDraft = (fields: AppConfigurationFields): Draft => ({
  listDate: loadedText(fields.newsListDateFormat),
  detailDate: loadedText(fields.newsDetailDateFormat),
  limit: loadedText(fields.newsLimit),
  sections: loadedSections(fields).map(({ fingerprint: _fingerprint, ...section }) => ({
    ...section,
    uid: sectionUid(section.origin),
  })),
});
export const sectionUid = (position: number) => `stored-${position}`;

/** Whether the saved sections are the ones of the draft, place by place. */
export const isSavedAs = (sections: readonly Section[], saved: readonly NewsSectionProjection[]) =>
  sections.length === saved.length &&
  sections.every((section, place) => !newsSections.changedKeys(section, saved[place]).length);

/** A date choice; the default shown without a value is no choice of its own. */
export const chosenDate = (value: string | undefined, loaded: Text) =>
  loaded === undefined && value === defaultDateFormat ? undefined : value;

const sent = ({ uid: _uid, ...section }: Section): NewsSectionEdit => section;

const sectionsChange = (
  sections: readonly Section[],
  loaded: readonly NewsSectionProjection[]
): Changes['newsSections'] => {
  const set = sections.map(sent);
  if (newsSections.isUnchanged(set, loaded)) return undefined;
  // Never an empty list: without a section, the key goes (decision 8).
  return set.length ? { set } : { remove: true };
};

const changesOf = (draft: Draft, initial: Draft, fields: AppConfigurationFields): Changes => {
  const changes = {
    newsListDateFormat: textChange(draft.listDate, initial.listDate, false),
    newsDetailDateFormat: textChange(draft.detailDate, initial.detailDate, false),
    newsLimit: numberChange(draft.limit, initial.limit, limitRule),
    newsSections: sectionsChange(draft.sections, loadedSections(fields)),
  };
  return Object.fromEntries(
    Object.entries(changes).filter(([, change]) => change !== undefined)
  ) as Changes;
};

export const sectionErrorKey = (uid: string, key: NewsSectionKey) => `${uid}.${key}`;
const sectionMessage = (key: NewsSectionKey, code: string) => {
  if (code === 'missingRequired')
    return text(key === 'title' ? 'news.errors.titleRequired' : 'news.errors.titleDetailRequired');
  return text('common.fieldError.textLength', { max: newsSections.maxText });
};

/** Section of a server error; its place in the request is its place on the page. */
export const sectionOfError = (error: AppConfigurationFieldError, sections: readonly Section[]) =>
  error.item && 'index' in error.item ? sections[error.item.index] : undefined;

/** Client checks with the rules of the server, and the errors of the last save. */
export const draftErrors = (
  draft: Draft,
  initial: Draft,
  fields: AppConfigurationFields,
  serverErrors: readonly AppConfigurationFieldError[]
): Errors => {
  const errors: Errors = {};
  const limit = numberError(draft.limit, initial.limit, limitRule);
  if (limit) errors.newsLimit = limit;
  for (const { index, key, code } of newsSections.check(
    draft.sections.map(sent),
    loadedSections(fields)
  )) {
    const section = draft.sections[index];
    if (section) errors[sectionErrorKey(section.uid, key)] = sectionMessage(key, code);
  }
  for (const error of serverErrors) {
    const section = sectionOfError(error, draft.sections);
    if (section && error.item && 'index' in error.item)
      errors[sectionErrorKey(section.uid, error.item.key as NewsSectionKey)] ??= sectionMessage(
        error.item.key as NewsSectionKey,
        error.code
      );
    else errors[error.field] ??= text('common.fieldError.invalidValue');
  }
  return errors;
};

export const sectionTitle = (section: Pick<Section, 'title' | 'origin'>) =>
  section.title?.trim() ||
  text(section.origin === null ? 'news.sections.newSection' : 'news.sections.untitled');

export const fieldLabel = (field: Field) =>
  ({
    newsListDateFormat: text('news.display.listDate'),
    newsDetailDateFormat: text('news.display.detailDate'),
    newsLimit: text('news.display.limit'),
    newsSections: text('news.sections.tab'),
  })[field];

const sectionTitles = (sections: readonly Pick<Section, 'title' | 'origin'>[]) =>
  sections.length ? sections.map(sectionTitle).join(', ') : text('common.noValueInline');

/** Headings that read like the compared ones although the sections differ say so. */
const withHint = (titles: string, compared: string) =>
  titles === compared ? text('news.sections.sameTitles', { titles }) : titles;

type Stored = AppConfigurationFields[keyof AppConfigurationFields];
const sectionsDisplay = (stored: Stored) =>
  stored?.state === 'unsupported'
    ? text('unsupported')
    : sectionTitles(loadedSections({ newsSections: stored } as AppConfigurationFields));

/** A projected value as words, for conflicts and differences between versions. */
export const newsDisplay = (field: Field, stored: Stored, compared: Stored = stored) => {
  if (field === 'newsSections')
    return sameProjection(stored, compared)
      ? sectionsDisplay(stored)
      : withHint(sectionsDisplay(stored), sectionsDisplay(compared));
  return displayValue(field, stored, (value) =>
    field === 'newsLimit' ? String(value) : dateFormatLabel(String(value))
  );
};

/** One row per field; the sections only offer the Mainserver state (contract, decision 8). */
export const conflictRows = (
  review: Review<Field> | undefined,
  fields: AppConfigurationFields,
  draft: Draft,
  changes: Changes
): ConflictRow[] => {
  if (!review) return [];
  const current = review.document.fields;
  const rows = conflictRowsFor({
    conflicts: review.conflicts.filter((field) => field !== 'newsSections'),
    loaded: fields,
    current,
    changes,
    label: fieldLabel,
    display: (field, value) => newsDisplay(field, value),
  });
  if (!review.conflicts.includes('newsSections')) return rows;
  return [
    ...rows,
    {
      fields: ['newsSections'],
      label: fieldLabel('newsSections'),
      loaded: newsDisplay('newsSections', fields.newsSections),
      mine: withHint(sectionTitles(draft.sections), sectionsDisplay(fields.newsSections)),
      mainserver: newsDisplay('newsSections', current?.newsSections, fields.newsSections),
      help: text('news.conflict.listHelp'),
      mainserverOnly: true,
    },
  ];
};

/** The news draft in the shared save flow. */
export const newsModule: DraftModule<Draft, Field, Tab> = {
  initialDraft,
  changesOf,
  isDirty: (draft, initial) => numberError(draft.limit, initial.limit, limitRule) !== undefined,
  tabOf,
};
