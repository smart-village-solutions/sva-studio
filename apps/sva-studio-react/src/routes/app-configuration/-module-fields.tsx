import React from 'react';
import { Badge, Card, StudioSwitch } from '@sva/studio-ui-react';
import { appConfigurationRegister } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationField, AppConfigurationFields } from '@sva/sva-mainserver';
import { text } from './-module-page';

/**
 * Field rows shared by the module pages (places, decision 6): label with state badge, control and
 * help text.
 */

export type Effect = 'none' | 'partial' | 'full';
/** The projected state of a field, as far as the rows need it. */
export type Stored = { state: string } | undefined;

/** White card of one area with title and description (places, decision 7). */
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
 * Switch with clickable title and „Nicht festgelegt“; a switch has no reset (places, decision 2).
 * `value` is the draft: `undefined` while no value is set or chosen, shown as `fallback`.
 */
export function SwitchRow({
  label,
  help,
  value,
  fallback = false,
  nullState = false,
  stored,
  editable,
  difference,
  onChange,
}: {
  label: string;
  help: string;
  value: boolean | undefined;
  /** Position while `value` is `undefined`: what the app does without a value. */
  fallback?: boolean;
  /** `null` in the file is its own state with its own help, not „Nicht festgelegt“. */
  nullState?: boolean;
  stored: Stored;
  editable: boolean;
  difference?: React.ReactNode;
  onChange: (value: boolean) => void;
}) {
  const id = React.useId();
  const unsupported = stored?.state === 'unsupported';
  const notSet = value === undefined && !(nullState && stored?.state === 'null');
  return (
    <div className="flex items-start gap-4">
      <StudioSwitch
        id={`${id}-switch`}
        checked={value ?? fallback}
        disabled={!editable}
        aria-describedby={`${id}-help`}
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
          {(unsupported || notSet) && (
            <Badge variant="secondary">
              {unsupported ? text('unsupported') : text('common.notSet')}
            </Badge>
          )}
        </div>
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          {unsupported ? text('unsupportedHelp') : help}
        </p>
        {difference}
      </div>
    </div>
  );
}

type Projected = AppConfigurationFields[keyof AppConfigurationFields];

/**
 * A projected value as words, for conflict rows and differences between variants. `null` reads
 * like a missing value (weather, decision 4); a module with its own `null` state wraps this.
 */
export const displayValue = (field: AppConfigurationField, stored: Projected | undefined) => {
  if (stored?.state === 'unsupported') return text('unsupported');
  if (stored?.state === 'value') {
    if (appConfigurationRegister[field].kind === 'boolean')
      return text(stored.value ? 'common.on' : 'common.off');
    return String(stored.value);
  }
  return text('common.notSetInline');
};
