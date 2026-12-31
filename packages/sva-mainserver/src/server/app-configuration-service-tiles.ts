import { applyEdits, modify } from 'jsonc-parser';

import type { ServiceTileProjection } from '../app-configuration-kinds.js';
import type { AppConfigurationTileListField } from '../app-configuration-list-fields.js';
import { sameProjection } from '../app-configuration-register.js';
import {
  serviceTileChoiceKey,
  serviceTileKeys,
  type ServiceTileKey,
} from '../app-configuration-service-tiles.js';
import type {
  AppConfigurationChange,
  AppConfigurationConflict,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
  AppConfigurationTileListChange,
} from '../app-configuration.js';
import { parseConfiguration, readNode } from './app-configuration-json.js';
import {
  hasRepeatedOrigin,
  refusesWholeList,
  wholeListConflict,
  type ListOutcome,
  type ListStrategy,
} from './app-configuration-lists.js';

/**
 * Tile lists with a fixed structure (OpenSpec `add-app-vouchers-configuration`, decision 3;
 * contract, decision 8): the reconciliation per tile and key. Tiles are never added, removed or
 * reordered (decision 4).
 */

type Tile = ServiceTileProjection;
type Edit = AppConfigurationTileListChange['tiles'][number];
type Field = AppConfigurationTileListField;

const tilesOf = (projected: AppConfigurationFields[Field] | undefined) =>
  projected?.state === 'value' ? (projected.value as Tile[]) : undefined;

/** The projection a change of a tile key leads to. */
const targetOf = (change: AppConfigurationChange) =>
  'remove' in change ? { state: 'missing' } : { state: 'value', value: change.set };

const changesOf = (edit: Edit) =>
  Object.entries(edit.changes) as [ServiceTileKey, AppConfigurationChange][];

/**
 * Edits with only the keys that differ from the loaded tile. A key of a tile the baseline does not
 * know always counts, so the reconciliation refuses it.
 */
const changedServiceTileEdits = (field: Field, input: AppConfigurationSave): Edit[] => {
  const change = input.changes[field];
  if (!change) return [];
  const loaded = tilesOf(input.baseline[field]);
  return change.tiles
    .map((edit) => ({
      origin: edit.origin,
      changes: Object.fromEntries(
        changesOf(edit).filter(([key, keyChange]) => {
          const tile = loaded?.[edit.origin];
          return !tile || !sameProjection(tile[key], targetOf(keyChange));
        })
      ),
    }))
    .filter((edit) => Object.keys(edit.changes).length > 0);
};

/**
 * Checks changed keys against their rules; a changed value outside them is `invalid` at that tile
 * and key. Unchanged keys are never checked (contract, decision 6).
 */
const validateServiceTiles = (field: Field, input: AppConfigurationSave) => {
  const errors: AppConfigurationFieldError[] = [];
  const tiles = changedServiceTileEdits(field, input).map((edit) => {
    const changes: Partial<Record<ServiceTileKey, AppConfigurationChange>> = {};
    for (const [key, change] of changesOf(edit)) {
      const entry = serviceTileKeys[key];
      const parsed = 'remove' in change ? undefined : entry.save.safeParse(change.set);
      if ('remove' in change ? entry.removable : parsed?.success)
        changes[key] = parsed ? { set: parsed.data as never } : change;
      else errors.push({ field, code: 'invalidValue', item: { origin: edit.origin, key } });
    }
    return { origin: edit.origin, changes };
  });
  return { errors, change: tiles.length ? ({ tiles } as AppConfigurationTileListChange) : undefined };
};

const identitiesUnique = (tiles: readonly Tile[]) =>
  new Set(tiles.map((tile) => tile.identity)).size === tiles.length;

/** Same count, order and identity per index, each identity unique (decision 3). */
const sameStructure = (loaded: readonly Tile[], current: readonly Tile[]) =>
  loaded.length === current.length &&
  loaded.every((tile, index) => tile.identity === current[index]?.identity) &&
  identitiesUnique(loaded) &&
  identitiesUnique(current);

/** A tile that a request names twice or that the loaded list does not have. */
const invalidOrigin = (edits: readonly Edit[], loaded: readonly Tile[]) =>
  hasRepeatedOrigin(edits.map((edit) => edit.origin)) ||
  edits.some((edit) => edit.origin >= loaded.length);

