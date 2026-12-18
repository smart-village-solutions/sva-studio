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

type Projected = NonNullable<AppConfigurationFields[Field]>;

const missing = { state: 'missing' } as const;
const unsupported = { state: 'unsupported' } as const;
const valueOf = (value: unknown) => ({ state: 'value', value }) as Projected;
const isSourceList = (value: unknown): value is { genericType: string }[] =>
  Array.isArray(value) &&
  value.every(
    (item) => typeof (item as { genericType?: unknown } | null)?.genericType === 'string'
  );
const optionsOf = (field: Field) => (register[field] as { options?: readonly string[] }).options;

/** One projector per kind: a stored value other than `null` → its projection. */
const projectors: Record<AppConfigurationFieldKind, (stored: unknown, field: Field) => Projected> =
  {
    boolean: (stored) => (typeof stored === 'boolean' ? valueOf(stored) : unsupported),
    number: (stored) => (typeof stored === 'number' ? valueOf(stored) : unsupported),
    text: (stored) => (typeof stored === 'string' ? valueOf(stored) : unsupported),
    url: (stored) =>
      typeof stored !== 'string' ? unsupported : stored === '' ? missing : valueOf(stored),
    // The secret value never leaves the server.
    secret: (stored) =>
      typeof stored !== 'string' ? unsupported : stored === '' ? missing : { state: 'set' },
    choice: (stored, field) =>
      typeof stored === 'string' && optionsOf(field)?.includes(stored)
        ? valueOf(stored)
        : unsupported,
    htmlText: (stored) =>
      typeof stored === 'string'
        ? ({ state: 'value', ...htmlTextProjection(stored) } as Projected)
        : unsupported,
    readonlyList: (stored) =>
      isSourceList(stored) ? valueOf(stored.map((item) => item.genericType)) : unsupported,
  };

/** `null` counts as missing for URLs, secrets and fields whose module spec says so. */
const nullIsMissing = (field: Field) => {
  const entry = register[field] as { kind: AppConfigurationFieldKind; nullAsMissing?: true };
  return entry.kind === 'url' || entry.kind === 'secret' || entry.nullAsMissing === true;
};

const projectField = (field: Field, node: Node | undefined | null): Projected => {
  if (node === undefined) return missing;
  if (node === null) return unsupported;
  const stored: unknown = getNodeValue(node);
  if (stored === null) return nullIsMissing(field) ? missing : { state: 'null' };
  return projectors[register[field].kind](stored, field);
};

/** Projects every registered field of `document`; `null` if the file is not readable. */
export const readAppConfigurationFields = (
  raw: string,
  document: string
): AppConfigurationFields | null => {
  const root = parseConfiguration(raw);
  if (!root) return null;
  return Object.fromEntries(
    appConfigurationFieldsOf(document).map((field) => [
      field,
      projectField(field, readNode(root, register[field].path)),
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
