import React from 'react';
import { IconLock } from '@tabler/icons-react';
import { Badge, Button, Card, Input, StudioSwitch, Textarea } from '@sva/studio-ui-react';
import { appConfigurationRegister } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationField, AppConfigurationFields } from '@sva/sva-mainserver';
import { text } from './-module-page';

/**
 * Field rows shared by the module pages (events, decision 2; places, decision 6): label, control,
 * help text and, where usable, „Festlegung entfernen“. A missing value has no badge: the control
 * shows what the app does and the help text says it (Carsten, 14.12.2026, #2554); only
 * „nicht unterstützt“ and „Leer in der Datei“ get one.
 */

export type Effect = 'none' | 'partial' | 'full';
/** The projected state of a field, as far as the rows need it. */
export type Stored = { state: string } | undefined;

/** Card of one tab or area with title and description (events frames 01–04, places decision 7). */
export function FormCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="space-y-4 p-4 sm:p-6">
      <h2 className="text-base font-semibold leading-6 text-foreground">{title}</h2>
      <p className="text-sm text-muted-foreground">{description}</p>
      {children}
    </Card>
  );
}

/** A help line that names the app's behaviour without a value. */
export type HelpLine = string | { appDefault: string };

/**
 * Help text by effect (module contract, decision 7): app defaults only where the field fully takes
 * effect; otherwise „Wirkt erst ab App …“ at the end.
 */
export const effectHelp = (
  effect: Effect,
  minAppVersion: string | undefined,
  lines: readonly HelpLine[]
) =>
  [
    ...lines.flatMap((line) => {
      if (typeof line === 'string') return [line];
      return effect === 'full' ? [line.appDefault] : [];
    }),
    ...(effect === 'full' ? [] : [text('common.fromAppVersion', { version: minAppVersion ?? '' })]),
  ].join(' ');

/** Editable only with the right, in an unlocked variant where the field takes effect and is readable. */
export const fieldEditable = (editable: boolean, effect: Effect, stored: Stored) =>
  editable && effect !== 'none' && stored?.state !== 'unsupported';

/**
 * Switch with clickable title; a switch has no reset (places, decision 2; events, decision 2).
 * `value` is the draft: `undefined` while no value is set or chosen, shown as `fallback`.
 */
export function SwitchRow({
  label,
  help,
  value,
  fallback = false,
  stored,
  editable,
  difference,
  error,
  onChange,
}: {
  label: string;
  help: string;
  value: boolean | undefined;
  /** Position while `value` is `undefined`: what the app does without a value. */
  fallback?: boolean;
  stored: Stored;
  editable: boolean;
  difference?: React.ReactNode;
  /** A refusal of the server for this switch, e.g. of a combination rule (review #2602). */
  error?: string;
  onChange: (value: boolean) => void;
}) {
  const id = React.useId();
  const unsupported = stored?.state === 'unsupported';
  return (
    <div className="flex items-start gap-4">
      <StudioSwitch
        id={`${id}-switch`}
        checked={value ?? fallback}
        disabled={!editable}
        aria-describedby={error ? `${id}-help ${id}-error` : `${id}-help`}
        aria-invalid={error ? true : undefined}
        onCheckedChange={onChange}
      />
      <div className="min-w-0 flex-1 space-y-1 pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* A label, so a click on the title toggles the switch too. */}
          <label
            htmlFor={`${id}-switch`}
            className={`text-base font-semibold text-foreground${editable ? ' cursor-pointer' : ''}`}
          >
            {label}
          </label>
          {unsupported && <Badge variant="secondary">{text('unsupported')}</Badge>}
        </div>
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          {unsupported ? text('unsupportedHelp') : help}
        </p>
        {error && (
          <p id={`${id}-error`} className={noteClass.error}>
            {error}
          </p>
        )}
        {difference}
      </div>
    </div>
  );
}

const rowBadge = (stored: Stored, value: string | null | undefined) => {
  if (stored?.state === 'unsupported') return text('unsupported');
  return value === null ? text('common.emptyInFile') : undefined;
};

/**
 * Number, text or address row. `value` is the draft: a string, `null` for an untouched `null` in
 * the file („Leer in der Datei“), or `undefined` for no key (an empty control, its placeholder shows the app default). An emptied input
 * and „Festlegung entfernen“ both give `undefined` (events, decisions 2 and 3).
 */
