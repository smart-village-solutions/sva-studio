import {
  appConfigurationTarget,
  sameProjection,
  type AppConfigurationWritableField,
} from './app-configuration-register.js';
import type {
  AppConfigurationChange,
  AppConfigurationFieldError,
  AppConfigurationFields,
} from './app-configuration.js';

/** The four keys of the "Veranstaltung melden" button (events, decision 4). */
const buttonKeys = [
  'eventsSuggestionButton',
  'eventsSuggestionTitle',
  'eventsSuggestionUrl',
  'eventsSuggestionFormIntro',
] as const;
type ButtonKey = (typeof buttonKeys)[number];
type Changes = Partial<Record<AppConfigurationWritableField, AppConfigurationChange>>;

const writes = (field: ButtonKey, changes: Changes, current: AppConfigurationFields) => {
  const change = changes[field];
  return !!change && !sameProjection(current[field], appConfigurationTarget(field, change));
};

/** Value of a key after the changes; `undefined` = key absent or not a readable value. */
const valueAfter = (field: ButtonKey, changes: Changes, current: AppConfigurationFields) => {
  const change = changes[field];
  if (change) return 'remove' in change ? undefined : change.set;
  const stored = current[field];
  return stored?.state === 'value' ? stored.value : undefined;
};

/**
 * Key table of events (decision 4) on the merged result: a button needs a title, "Über der Liste"
 * needs a link, a link and a form intro exclude each other, and without a button no button key
 * stays. Checked only when the result writes one of the four keys, so an invalid or legacy stock
 * never blocks other fields. Server and browser use this one function.
 */
export const eventsSuggestionCheck = (
  changes: Changes,
  current: AppConfigurationFields
): AppConfigurationFieldError[] => {
  if (!buttonKeys.some((field) => writes(field, changes, current))) return [];
  const button = valueAfter('eventsSuggestionButton', changes, current);
  const title = valueAfter('eventsSuggestionTitle', changes, current);
  const url = valueAfter('eventsSuggestionUrl', changes, current);
  const formIntro = valueAfter('eventsSuggestionFormIntro', changes, current) !== undefined;
  const errors: AppConfigurationFieldError[] = [];
  if (button === undefined) {
    if (title !== undefined) errors.push({ field: 'eventsSuggestionTitle', code: 'invalidValue' });
    if (url !== undefined) errors.push({ field: 'eventsSuggestionUrl', code: 'invalidValue' });
    if (formIntro) errors.push({ field: 'eventsSuggestionFormIntro', code: 'invalidValue' });
    return errors;
  }
  if (!title) errors.push({ field: 'eventsSuggestionTitle', code: 'missingRequired' });
  if (button === 'top' && url === undefined)
    errors.push({ field: 'eventsSuggestionUrl', code: 'buttonNeedsUrl' });
  if (url !== undefined && formIntro)
    errors.push({ field: 'eventsSuggestionFormIntro', code: 'invalidValue' });
  return errors;
};
