import {
  appConfigurationRegister,
  appConfigurationRestoring,
  introSlides,
} from '@sva/sva-mainserver/app-configuration';
import type {
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
  IntroSlideKey,
} from '@sva/sva-mainserver';
import { displayValue } from './-module-fields';
import { loadedText, type Text } from './-module-draft';
import type { DraftModule, Review } from './-module-form';
import { text } from './-module-page';
import { conflictRowsFor, type ConflictRow } from './-module-save';
import { urlErrorCode } from './-module-validation';
import {
  loadedSlides,
  sent,
  slideErrorKey,
  slideTitle,
  type IntroDraft,
  type Slide,
} from './-general-intro-draft';

/**
 * Drafts of the page „Allgemein“ (OpenSpec `add-app-general-configuration`): the location settings
 * and the intro switch in `globalSettings`, the slides in `appIntroSlides`. Both documents are saved
 * together (contract, decision 11); each has its own draft module.
 */

type Changes = AppConfigurationSave['changes'];
type Stored = AppConfigurationFields[keyof AppConfigurationFields];
export type Tab = 'location' | 'intro';
/** Messages by field; a coordinate by `locationDefaultPosition.<lat|lng>`, a slide by `<uid>.<key>`. */
export type Errors = Partial<Record<string, string>>;

export type SettingsField =
  'locationService' | 'alternativeLocation' | 'locationDefaultPosition' | 'onboarding';
export type SettingsDraft = {
  /** Switch „Standortfunktionen der App“; off for `false`, `null` and no key. */
  location: boolean;
  /** `undefined` while no value is set: the app shows the button then. */
  alternative: boolean | undefined;
  latitude: Text;
  longitude: Text;
  onboarding: boolean | undefined;
};

const isOn = (stored: Stored) => stored?.state === 'value' && stored.value === true;
const storedBoolean = (stored: Stored) =>
  stored?.state === 'value' && typeof stored.value === 'boolean' ? stored.value : undefined;
const coordinatesOf = (stored: Stored) =>
  stored?.state === 'value' ? (stored.value as { lat: number; lng: number }) : undefined;

/** Keys of the switch object that the studio does not know; then it cannot be switched off. */
export const hasUnknownLocationContent = (fields: AppConfigurationFields) =>
  (fields.locationService as { unknownContent?: boolean } | undefined)?.unknownContent === true;

const initialSettings = (fields: AppConfigurationFields): SettingsDraft => {
  const position = coordinatesOf(fields.locationDefaultPosition);
  return {
    location: isOn(fields.locationService),
    alternative: storedBoolean(fields.alternativeLocation),
    latitude: position ? String(position.lat) : loadedText(fields.locationDefaultPosition),
    longitude: position ? String(position.lng) : undefined,
    onboarding: storedBoolean(fields.onboarding),
  };
};

/** A plain decimal number, with a decimal point or comma; no hex, exponent or separators. */
const decimal = /^[+-]?\d+(?:[.,]\d+)?$/;
/** A typed coordinate as a number; anything but a plain decimal number is `NaN` (review #2602). */
const coordinate = (value: Text) => {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const typed = value.trim();
  return decimal.test(typed) ? Number(typed.replace(',', '.')) : Number.NaN;
};
const positionRule = appConfigurationRegister.locationDefaultPosition.save;
const coordinateBounds = { lat: 90, lng: 180 } as const;

/** The same position as loaded, also typed differently („52,1“ for 52.1; review #2602). */
const samePosition = (draft: SettingsDraft, initial: SettingsDraft) =>
  (['latitude', 'longitude'] as const).every(
    (key) =>
      draft[key] === initial[key] ||
      (coordinate(draft[key]) !== undefined && coordinate(draft[key]) === coordinate(initial[key]))
  );

/** The fallback location as a change: both values, removed as a whole, or nothing (decision 5). */
const positionChange = (draft: SettingsDraft, initial: SettingsDraft) => {
  if (samePosition(draft, initial)) return undefined;
  const lat = coordinate(draft.latitude);
  const lng = coordinate(draft.longitude);
  if (lat === undefined && lng === undefined)
    return initial.latitude === undefined && initial.longitude === undefined
      ? undefined
      : ({ remove: true } as const);
  const parsed = positionRule.safeParse({ lat, lng });
  return parsed.success ? { set: parsed.data } : undefined;
};