export function ValueRow({
  label,
  help,
  stored,
  value,
  placeholder,
  input,
  unit,
  editable,
  removable,
  warning,
  error,
  difference,
  onChange,
}: {
  label: string;
  help?: string;
  stored: Stored;
  value: string | null | undefined;
  /** The app's behaviour without a value, shown while no key is set. */
  placeholder?: string;
  input: 'number' | 'text' | 'textarea' | 'url';
  unit?: string;
  editable: boolean;
  removable: boolean;
  /** Stock that breaks the save rule; it is checked only once changed (events, decision 10). */
  warning?: string;
  error?: string;
  difference?: React.ReactNode;
  onChange: (value: string | undefined) => void;
}) {
  const id = React.useId();
  const unsupported = stored?.state === 'unsupported';
  const badge = rowBadge(stored, value);
  const notes = {
    help: unsupported ? text('unsupportedHelp') : help,
    warning,
    error,
  };
  // Badge and unit are read out with the input, like the notes below it.
  const described = [
    ...(badge ? ['badge'] : []),
    ...(unit ? ['unit'] : []),
    ...(Object.keys(notes) as (keyof typeof notes)[]).filter((key) => notes[key]),
  ].map((key) => `${id}-${key}`);
  const control = {
    id: `${id}-input`,
    value: value ?? '',
    placeholder: value === undefined ? placeholder : undefined,
    disabled: !editable || unsupported,
    'aria-invalid': error ? (true as const) : undefined,
    'aria-describedby': described.length > 0 ? described.join(' ') : undefined,
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={control.id} className="text-sm font-medium">
          {label}
        </label>
        {badge && (
          <Badge id={`${id}-badge`} variant="secondary">
            {badge}
          </Badge>
        )}
      </div>
      <ValueControl
        control={control}
        input={input}
        unit={unit}
        unitId={`${id}-unit`}
        onChange={(next) => onChange(next === '' ? undefined : next)}
      />
      <RowNotes id={id} notes={notes} />
      {editable && removable && !unsupported && value !== undefined && (
        <Button
          type="button"
          variant="tertiary"
          onClick={() => {
            onChange(undefined);
            // The button goes away with the value; focus stays in the row (WCAG 2.4.3).
            document.getElementById(control.id)?.focus();
          }}
        >
          {text('common.removeSetting')}
        </Button>
      )}
      {difference}
    </div>
  );
}

type Control = {
  id: string;
  value: string;
  placeholder: string | undefined;
  disabled: boolean;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
};

/** Input or text area of a row; read-only inputs carry a lock like frame 06. */
function ValueControl({
  control,
  input,
  unit,
  unitId,
  onChange,
}: {
  control: Control;
  input: 'number' | 'text' | 'textarea' | 'url';
  unit: string | undefined;
  unitId: string;
  onChange: (value: string) => void;
}) {
  const inputMode = {
    number: 'numeric',
    url: 'url',
    text: undefined,
    textarea: undefined,
  } as const;
  return (
    <div className={`flex items-center gap-2${input === 'number' ? ' max-w-[480px]' : ''}`}>
      <div className="relative min-w-0 flex-1">
        {input === 'textarea' ? (
          <Textarea {...control} onChange={(event) => onChange(event.target.value)} />
        ) : (
          <Input
            {...control}
            type={input === 'url' ? 'url' : 'text'}
            inputMode={inputMode[input]}
            className={control.disabled ? 'pr-10' : undefined}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
        {control.disabled && input !== 'textarea' && (
          <IconLock
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          />
        )}
      </div>
      {unit && (
        <span id={unitId} className="shrink-0 text-sm text-muted-foreground">
          {unit}
        </span>
      )}
    </div>
  );
}

const noteClass = {
  help: 'text-xs text-muted-foreground',
  warning: 'text-xs text-status-warning-foreground',
  error: 'text-xs text-destructive',
} as const;

/** Help, warning and error lines below a row, each referenced by the control. */
function RowNotes({
  id,
  notes,
}: {
  id: string;
  notes: Record<keyof typeof noteClass, string | undefined>;
}) {
  return (
    <>
      {(Object.keys(noteClass) as (keyof typeof noteClass)[]).map((key) =>
        notes[key] ? (
          <p key={key} id={`${id}-${key}`} className={noteClass[key]}>
            {notes[key]}
          </p>
        ) : null
      )}
    </>
  );
}

type Projected = AppConfigurationFields[keyof AppConfigurationFields];

/** A projected value as words, for conflict rows and differences between variants. */
export const displayValue = (
  field: AppConfigurationField,
  stored: Projected | undefined,
  format: (value: unknown) => string = String
) => {
  const kind = appConfigurationRegister[field].kind;
  if (stored?.state === 'unsupported') return text('unsupported');
  if (stored?.state === 'value') {
    if (kind === 'boolean') return text(stored.value ? 'common.on' : 'common.off');
    return format(stored.value);
  }
  // A switch reads `null` like a missing value (events, decision 3; weather, decision 4).
  if (stored?.state === 'null' && kind !== 'boolean') return text('common.emptyInFileInline');
  return text('common.noValueInline');
};
