import {
  appConfigurationRegister,
  minAppVersionEffect,
} from '@sva/sva-mainserver/app-configuration';
import type {
  AppConfigurationDocument,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
  AppVersionRange,
} from '@sva/sva-mainserver';
import { text } from './-module-page';
import type { ConflictRow } from './-module-save';

export type Field = 'weatherAlerts' | 'waterTemperatureUrl' | 'waterTemperatureSecret';
export type Tab = 'alerts' | 'water';
export type SecretDraft = { mode: 'keep' } | { mode: 'replace'; value: string } | { mode: 'remove' };
export type Draft = { alerts: boolean | undefined; url: string; secret: SecretDraft };
export type Errors = Partial<Record<Field, string>>;
export type Review = { document: AppConfigurationDocument; conflicts: Field[] };

export const tabOf: Record<Field, Tab> = {
  weatherAlerts: 'alerts',
  waterTemperatureUrl: 'water',
  waterTemperatureSecret: 'water',
};

export const initialDraft = (fields: AppConfigurationFields): Draft => {
  const alerts = fields.weatherAlerts;
  const url = fields.waterTemperatureUrl;
  return {
    alerts: alerts?.state === 'value' && typeof alerts.value === 'boolean' ? alerts.value : undefined,
    url: url?.state === 'value' && typeof url.value === 'string' ? url.value : '',
    secret: { mode: 'keep' },
  };
};

/** Effect of a field in the selected variant (module contract, decision 7). */
export const weatherFieldEffect = (range: AppVersionRange, field: Field) =>
  minAppVersionEffect(range, appConfigurationRegister[field].minAppVersion);

/** True when the editor emptied a stored address. */
export const isUrlCleared = (draft: Draft, initial: Draft) =>
  draft.url.trim() === '' && initial.url !== '';

/** True when the address differs from the loaded one; surrounding spaces do not count. */
const isUrlChanged = (draft: Draft, initial: Draft) => draft.url.trim() !== initial.url;

export const changesOf = (draft: Draft, initial: Draft, fields: AppConfigurationFields) => {
  const changes: AppConfigurationSave['changes'] = {};
  if (draft.alerts !== undefined && draft.alerts !== initial.alerts)
    changes.weatherAlerts = { set: draft.alerts };
  const url = draft.url.trim();
  if (isUrlChanged(draft, initial))
    changes.waterTemperatureUrl = url === '' ? { remove: true } : { set: url };
  // Clearing the address removes the key with it (weather, decision 16).
  if (isUrlCleared(draft, initial)) {
    if (fields.waterTemperatureSecret?.state === 'set') changes.waterTemperatureSecret = { remove: true };
  } else if (draft.secret.mode === 'replace') {
    changes.waterTemperatureSecret = { set: draft.secret.value };
  } else if (draft.secret.mode === 'remove') {
    changes.waterTemperatureSecret = { remove: true };
  }
  return changes;
};

const urlError = (value: string) => {
  if (value.length > 2048) return 'urlLength';
  // The URL parser would drop or encode these; the stored text must be the one that is checked.
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f\\]/u.test(value)) return 'urlCharacters';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'urlScheme';
  }
  if (url.protocol !== 'https:') return 'urlScheme';
  if (url.username || url.password) return 'urlCredentials';
  return appConfigurationRegister.waterTemperatureUrl.save.safeParse(value).success
    ? undefined
    : 'urlScheme';
};

const secretError = (value: string) => {
  if (value.length === 0) return 'secretEmpty';
  if (value.length > 1024) return 'secretLength';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/u.test(value)) return 'secretControl';
  // The register's save rule decides (visible ASCII, weather decision 28); the checks above only
  // pick the message.
  return appConfigurationRegister.waterTemperatureSecret.save.safeParse(value).success
    ? undefined
    : 'secretCharacters';
};

/**
 * The key's part of the server's combination rules, checked before saving so that the save
 * button only shows for a change the server can accept (weather, decisions 15, 16 and 31).
 */
const secretCodeOf = (draft: Draft, initial: Draft, stored: string | undefined) => {
  if (!isUrlChanged(draft, initial))
    return draft.secret.mode === 'replace' ? secretError(draft.secret.value) : undefined;
  // An unreadable key is never written, so its address stays as it is.
  if (stored === 'unsupported') return 'secretUnreadable';
  if (isUrlCleared(draft, initial)) return undefined;
  if (draft.secret.mode === 'replace') return secretError(draft.secret.value);
  // The stored key never goes to another address.
  return stored === 'set' && draft.secret.mode === 'keep' ? 'addressNeedsNewSecret' : undefined;
};