/** Errors of a changed fallback location, per coordinate (Figma frame 05; decision 5). */
const positionErrors = (draft: SettingsDraft, initial: SettingsDraft): Errors => {
  if (!draft.location || samePosition(draft, initial)) return {};
  const values = { lat: coordinate(draft.latitude), lng: coordinate(draft.longitude) };
  if (values.lat === undefined && values.lng === undefined) return {};
  const problem = (key: 'lat' | 'lng') => {
    const value = values[key];
    const bound = coordinateBounds[key];
    if (value === undefined) return undefined;
    if (Number.isNaN(value) || value < -bound || value > bound)
      return text(`general.location.errors.${key}Range`);
    return value === 0 ? text('general.location.errors.zero') : undefined;
  };
  const errors: Errors = {};
  for (const key of ['lat', 'lng'] as const) {
    const other = key === 'lat' ? 'lng' : 'lat';
    // A missing half is named once the other half is right (Figma frame 05).
    const message =
      values[key] === undefined
        ? problem(other) === undefined
          ? text(`general.location.errors.${key}Missing`)
          : undefined
        : problem(key);
    if (message) errors[`locationDefaultPosition.${key}`] = message;
  }
  return errors;
};

const settingsChanges = (draft: SettingsDraft, initial: SettingsDraft): Changes => {
  const changes: Changes = {};
  if (draft.onboarding !== undefined && draft.onboarding !== (initial.onboarding ?? false))
    changes.onboarding = { set: draft.onboarding };
  // Off writes `false` and nothing below it (contract, decision 12: no values with „aus“).
  if (draft.location !== initial.location) changes.locationService = { set: draft.location };
  if (!draft.location) return changes;
  if (draft.alternative !== undefined && draft.alternative !== (initial.alternative ?? true))
    changes.alternativeLocation = { set: draft.alternative };
  const position = positionChange(draft, initial);
  if (position) changes.locationDefaultPosition = position;
  return changes;
};

/** Known values that switching off drops; the dialog names them (decision 3, Figma frame 05). */
export const valuesLostBySwitchOff = (fields: AppConfigurationFields) => [
  ...(fields.alternativeLocation?.state === 'value'
    ? [text('general.location.lostAlternative')]
    : []),
  ...(fields.locationDefaultPosition?.state === 'value'
    ? [text('general.location.lostFallback')]
    : []),
];

export const settingsModule: DraftModule<SettingsDraft, SettingsField, Tab> = {
  initialDraft: initialSettings,
  changesOf: (draft, initial) => settingsChanges(draft, initial),
  // A half-typed or invalid fallback location is unsaved, but sends nothing.
  isDirty: (draft, initial) => Object.keys(positionErrors(draft, initial)).length > 0,
  tabOf: {
    locationService: 'location',
    alternativeLocation: 'location',
    locationDefaultPosition: 'location',
    onboarding: 'intro',
  },
};

/** The message of a slide key; an image names the reason like the other address fields. */
const slideMessage = (key: IntroSlideKey, code: string, slide: Slide | undefined) => {
  if (code === 'missingRequired') return text(`general.intro.errors.${key}Required`);
  const url =
    key === 'image' && typeof slide?.image === 'string'
      ? urlErrorCode(slide.image.trim(), introSlides.imageRule)
      : undefined;
  if (url) return text(`common.url.${url}`);
  // Title and text fail only by their length (decision 16).
  const max = key === 'title' ? introSlides.maxTitle : introSlides.maxText;
  return text(`general.intro.errors.${key}Invalid`, { max });
};

/** Client checks with the rules of the server, and the errors of the last save. */
export const pageErrors = (
  settings: { draft: SettingsDraft; initial: SettingsDraft },
  intro: { draft: IntroDraft; fields: AppConfigurationFields } | undefined,
  serverErrors: readonly AppConfigurationFieldError[]
): Errors => {
  const errors: Errors = positionErrors(settings.draft, settings.initial);
  const slides = intro?.draft.slides ?? [];
  if (intro)
    for (const { index, key, code } of introSlides.check(
      slides.map(sent),
      loadedSlides(intro.fields)
    )) {
      const slide = slides[index];
      if (slide) errors[slideErrorKey(slide.uid, key)] = slideMessage(key, code, slide);
    }
  for (const error of serverErrors) {
    const slide = error.item && 'index' in error.item ? slides[error.item.index] : undefined;
    if (slide && error.item && 'index' in error.item)
      errors[slideErrorKey(slide.uid, error.item.key as IntroSlideKey)] ??= slideMessage(
        error.item.key as IntroSlideKey,
        error.code,
        slide
      );
    else
      errors[error.field] ??=
        error.code === 'invalidValue'
          ? text('common.fieldError.invalidValue')
          : text(`general.errors.${error.code}`);
  }
  return errors;
};

