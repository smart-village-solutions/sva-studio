import { serviceTiles } from '@sva/sva-mainserver/app-configuration';
import type {
  AppConfigurationChange,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
} from '@sva/sva-mainserver';
import { text } from './-module-page';
import type { DraftModule, Review } from './-module-form';
import type { ConflictRow } from './-module-save';
import { integerDraft, textTooLong, urlErrorCode } from './-module-validation';

/**
 * Draft of the voucher page (OpenSpec `add-app-vouchers-configuration`): the edited keys per tile,
 * by the tile's `origin`. A key is in the draft once edited; `undefined` means emptied or removed.
 * Tiles are never added, removed or reordered (decision 4).
 */

type TileList = Extract<NonNullable<AppConfigurationFields['voucherTiles']>, { state: 'value' }>['value'];
export type Tile = TileList[number];
export type ServiceTileKey = keyof typeof serviceTiles.keys;
const { keys: serviceTileKeys, orderChoices: voucherOrderChoices, choiceKey: serviceTileChoiceKey } =
  serviceTiles;
type Value = string | boolean | undefined;
type TileDraft = Partial<Record<ServiceTileKey, Value>>;
export type Draft = Readonly<Record<number, TileDraft>>;
/** Messages by `<origin>.<key>`. */
export type Errors = Partial<Record<string, string>>;
/** What a conflict can concern: the whole list or one key of one tile (decision 3). */
type Conflict = 'voucherTiles' | `voucherTiles[${number}].${ServiceTileKey}`;
type Changes = AppConfigurationSave['changes'];

export const field = 'voucherTiles';
export const errorKey = (origin: number, key: ServiceTileKey) => `${origin}.${key}`;
export const tabId = (origin: number) => String(origin);

export const tilesOf = (fields: AppConfigurationFields | null | undefined): Tile[] => {
  const stored = fields?.voucherTiles;
  return stored?.state === 'value' ? (stored.value as Tile[]) : [];
};

/** A stored key as the control shows it: its value, `null` for `null` in the file, else `undefined`. */
const loadedOf = (tile: Tile, key: ServiceTileKey): Value | null => {
  const stored = tile[key];
  if (stored.state === 'null') return null;
  if (stored.state !== 'value') return undefined;
  return typeof stored.value === 'number' ? String(stored.value) : stored.value;
};

/** The control's value: the edit, or what was loaded. */
export const draftValue = (draft: Draft, tile: Tile, key: ServiceTileKey) => {
  const edits = draft[tile.origin];
  return edits && Object.hasOwn(edits, key) ? edits[key] : loadedOf(tile, key);
};

/** Tab label: list title, else screen-reader text, else „Kachel n“ (decision 1). */
export const tileLabel = (tile: Tile) => {
  const label = [tile.title, tile.accessibilityLabel].find(
    (stored) => stored.state === 'value' && String(stored.value).trim()
  );
  return label?.state === 'value'
    ? String(label.value)
    : text('vouchers.tileFallback', { n: tile.origin + 1 });
};

const limitRule = serviceTileKeys.limit.save;

/**
 * Whether an edited value is the loaded one again, exactly as stored (an emptied field equals a
 * stored `""`). Such a key is no change and is never checked: stock outside the rules, such as a
 * limit of 500 or a longer text, stays untouched (review of #2580; like events, decision 38).
 */
export const sameAsLoaded = (tile: Tile, key: ServiceTileKey, value: Value) => {
  const loaded = loadedOf(tile, key);
  return value === loaded || (value === undefined && loaded === '');
};

/** The change one edited key leads to; `undefined` when it is back at the loaded value or invalid. */
const keyChange = (tile: Tile, key: ServiceTileKey, value: Value): AppConfigurationChange | undefined => {
  if (sameAsLoaded(tile, key, value)) return undefined;
  const loaded = loadedOf(tile, key);
  if (typeof value === 'boolean') return value === loaded ? undefined : { set: value };
  const typed = value?.trim();
  if (!typed) return loaded === undefined ? undefined : { remove: true };
  if (key === 'limit') {
    const parsed = integerDraft(typed, limitRule);
    return parsed.value === undefined || String(parsed.value) === loaded
      ? undefined
      : { set: parsed.value };
  }
  return typed === loaded ? undefined : { set: typed };
};

const editsOf = (draft: Draft, tiles: readonly Tile[]) =>
  tiles.flatMap((tile) => {
    const edits = draft[tile.origin] ?? {};
    const changes = Object.fromEntries(
      (Object.keys(edits) as ServiceTileKey[]).flatMap((key) => {
        const change = keyChange(tile, key, edits[key]);
        return change ? [[key, change]] : [];
      })
    );
    return Object.keys(changes).length ? [{ origin: tile.origin, changes }] : [];
  });

const changesOf = (draft: Draft, _initial: Draft, fields: AppConfigurationFields): Changes => {
  const tiles = editsOf(draft, tilesOf(fields));
  return tiles.length ? { voucherTiles: { tiles } } : {};
};

/** A typed limit that is no whole number from 1 to 50 sends nothing, but is still unsaved. */
const invalidLimit = (value: Value) =>
  typeof value === 'string' && !!value.trim() && integerDraft(value, limitRule).error !== undefined;

/** Tiles with a change, also an invalid one that sends nothing. */
const touchedTiles = (draft: Draft, tiles: readonly Tile[]) => {
  const changed = new Set(editsOf(draft, tiles).map((edit) => edit.origin));
  return tiles.filter((tile) => {
    const limit = draft[tile.origin]?.limit;
    return changed.has(tile.origin) || (invalidLimit(limit) && !sameAsLoaded(tile, 'limit', limit));
  });
};

