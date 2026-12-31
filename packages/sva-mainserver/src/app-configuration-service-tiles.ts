import { z } from 'zod';

import {
  countBetween,
  httpsUrl,
  trimmedText,
  type AppConfigurationFieldKind,
  type ServiceTileProjection,
} from './app-configuration-kinds.js';
import type { AppConfigurationTileListField } from './app-configuration-list-fields.js';
import {
  appConfigurationRegister,
  type AppConfigurationField,
} from './app-configuration-register.js';

/**
 * Keys of a service tile that the voucher page edits (OpenSpec `add-app-vouchers-configuration`,
 * design „Feldregister“ and „Feldzustände je Kachelfeld“). Each key names its path inside the tile,
 * the field kind its projection follows, the rule for a changed value and whether it may be
 * removed. Every key takes effect from app 4.0.0, like the list itself.
 */

/** Sort orders of `GenericItemOrder` (Mainserver `generic_item_search.rb`); others are `unsupported`. */
export const genericItemOrders = [
  'createdAt_DESC',
  'createdAt_ASC',
  'updatedAt_DESC',
  'updatedAt_ASC',
  'publishedAt_DESC',
  'publishedAt_ASC',
  'publicationDate_DESC',
  'publicationDate_ASC',
  'id_DESC',
  'id_ASC',
  'title_DESC',
  'title_ASC',
] as const;
/** The orders the page offers (decision 7); any other `GenericItemOrder` is „Eigene Sortierung“. */
export const voucherOrderChoices = [
  'createdAt_DESC',
  'createdAt_ASC',
  'title_ASC',
  'title_DESC',
  'updatedAt_DESC',
] as const;

export type ServiceTileKeyEntry = {
  path: readonly string[];
  kind: Extract<AppConfigurationFieldKind, 'boolean' | 'number' | 'text' | 'url' | 'choice'>;
  save: z.ZodType;
  removable: boolean;
  options?: readonly string[];
  nullAsMissing?: true;
  /** Only whole numbers are readable; another number is `unsupported` (design table, `limit`). */
  integer?: true;
};

export const serviceTileKeys = {
  // Required once set: an emptied image is refused; a missing one may be set (design table).
  tile: { path: ['tile'], kind: 'url', save: httpsUrl, removable: false },
  accessibilityLabel: {
    path: ['accessibilityLabel'],
    kind: 'text',
    save: trimmedText(200),
    removable: false,
    nullAsMissing: true,
  },
  title: {
    path: ['params', 'title'],
    kind: 'text',
    // 1–200 like the screen reader text (Carsten, #2580).
    save: trimmedText(200),
    removable: true,
    nullAsMissing: true,
  },
  headerImage: { path: ['params', 'headerImage'], kind: 'url', save: httpsUrl, removable: true },
  showFilter: {
    path: ['params', 'showFilter'],
    kind: 'boolean',
    save: z.boolean(),
    removable: false,
    nullAsMissing: true,
  },
  limit: {
    path: ['params', 'queryVariables', 'limit'],
    kind: 'number',
    save: countBetween(1, 50),
    removable: true,
    nullAsMissing: true,
    integer: true,
  },
  // `null` stays its own state here (design table, column `null`).
  order: {
    path: ['params', 'queryVariables', 'order'],
    kind: 'choice',
    save: z.enum(voucherOrderChoices),
    removable: true,
    options: genericItemOrders,
  },
} as const satisfies Record<string, ServiceTileKeyEntry>;

export type ServiceTileKey = keyof typeof serviceTileKeys;
export const serviceTileKeyNames = Object.keys(serviceTileKeys) as ServiceTileKey[];

/** Whether a tile opens the voucher list; other tiles are only shown (decision 5). */
export const opensVoucherList = (target: ServiceTileProjection['target']) =>
  target.routeName === 'VoucherIndex' && target.query === 'vouchers';

/**
 * Address of a decision in a tile list: the whole list (`voucherTiles`) or one key of one tile
 * (`voucherTiles[2].title`, contract decision 8).
 */
export const serviceTileChoiceKey = (field: string, origin: number, key: ServiceTileKey) =>
  `${field}[${origin}].${key}`;
const choiceKeyPattern = /^([A-Za-z]+)\[(\d{1,4})\]\.([A-Za-z]+)$/u;

/** Whether a field holds a list of service tiles, changed tile by tile (decision 3). */
export const isAppConfigurationTileList = (field: string): field is AppConfigurationTileListField =>
  (appConfigurationRegister[field as AppConfigurationField] as { kind?: string } | undefined)
    ?.kind === 'serviceTiles';

/** Field a conflict decision belongs to: the field itself, or the tile list of `voucherTiles[2].title`. */
export const appConfigurationChoiceField = (choice: string) => choice.split('[', 1)[0] ?? choice;
export const parseServiceTileChoiceKey = (choice: string) => {
  const [, field, origin, key] = choiceKeyPattern.exec(choice) ?? [];
  if (!field || !origin || !key || !(key in serviceTileKeys)) return undefined;
  return { field, origin: Number(origin), key: key as ServiceTileKey };
};

/** The tile helpers the browser needs, as one export of the contract entry. */
export const serviceTiles = {
  keys: serviceTileKeys,
  orders: genericItemOrders,
  orderChoices: voucherOrderChoices,
  choiceKey: serviceTileChoiceKey,
  fieldOfChoice: appConfigurationChoiceField,
} as const;