/* Labels and conflicts ---------------------------------------------------------------------- */

export type PageField = SettingsField | 'introSlides';
const locationGroup: SettingsField[] = [
  'locationService',
  'alternativeLocation',
  'locationDefaultPosition',
];

export const fieldLabel = (field: PageField) =>
  ({
    locationService: text('general.location.switch'),
    alternativeLocation: text('general.location.alternative'),
    locationDefaultPosition: text('general.location.fallback'),
    onboarding: text('general.intro.switch'),
    introSlides: text('general.intro.slides'),
  })[field];

const formatPosition = (value: unknown) => {
  const { lat, lng } = value as { lat: number; lng: number };
  return text('general.location.position', { lat, lng });
};
export const generalDisplay = (field: PageField, stored: Stored) => {
  if (field === 'introSlides')
    return stored?.state === 'unsupported'
      ? text('unsupported')
      : loadedSlides({ introSlides: stored } as AppConfigurationFields)
          .map((slide, place) => slideTitle(slide, place))
          .join(', ') || text('common.noValueInline');
  if (field === 'locationService')
    return stored?.state === 'value' && stored.value === true
      ? text('common.on')
      : text('common.off');
  return displayValue(field, stored, field === 'locationDefaultPosition' ? formatPosition : String);
};

/**
 * One row per decision: the location switch and its subfields as one group (contract, decision 12),
 * the slides only with the Mainserver state (contract, decision 8).
 */
export const conflictRows = (
  reviews: { settings?: Review<PageField>; intro?: Review<PageField> },
  documents: { settings: AppConfigurationFields; intro: AppConfigurationFields | undefined },
  changes: Changes,
  slides: readonly Slide[]
): ConflictRow[] => {
  // Each document has its own review; both may be pending at once (review #2602).
  const current = reviews.settings?.document.fields;
  const conflicts = (reviews.settings?.conflicts ?? []) as SettingsField[];
  // A conflict of the location group may come from another field of it: show that one too.
  const grouped = conflicts.some((field) => locationGroup.includes(field));
  const moved = grouped
    ? locationGroup.filter(
        (field) =>
          !conflicts.includes(field) &&
          generalDisplay(field, documents.settings[field]) !==
            generalDisplay(field, current?.[field])
      )
    : [];
  // „Meine Änderung“ shows what the save writes (decision 35): a named field comes back as loaded
  // when the server can restore it (same rule), otherwise it keeps the Mainserver value. A switch
  // turned off writes `false`, so its subfields then have no value.
  const switchedOff = (changes.locationService as { set?: unknown } | undefined)?.set === false;
  const shown = (field: SettingsField): Changes[SettingsField] | undefined => {
    if (switchedOff && field !== 'locationService') return { remove: true };
    if (appConfigurationRestoring(field, documents.settings[field])) return undefined;
    const stored = current?.[field];
    return stored?.state === 'value' ? ({ set: stored.value } as never) : { remove: true };
  };
  const mine: Changes = {
    ...changes,
    ...Object.fromEntries(
      moved.flatMap((field) => {
        const change = shown(field);
        return change ? [[field, change]] : [];
      })
    ),
  };
  const rows = conflictRowsFor({
    conflicts: [...moved, ...conflicts],
    loaded: documents.settings,
    current,
    changes: mine,
    label: fieldLabel,
    display: (field, value) => generalDisplay(field, value),
    groups: { 'app-general.locationService': text('general.location.title') },
  });
  // Nothing visible changed: the Mainserver changed keys the studio does not show (decision 3).
  const withHint = rows.map((row) =>
    grouped &&
    !moved.length &&
    row.fields.some((field) => locationGroup.includes(field as SettingsField)) &&
    row.loaded === row.mainserver
      ? { ...row, help: text('general.location.conflictUnknown') }
      : row
  );
  if (!reviews.intro?.conflicts.includes('introSlides')) return withHint;
  return [
    ...withHint,
    {
      fields: ['introSlides'],
      label: fieldLabel('introSlides'),
      loaded: generalDisplay('introSlides', documents.intro?.introSlides),
      mine: slides.map((slide, place) => slideTitle(slide, place)).join(', '),
      mainserver: generalDisplay('introSlides', reviews.intro.document.fields?.introSlides),
      help: text('general.intro.conflictHelp'),
      mainserverOnly: true,
    },
  ];
};