/** Client checks of the draft plus the field errors of the last save (weather, decisions 21/22). */
export const draftErrors = (
  draft: Draft,
  initial: Draft,
  fields: AppConfigurationFields,
  serverErrors: readonly AppConfigurationFieldError[]
): Errors => {
  const errors: Errors = {};
  const url = draft.url.trim();
  const urlCode = isUrlChanged(draft, initial) && url !== '' ? urlError(url) : undefined;
  if (urlCode) errors.waterTemperatureUrl = text(`weather.water.${urlCode}`);
  const secretCode = secretCodeOf(draft, initial, fields.waterTemperatureSecret?.state);
  if (secretCode) errors.waterTemperatureSecret = text(`weather.water.${secretCode}`);
  for (const error of serverErrors) {
    errors[error.field as Field] ??=
      error.code === 'invalidValue'
        ? text('common.fieldError.invalidValue')
        : text(`weather.water.${error.code}`);
  }
  return errors;
};

const stateText = (value: { state: string } | undefined, fallback: string) =>
  value?.state === 'unsupported' ? text('unsupported') : fallback;

const alertsText = (value: AppConfigurationFields['weatherAlerts']) =>
  value?.state === 'value'
    ? text(value.value ? 'weather.on' : 'weather.off')
    : stateText(value, text('common.notSetInline'));
const urlText = (value: AppConfigurationFields['waterTemperatureUrl']) =>
  value?.state === 'value' ? String(value.value) : stateText(value, text('common.notSetInline'));
const secretText = (value: AppConfigurationFields['waterTemperatureSecret']) =>
  value?.state === 'set'
    ? text('weather.water.secretSetInline')
    : stateText(value, text('weather.water.secretMissingInline'));

export const displayOf: Record<Field, (value: never) => string> = {
  weatherAlerts: alertsText,
  waterTemperatureUrl: urlText,
  waterTemperatureSecret: secretText,
};

const secretConflict = (
  review: Review,
  fields: AppConfigurationFields,
  changes: AppConfigurationSave['changes']
): ConflictRow => ({
  field: 'waterTemperatureSecret',
  label: text('weather.water.secretName'),
  loaded: secretText(fields.waterTemperatureSecret),
  mine: text(
    changes.waterTemperatureSecret && 'set' in changes.waterTemperatureSecret
      ? 'weather.water.conflictSecretMine'
      : 'weather.water.conflictSecretRemove'
  ),
  mainserver: text('weather.water.conflictSecretMainserver', {
    state: secretText(review.document.fields?.waterTemperatureSecret),
  }),
  help: text('weather.water.conflictSecretHelp'),
});

/** Rows of the conflict card; the key itself never appears (weather, decision 19). */
export const conflictRowsOf = (
  review: Review | undefined,
  fields: AppConfigurationFields,
  changes: AppConfigurationSave['changes']
): ConflictRow[] =>
  (review?.conflicts ?? []).map((field) => {
    if (field === 'waterTemperatureSecret') return secretConflict(review as Review, fields, changes);
    const show = displayOf[field] as (value: AppConfigurationFields[Field]) => string;
    const edited = changes[field];
    let mine = show(fields[field]);
    if (edited && 'remove' in edited) mine = text('common.notSetInline');
    else if (edited) mine = show({ state: 'value', value: edited.set } as AppConfigurationFields[Field]);
    return {
      field,
      label: text(field === 'weatherAlerts' ? 'weather.alerts.label' : 'weather.water.url'),
      loaded: show(fields[field]),
      mine,
      mainserver: show(review?.document.fields?.[field]),
    };
  });

/** Status line of the save bar (weather, decision 15). */
export const saveStatus = (state: {
  busy: boolean;
  review: boolean;
  conflicts: number;
  editable: boolean;
  dirty: boolean;
  invalid: boolean;
}) => {
  if (state.busy) return text('common.saving');
  if (state.review && state.invalid) return text('common.unsavedInvalid');
  if (state.review) return text(state.conflicts ? 'common.conflictPending' : 'common.reviewPending');
  if (!state.editable) return text('common.noChanges');
  if (!state.dirty) return text('common.allSaved');
  return text(state.invalid ? 'common.unsavedInvalid' : 'common.unsaved');
};
