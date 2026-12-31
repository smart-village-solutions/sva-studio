import { getNodeValue, type Node } from 'jsonc-parser';

import { htmlTextProjection } from '../app-configuration-html-text.js';
import {
  appConfigurationDerivedFields,
  appConfigurationFieldsOf,
  appConfigurationRegister as register,
  type AppConfigurationDerivedField,
  type AppConfigurationField as Field,
  type AppConfigurationFieldKind,
} from '../app-configuration-register.js';
import type { AppConfigurationFields } from '../app-configuration.js';
import { parseConfiguration, readNode } from './app-configuration-json.js';
import { projectNewsSections } from './app-configuration-news-sections.js';
import { projectServiceTiles } from './app-configuration-service-tiles-projection.js';

type Projected = NonNullable<AppConfigurationFields[Field]>;
/** What a projector needs to know about a field or a tile key. */
type Projectable = {
  kind: AppConfigurationFieldKind;
  options?: readonly string[];
  nullAsMissing?: true;
  integer?: true;
};

const missing = { state: 'missing' } as const;
const unsupported = { state: 'unsupported' } as const;
const valueOf = (value: unknown) => ({ state: 'value', value }) as Projected;
const isSourceList = (value: unknown): value is { genericType: string }[] =>
  Array.isArray(value) &&
  value.every(
    (item) => typeof (item as { genericType?: unknown } | null)?.genericType === 'string'
  );

/** One projector per kind: a stored value other than `null` → its projection. */
const projectors: Record<
  Exclude<AppConfigurationFieldKind, 'serviceTiles' | 'newsSections'>,
  (stored: unknown, entry: Projectable) => Projected
> = {
  boolean: (stored) => (typeof stored === 'boolean' ? valueOf(stored) : unsupported),
  number: (stored, entry) =>
    typeof stored === 'number' && (!entry.integer || Number.isInteger(stored))
      ? valueOf(stored)
      : unsupported,
  text: (stored) => (typeof stored === 'string' ? valueOf(stored) : unsupported),
  url: (stored) =>
    typeof stored !== 'string' ? unsupported : stored === '' ? missing : valueOf(stored),
  // The secret value never leaves the server.
  secret: (stored) =>
    typeof stored !== 'string' ? unsupported : stored === '' ? missing : { state: 'set' },
  choice: (stored, entry) =>
    typeof stored === 'string' && entry.options?.includes(stored) ? valueOf(stored) : unsupported,
  htmlText: (stored) =>
    typeof stored === 'string'
      ? ({ state: 'value', ...htmlTextProjection(stored) } as Projected)
      : unsupported,
  readonlyList: (stored) =>
    isSourceList(stored) ? valueOf(stored.map((item) => item.genericType)) : unsupported,
};

/** `null` counts as missing for URLs, secrets and fields whose module spec says so. */
const nullIsMissing = (entry: Projectable) =>
  entry.kind === 'url' || entry.kind === 'secret' || entry.nullAsMissing === true;

/** Projection of a field or tile key from its node: absent, unreadable, `null` or a value. */
export const projectEntry = (entry: Projectable, node: Node | undefined | null): Projected => {
  if (node === undefined) return missing;
  if (node === null) return unsupported;
  if (entry.kind === 'serviceTiles') return projectServiceTiles(node) as Projected;
  if (entry.kind === 'newsSections') return projectNewsSections(node) as Projected;
  const stored: unknown = getNodeValue(node);
  if (stored === null) return nullIsMissing(entry) ? missing : { state: 'null' };
  return projectors[entry.kind](stored, entry);
};

/** Root of a document: a list when its field is the root itself (`voucherHome`), else an object. */
const rootOf = (document: string): 'array' | 'object' =>
  appConfigurationFieldsOf(document).some((field) => register[field].path.length === 0)
    ? 'array'
    : 'object';

/** Projects every registered field of `document`; `null` if the file is not readable. */
export const readAppConfigurationFields = (
  raw: string,
  document: string
): AppConfigurationFields | null => {
  const root = parseConfiguration(raw, rootOf(document));
  if (!root) return null;
  return Object.fromEntries(
    appConfigurationFieldsOf(document).map((field) => [
      field,
      projectEntry(register[field], readNode(root, register[field].path)),
    ])
  );
};

export type AppConfigurationDerive = Partial<
  Record<AppConfigurationDerivedField, (json: unknown) => boolean>
>;

/** Derived read fields of `document` (contract, decision 1); none if the file is unreadable. */
export const readAppConfigurationDerived = (
  raw: string,
  document: string,
  derive: AppConfigurationDerive
): Partial<Record<AppConfigurationDerivedField, boolean>> => {
  if (!parseConfiguration(raw)) return {};
  const json: unknown = JSON.parse(raw);
  return Object.fromEntries(
    (Object.keys(derive) as AppConfigurationDerivedField[])
      .filter((name) => appConfigurationDerivedFields[name].document === document)
      .map((name) => [name, derive[name]?.(json) === true])
  );
};
