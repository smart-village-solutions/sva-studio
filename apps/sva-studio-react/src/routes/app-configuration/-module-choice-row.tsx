import React from 'react';
import { Badge, Button, Select } from '@sva/studio-ui-react';
import { text } from './-module-page';
import type { Stored } from './-module-fields';

/**
 * Choice row of the module pages: label, select, help, error and „Festlegung entfernen“. The caller
 * names the options, also a stored value outside the offered ones, so it stays selectable.
 */
export function ChoiceRow({
  label,
  badge,
  help,
  stored,
  value,
  shown = '',
  options,
  editable,
  error,
  difference,
  onChange,
}: {
  label: string;
  /** State of the stored value beside the label; „nicht unterstützt“ is added here. */
  badge?: string;
  help?: string;
  stored: Stored;
  /** The draft: `undefined` without a key, `null` for a `null` in the file. */
  value: string | null | undefined;
  /** Option shown while no value is set; empty asks to choose. */
  shown?: string;
  options: readonly { value: string; label: string }[];
  editable: boolean;
  error?: string;
  difference?: React.ReactNode;
  onChange: (value: string | undefined) => void;
}) {
  const id = React.useId();
  const unsupported = stored?.state === 'unsupported';
  const mark = unsupported ? text('unsupported') : badge;
  const note = unsupported ? text('unsupportedHelp') : help;
  const current = value ?? shown;
  const described = [mark && 'badge', note && 'help', error && 'error']
    .filter(Boolean)
    .map((key) => `${id}-${key}`)
    .join(' ');
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-select`} className="text-sm font-medium">
          {label}
        </label>
        {mark && (
          <Badge id={`${id}-badge`} variant="secondary">
            {mark}
          </Badge>
        )}
      </div>
      <Select
        id={`${id}-select`}
        value={current}
        disabled={!editable || unsupported}
        aria-invalid={error ? true : undefined}
        aria-describedby={described || undefined}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        {!current && <option value="">{text('common.conflict.choose')}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      {note && (
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {note}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
      {editable && !unsupported && value !== undefined && (
        <Button
          type="button"
          variant="tertiary"
          onClick={() => {
            onChange(undefined);
            // The button goes away with the value; focus stays in the row (WCAG 2.4.3).
            document.getElementById(`${id}-select`)?.focus();
          }}
        >
          {text('common.removeSetting')}
        </Button>
      )}
      {difference}
    </div>
  );
}
