import { usePluginTranslation } from '@sva/plugin-sdk';
import { Checkbox, Input, RichTextHtmlEditor, Textarea } from '@sva/studio-ui-react';
import { useMemo } from 'react';
import { createSsfEditorLabels } from './admin.editor-labels.js';

export type FieldKind = 'text' | 'html' | 'url' | 'number' | 'checkbox' | 'textarea';

const parseInput = (
  raw: string,
  kind: FieldKind,
  nullable: boolean,
  optional: boolean
): unknown => {
  if (raw !== '') return kind === 'number' ? Number(raw) : raw;
  if (nullable) return null;
  return optional ? undefined : raw;
};

export const EditorControl = ({
  id,
  kind,
  value,
  disabled,
  nullable,
  describedBy,
  invalid,
  optional,
  set,
}: {
  id: string;
  kind: FieldKind;
  value: unknown;
  disabled: boolean;
  nullable: boolean;
  describedBy?: string;
  invalid?: boolean;
  optional: boolean;
  set: (value: unknown) => void;
}) => {
  const pt = usePluginTranslation('ssf');
  const richText = useMemo(() => createSsfEditorLabels(pt), [pt]);
  if (kind === 'html')
    return (
      <RichTextHtmlEditor
        describedBy={describedBy}
        id={id}
        value={typeof value === 'string' ? value : ''}
        disabled={disabled}
        onChange={set}
        {...richText}
      />
    );
  if (kind === 'checkbox')
    return (
      <Checkbox
        aria-describedby={describedBy}
        id={id}
        checked={value === true}
        disabled={disabled}
        onChange={(event) => set(event.currentTarget.checked)}
      />
    );
  if (kind === 'textarea')
    return (
      <Textarea
        aria-describedby={describedBy}
        id={id}
        value={typeof value === 'string' ? value : ''}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(event) => set(parseInput(event.currentTarget.value, kind, nullable, optional))}
      />
    );
  return (
    <Input
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      id={id}
      type={kind === 'number' ? 'number' : kind === 'url' ? 'url' : 'text'}
      value={value === null || value === undefined ? '' : String(value)}
      disabled={disabled}
      onChange={(event) => set(parseInput(event.currentTarget.value, kind, nullable, optional))}
    />
  );
};
