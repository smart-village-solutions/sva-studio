import { applyEdits, getNodeValue, modify } from 'jsonc-parser';

import { paragraphsOf } from '../app-configuration-html-text.js';
import type { AppConfigurationValueField as Field } from '../app-configuration-list-fields.js';
import {
  appConfigurationRegister as register,
  appConfigurationTarget,
  sameProjection,
} from '../app-configuration-register.js';
import type {
  AppConfigurationChange as Change,
  AppConfigurationFields,
} from '../app-configuration.js';
import { nodeAt, nodeExists, removeIfEmpty } from './app-configuration-json.js';
import type { Effective, ModuleRules } from './app-configuration-rules-types.js';

/** The JSON written for a set value: HTML text as escaped paragraphs, everything else as typed. */
const storedValue = (field: Field, value: unknown) =>
  register[field].kind === 'htmlText' ? paragraphsOf(String(value)) : value;

/**
 * A key stored as `null` (or `""` for a URL) projects as missing; a removal of it must still
 * delete the key, so it is never skipped as unchanged.
 */
const isNullishStored = (raw: string, field: Field) => {
  const node = nodeAt(raw, register[field].path);
  const stored: unknown = node ? getNodeValue(node) : undefined;
  return stored === null || (stored === '' && register[field].kind !== 'text');
};

/** Writes the effective changes into `raw`, then removes containers left empty by a removal. */
export const writeFields = (
  raw: string,
  current: AppConfigurationFields,
  effective: Effective,
  modules: readonly ModuleRules[]
) => {
  let content = raw;
  const removed: (readonly string[])[] = [];
  for (const [field, change] of Object.entries(effective) as [Field, Change][]) {
    const { path } = register[field];
    const unchanged = sameProjection(current[field], appConfigurationTarget(field, change));
    if (register[field].kind !== 'secret' && !isNullishStored(raw, field) && unchanged) continue;
    if ('remove' in change && !nodeExists(content, path)) continue;
    const value = 'remove' in change ? undefined : storedValue(field, change.set);
    content = applyEdits(content, modify(content, [...path], value, {}));
    if ('remove' in change) removed.push(path);
  }
  for (const prune of modules.flatMap((module) => module.pruneOnRemove ?? []))
    if (removed.some((path) => prune.path.every((key, index) => path[index] === key)))
      content = removeIfEmpty(content, prune.path, prune.isEmptyKey);
  return content;
};