const keyMessage = (key: ServiceTileKey, value: Value): string | undefined => {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const typed = value.trim();
  if (key === 'tile' || key === 'headerImage') {
    const code = urlErrorCode(typed, serviceTileKeys[key].save);
    return code && text(`common.url.${code}`);
  }
  if (key === 'limit') {
    const parsed = integerDraft(typed, limitRule);
    return parsed.error && text('common.fieldError.numberRange', { min: 1, max: 50 });
  }
  if (key === 'title' || key === 'accessibilityLabel') {
    const max = textTooLong(typed, serviceTileKeys[key].save as never);
    return max === undefined ? undefined : text('common.fieldError.textLength', { max });
  }
  return undefined;
};

/** Client checks per edited key, the required screen-reader text and the errors of the last save. */
export const draftErrors = (
  draft: Draft,
  fields: AppConfigurationFields,
  serverErrors: readonly AppConfigurationFieldError[],
  reviewed: boolean
): Errors => {
  const errors: Errors = {};
  const tiles = tilesOf(fields);
  for (const tile of touchedTiles(draft, tiles)) {
    const edits = draft[tile.origin] ?? {};
    for (const key of Object.keys(edits) as ServiceTileKey[]) {
      if (sameAsLoaded(tile, key, edits[key])) continue;
      const message = keyMessage(key, edits[key]);
      if (message) errors[errorKey(tile.origin, key)] = message;
    }
    // Required on every changed tile; stock without a text does not block others (design table).
    // An unreadable stock text locks the tile: say so instead of asking for a locked field (decision 6).
    const label = draftValue(draft, tile, 'accessibilityLabel');
    if (tile.accessibilityLabel.state === 'unsupported')
      errors[errorKey(tile.origin, 'accessibilityLabel')] ??= text('vouchers.errors.labelUnreadable');
    else if (typeof label !== 'string' || !label.trim())
      errors[errorKey(tile.origin, 'accessibilityLabel')] ??= text('vouchers.errors.labelRequired');
  }
  for (const error of serverErrors) {
    if (!error.item || !('origin' in error.item)) continue;
    const key = errorKey(error.item.origin, error.item.key);
    if (reviewed) errors[key] ??= text('vouchers.errors.reloadAfterChange');
    else if (error.code === 'missingRequired') errors[key] ??= text('vouchers.errors.labelRequired');
    else errors[key] ??= text('common.fieldError.invalidValue');
  }
  return errors;
};

export const orderLabel = (value: string) =>
  (voucherOrderChoices as readonly string[]).includes(value)
    ? text(`vouchers.fields.order.options.${value}`)
    : text('vouchers.fields.order.custom', { value });

/** A projected tile key as words, for conflicts and differences between versions. */
export const keyDisplay = (key: ServiceTileKey, stored: Tile[ServiceTileKey] | undefined) => {
  if (!stored || stored.state === 'missing') return text('common.noValueInline');
  if (stored.state === 'unsupported') return text('unsupported');
  if (stored.state === 'null') return text('vouchers.fields.order.nullInline');
  if (key === 'showFilter') return text(stored.value ? 'common.on' : 'common.off');
  if (key === 'order') return orderLabel(String(stored.value));
  return String(stored.value);
};

export const keyLabel = (key: ServiceTileKey) => text(`vouchers.fields.${key}.label`);

const choicePattern = /^voucherTiles\[(\d+)\]\.(\w+)$/u;

/** Rows of the conflict card: one per tile key, or the whole list with only the Mainserver state. */
export const conflictRows = (
  review: Review<Conflict> | undefined,
  fields: AppConfigurationFields,
  changes: Changes
): ConflictRow[] => {
  if (!review) return [];
  const loaded = tilesOf(fields);
  const current = tilesOf(review.document.fields);
  const edits = changes.voucherTiles?.tiles ?? [];
  return review.conflicts.flatMap((conflict): ConflictRow[] => {
    if (conflict === field)
      return [
        {
          fields: [conflict],
          label: text('vouchers.conflict.list'),
          loaded: text('vouchers.conflict.listValue', { count: loaded.length }),
          mine: text('vouchers.conflict.listMine', { count: edits.length }),
          mainserver: text('vouchers.conflict.listCurrent', { count: current.length }),
          help: text('vouchers.conflict.listHelp'),
          mainserverOnly: true,
        },
      ];
    const match = choicePattern.exec(conflict);
    const tile = match ? loaded[Number(match[1])] : undefined;
    if (!match || !tile) return [];
    const key = match[2] as ServiceTileKey;
    const change = edits.find((edit) => edit.origin === tile.origin)?.changes[key];
    return [
      {
        fields: [serviceTileChoiceKey(field, tile.origin, key) as Conflict],
        label: text('vouchers.conflict.key', { tile: tileLabel(tile), field: keyLabel(key) }),
        loaded: keyDisplay(key, tile[key]),
        mine:
          !change || 'remove' in change
            ? text('common.noValueInline')
            : keyDisplay(key, { state: 'value', value: change.set } as Tile[ServiceTileKey]),
        mainserver: keyDisplay(key, current[tile.origin]?.[key]),
      },
    ];
  });
};

/** The voucher draft in the shared save flow. */
export const vouchersModule: DraftModule<Draft, Conflict, string> = {
  initialDraft: () => ({}),
  changesOf,
  isDirty: (draft) => Object.values(draft).some((edits) => invalidLimit(edits.limit)),
  tabOfError: (error) =>
    error.item && 'origin' in error.item ? tabId(error.item.origin) : undefined,
};