/** Conflicts per key: changed in the Mainserver since loading and not to the same value. */
const keyConflicts = (
  field: Field,
  edits: readonly Edit[],
  loaded: readonly Tile[],
  current: readonly Tile[]
) =>
  edits.flatMap((edit) =>
    changesOf(edit)
      .filter(([key, change]) => {
        const stored = current[edit.origin]?.[key];
        return (
          !sameProjection(stored, loaded[edit.origin]?.[key]) &&
          !sameProjection(stored, targetOf(change))
        );
      })
      .map(([key]) => serviceTileChoiceKey(field, edit.origin, key) as AppConfigurationConflict)
  );

/** The screen-reader text is required on every tile that is changed (decision „Feldzustände“). */
const missingLabels = (field: Field, edits: readonly Edit[], current: readonly Tile[]) =>
  edits.flatMap((edit) => {
    if (edit.changes.accessibilityLabel) return [];
    const stored = current[edit.origin]?.accessibilityLabel;
    return stored?.state === 'value' && String(stored.value).trim()
      ? []
      : [{ field, code: 'missingRequired' as const, item: { origin: edit.origin, key: 'accessibilityLabel' as const } }];
  });

/**
 * Writes each changed key at its tile. A key already at its target (the Mainserver has my value) is
 * skipped; removing an absent key writes nothing. Missing containers (`queryVariables`) are created.
 */
const write = (raw: string, edits: readonly Edit[], current: readonly Tile[]) => {
  let content = raw;
  for (const edit of edits)
    for (const [key, change] of changesOf(edit)) {
      const tileNode = parseConfiguration(content, 'array')?.children?.[edit.origin];
      const node = tileNode ? readNode(tileNode, serviceTileKeys[key].path) : undefined;
      if ('remove' in change ? !node : sameProjection(current[edit.origin]?.[key], targetOf(change)))
        continue;
      const path = [edit.origin, ...serviceTileKeys[key].path];
      content = applyEdits(content, modify(content, path, 'remove' in change ? undefined : change.set, {}));
    }
  return content;
};

/**
 * Reconciles the edits of a tile list (decision 3). With the same structure and unique identities,
 * only the edited keys are checked and written; a key changed in the Mainserver as well is a
 * conflict with both choices. Otherwise the list rule of the contract holds: a list changed since
 * loading is a conflict of the whole list, decided only by „Stand im Mainserver übernehmen“.
 */
const reconcileServiceTiles = (
  field: Field,
  { current, revision, input }: Parameters<ListStrategy<Field>['reconcile']>[1]
): ListOutcome => {
  const loaded = tilesOf(input.baseline[field]);
  const stored = tilesOf(current[field]);
  if (!loaded || !stored) return { status: 'unsupported' };
  const edits = changedServiceTileEdits(field, input);
  if (invalidOrigin(edits, loaded)) return { status: 'rejected', reason: 'invalidOrigin' };
  if (edits.some((edit) => !loaded[edit.origin]?.editable))
    return { status: 'rejected', reason: 'tileNotEditable' };
  if (refusesWholeList(field, input)) return { status: 'rejected', reason: 'listConflict' };
  const unsupportedIn = (tiles: readonly Tile[]) =>
    edits.some((edit) =>
      Object.keys(edit.changes).some(
        (key) => tiles[edit.origin]?.[key as ServiceTileKey].state === 'unsupported'
      )
    );
  if (unsupportedIn(loaded)) return { status: 'unsupported' };
  const perKey = sameStructure(loaded, stored);
  if (!perKey && !sameProjection(loaded, stored))
    return wholeListConflict(field, { current, revision, input });
  // The identity holds the target, but `editable` comes from the caller's baseline: the
  // Mainserver state decides (decision 5).
  if (edits.some((edit) => !stored[edit.origin]?.editable))
    return { status: 'rejected', reason: 'tileNotEditable' };
  if (unsupportedIn(stored)) return { status: 'unsupported' };
  const choices = input.choices ?? {};
  const conflicts = keyConflicts(field, edits, loaded, stored);
  const effective = edits
    .map((edit) => ({
      origin: edit.origin,
      changes: Object.fromEntries(
        changesOf(edit).filter(
          ([key]) => choices[serviceTileChoiceKey(field, edit.origin, key)] !== 'mainserver'
        )
      ),
    }))
    .filter((edit) => Object.keys(edit.changes).length > 0);
  return {
    status: 'compared',
    conflicts,
    undecided: conflicts.some((key) => !choices[key]),
    errors: missingLabels(field, effective, stored),
    write: (content) => write(content, effective, stored),
  };
};

export const serviceTilesStrategy: ListStrategy<Field> = {
  isChanged: (field, input) => changedServiceTileEdits(field, input).length > 0,
  validate: validateServiceTiles,
  reconcile: reconcileServiceTiles,
};
