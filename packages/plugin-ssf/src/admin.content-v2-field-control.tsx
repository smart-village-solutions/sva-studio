import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Select, StudioField } from '@sva/studio-ui-react';
import { useId } from 'react';
import { EditorControl, type FieldKind } from './admin.content-v2-input.js';
import { SsfFieldHelp, type SsfHint } from './admin.field-help.js';
import type { SsfSupportedLanguagesCatalog } from './content-v2-admin-contracts.js';
import {
  type SsfInstallationContentV2Fields,
  type SsfRuntimeContentV2Fields,
} from './content-v2-contracts.js';
import { conversationEndTextFields } from './content-v2-editor-contracts.js';
type Path = readonly (string | number)[];
type FormValue = SsfInstallationContentV2Fields | SsfRuntimeContentV2Fields;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const readSsfV2Path = (value: unknown, path: Path): unknown =>
  path.reduce<unknown>(
    (current, segment) =>
      Array.isArray(current) && typeof segment === 'number'
        ? current[segment]
        : record(current) && typeof segment === 'string'
          ? current[segment]
          : undefined,
    value
  );
const readInheritedPath = (current: unknown, inherited: unknown, path: Path): unknown => {
  let source = current;
  let target = inherited;
  for (const segment of path) {
    if (typeof segment === 'number' && Array.isArray(source) && Array.isArray(target)) {
      const entry = source[segment] as { locale?: string; id?: string } | undefined;
      const identity = entry?.locale ?? entry?.id;
      source = entry;
      target = target.find(
        (candidate: { locale?: string; id?: string }) =>
          (candidate.locale ?? candidate.id) === identity
      );
    } else if (typeof segment === 'string' && record(source) && record(target)) {
      source = source[segment];
      target = target[segment];
    } else return undefined;
  }
  return target;
};

const setPath = (value: unknown, path: Path, next: unknown): unknown => {
  const [head, ...tail] = path;
  if (head === undefined) return next;
  if (Array.isArray(value) && typeof head === 'number') {
    return value.map((entry, index) => (index === head ? setPath(entry, tail, next) : entry));
  }
  if (record(value) && typeof head === 'string') {
    return { ...value, [head]: setPath(value[head], tail, next) };
  }
  throw new Error('ssf_v2_editor_path_invalid');
};

export const updateSsfV2Field = <T extends FormValue>(value: T, path: Path, next: unknown): T =>
  setPath(value, path, next) as T;

export type SsfV2EditorProps<T extends FormValue> = Readonly<{
  value: T;
  onChange: (value: T, resetPath?: Path) => void;
  inherited?: T;
  disabled: boolean;
  errors?: Readonly<Record<string, string>>;
}>;

const ContentField = <T extends FormValue>({
  root,
  onChange,
  inherited,
  disabled,
  errors,
  path,
  labelKey,
  hint,
  kind = 'text',
  nullable = false,
}: Readonly<
  SsfV2EditorProps<T> & {
    root: T;
    path: Path;
    labelKey: string;
    hint?: SsfHint;
    kind?: FieldKind;
    nullable?: boolean;
  }
>) => {
  const pt = usePluginTranslation('ssf');
  const value = readSsfV2Path(root, path);
  const inheritedValue =
    inherited === undefined ? undefined : readInheritedPath(root, inherited, path);
  const overridden = inherited !== undefined && !Object.is(value, inheritedValue);
  const id = `${useId()}-ssf-v2-${path.join('-')}`;
  const set = (next: unknown) => onChange(updateSsfV2Field(root, path, next));
  const error = errors?.[path.join('.')];
  const describedBy =
    [hint && `${id}-description`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="space-y-2" data-ssf-field={path.join('.')}>
      <StudioField
        id={id}
        label={pt(labelKey)}
        error={error}
        description={hint && <SsfFieldHelp hint={hint} />}
      >
        <EditorControl
          describedBy={describedBy}
          invalid={Boolean(error)}
          id={id}
          kind={kind}
          value={value}
          disabled={disabled}
          nullable={nullable}
          optional={['headline', 'minLabel', 'maxLabel', 'placeholder', 'maxLength', ...conversationEndTextFields].includes(
            String(path[path.length - 1])
          )}
          set={set}
        />
      </StudioField>
      {inherited !== undefined ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{pt(overridden ? 'v2.overridden' : 'v2.inherited')}</span>
          {overridden ? (
            <Button
              type="button"
              variant="tertiary"
              disabled={disabled}
              onClick={() => set(inheritedValue)}
            >
              {pt('fields.inherit')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export const SsfV2Field = <T extends FormValue>(
  props: Readonly<
    SsfV2EditorProps<T> & {
      path: Path;
      labelKey: string;
      hint?: SsfHint;
      kind?: FieldKind;
      nullable?: boolean;
    }
  >
) => <ContentField {...props} root={props.value} />;

/** One consistent labelled selector per independent multilingual content group. */
export const SsfLanguageVersionSelect = ({
  entries,
  selected,
  onSelect,
  catalog,
}: {
  entries: readonly { id: string; locale: string; name?: string }[];
  selected: string;
  onSelect: (id: string) => void;
  catalog: SsfSupportedLanguagesCatalog | null;
}) => {
  const pt = usePluginTranslation('ssf');
  const id = useId();
  return (
    <StudioField id={id} label={pt('administration.languageVersion')}>
      <Select id={id} value={selected} onChange={(event) => onSelect(event.currentTarget.value)}>
        {entries.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.locale
              ? `${entry.name || catalog?.languages[entry.locale]?.native || catalog?.languages[entry.locale.split('-')[0] ?? '']?.native || entry.locale} (${entry.locale})`
              : pt('administration.unfinishedLanguage')}
          </option>
        ))}
      </Select>
    </StudioField>
  );
};

/** Reveal a failed question after its owning language/tab has been selected, then focus it. */
export const focusSsfInvalidField = (
  container: HTMLElement | null,
  errors: Readonly<Record<string, string>>
) => {
  if (!container) return;
  const field = [...container.querySelectorAll<HTMLElement>('[data-ssf-field]')].find((node) => {
    const path = node.dataset.ssfField ?? '';
    const scope = node.closest<HTMLElement>('[data-ssf-scope]')?.dataset.ssfScope;
    return (errors[path] || (scope && errors[`${scope}.${path}`])) && !node.closest('[hidden]');
  });
  if (!field) return;
  let ancestor = field.parentElement;
  while (ancestor && ancestor !== container) {
    if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;
    ancestor = ancestor.parentElement;
  }
  field.querySelector<HTMLElement>('input,textarea,select,[contenteditable]')?.focus();
};
