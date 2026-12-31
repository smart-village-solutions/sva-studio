import React from 'react';
import { Badge, Button, Radio, Select, StudioNotice, Textarea } from '@sva/studio-ui-react';
import { text } from './-module-page';
import { ValueRow, type Effect } from './-module-fields';
import type { Button as ButtonChoice, Draft, Target } from './-events-draft';
import type { EventsTabProps } from './-events-tab';

/** Choice of the button (frames 03/04): „Kein Button“, „Über der Liste“, „Unten, schwebend“. */
export function ButtonSelect({
  value,
  unknown,
  help,
  editable,
  difference,
  onChange,
}: {
  value: ButtonChoice;
  /** The file holds another button type: shown as such, never as „Kein Button“ (decision 10). */
  unknown: boolean;
  help: string;
  editable: boolean;
  difference: React.ReactNode;
  onChange: (value: ButtonChoice) => void;
}) {
  const id = React.useId();
  return (
    <div className="space-y-2">
      <label htmlFor={`${id}-select`} className="block text-sm font-medium">
        {text('events.report.button')}
      </label>
      <Select
        id={`${id}-select`}
        value={unknown ? '' : value}
        disabled={!editable}
        aria-describedby={help ? `${id}-help` : undefined}
        onChange={(event) => onChange(event.target.value as ButtonChoice)}
      >
        {unknown && (
          <option value="" disabled>
            {text('events.report.buttonUnknown')}
          </option>
        )}
        <option value="none">{text('events.report.buttonNone')}</option>
        <option value="top">{text('events.report.buttonTop')}</option>
        <option value="bottom-floating">{text('events.report.buttonBottom')}</option>
      </Select>
      {help && (
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {help}
        </p>
      )}
      {difference}
    </div>
  );
}

/** „Ziel des Buttons“: a form opens only from „Unten, schwebend“ (decision 4). */
export function TargetChoice({
  value,
  formAllowed,
  editable,
  onChange,
}: {
  value: Target;
  formAllowed: boolean;
  editable: boolean;
  onChange: (value: Target) => void;
}) {
  const id = React.useId();
  const option = (target: Target, label: string, disabled: boolean) => (
    <label htmlFor={`${id}-${target}`} className="flex items-center gap-1 text-sm">
      <Radio
        id={`${id}-${target}`}
        name={`${id}-target`}
        value={target}
        checked={value === target}
        disabled={disabled}
        onChange={() => onChange(target)}
      />
      {label}
    </label>
  );
  return (
    <fieldset className="m-0 min-w-0 space-y-1 border-0 p-0">
      <legend className="text-sm font-medium">{text('events.report.target')}</legend>
      {option('link', text('events.report.targetLink'), !editable)}
      {option('form', text('events.report.targetForm'), !editable || !formAllowed)}
    </fieldset>
  );
}

/** Notices of the button group: older apps, legacy button and unknown button type (decision 10). */
export function ReportNotices({
  effect,
  legacy,
  unknown,
}: {
  effect: Effect;
  legacy: boolean;
  unknown: boolean;
}) {
  return (
    <>
      {/* Every variant that starts before 4.0.3 gets the hint, also one that ends before it. */}
      {effect !== 'full' && <StudioNotice tone="info" title={text('events.report.olderApps')} />}
      {legacy && <StudioNotice tone="info" title={text('events.report.legacyButton')} />}
      {unknown && <StudioNotice tone="warning" title={text('events.report.unknownButton')} />}
    </>
  );
}

/** HTML stock, read only but focusable to read it, never rendered as HTML (decision 5). */
function StoredHtml({
  id,
  value,
  label,
  errorId,
}: {
  id: string;
  value: string;
  label: string;
  /** The error below, read out with the field (WCAG 1.3.1). */
  errorId?: string;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <Textarea
        id={id}
        value={value}
        readOnly
        className="bg-surface-inset text-muted-foreground"
        aria-describedby={[`${id}-help`, errorId].filter(Boolean).join(' ')}
      />
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {text('events.report.formIntroHtml')}
      </p>
    </div>
  );
}

type IntroMode = Draft['formIntro']['mode'];
/** Where focus goes after an action removed the button that had it (WCAG 2.4.3). */
const focusAfter: Record<IntroMode, string> = {
  keep: '[data-intro-action]',
  replace: 'textarea:not([readonly]):not([disabled])',
  remove: '[data-intro-action]',
  text: 'textarea:not([readonly]):not([disabled])',
};

/** Moves focus into the field when its mode changed while focus was lost or in the dialog. */
const useFocusOnModeChange = (mode: IntroMode) => {
  const root = React.useRef<HTMLDivElement>(null);
  const previous = React.useRef(mode);
  React.useEffect(() => {
    if (previous.current === mode) return;
    previous.current = mode;
    // After the dialog closes, Radix returns focus to the removed trigger, so wait for that.
    const timer = window.setTimeout(() => {
      const active = document.activeElement;
      const lost = !active || active === document.body || !!active.closest('[role="alertdialog"]');
      if (root.current && (lost || root.current.contains(active)))
        root.current.querySelector<HTMLElement>(focusAfter[mode])?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [mode]);
  return root;
};

type FormIntroProps = {
  tab: EventsTabProps;
  editable: boolean;
  /** The form is the chosen target; otherwise only a pending removal is shown. */
  formTarget: boolean;
  /** A stored plain intro that the chosen link drops when saving. */
  removing: boolean;
  onRequestRemove: () => void;
};

/**
 * „Einleitung im Formular“: plain text; HTML stock stays read only until „Ersetzen“ (empty field,
 * decided 10.12.2026) or a confirmed removal.
 */
export function FormIntroField(props: FormIntroProps) {
  const root = useFocusOnModeChange(props.tab.draft.formIntro.mode);
  return (
    <div ref={root} className="contents">
      <FormIntroBody {...props} />
    </div>
  );
}

function Removing({ action }: { action?: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">{text('events.report.formIntro')}</p>
        <Badge variant="secondary">{text('events.report.removing')}</Badge>
      </div>
      {action}
    </div>
  );
}

function FormIntroBody({ tab, editable, formTarget, removing, onRequestRemove }: FormIntroProps) {
  const id = React.useId();
  const { draft, fields, errors } = tab;
  const intro = draft.formIntro;
  const stored = fields.eventsSuggestionFormIntro;
  const html = stored?.state === 'value' ? String(stored.value) : '';
  const error = errors.eventsSuggestionFormIntro;
  const set = (formIntro: Draft['formIntro']) => tab.onChange({ formIntro });
  if (intro.mode === 'remove')
    return (
      <Removing
        action={
          editable &&
          formTarget && (
            <Button
              type="button"
              variant="secondary"
              data-intro-action
              onClick={() => set({ mode: 'keep' })}
            >
              {text('events.report.cancelRemove')}
            </Button>
          )
        }
      />
    );
  if (intro.mode === 'keep')
    return (
      <div className="space-y-2">
        <StoredHtml
          id={`${id}-stored`}
          value={html}
          label={text('events.report.formIntro')}
          errorId={error ? `${id}-stored-error` : undefined}
        />
        {error && (
          <p id={`${id}-stored-error`} role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        {editable && (
          <div className="flex flex-wrap gap-2">
            {formTarget && (
              <Button
                type="button"
                variant="secondary"
                data-intro-action
                onClick={() => set({ mode: 'replace', value: '' })}
              >
                {text('events.report.replace')}
              </Button>
            )}
            <Button type="button" variant="tertiary" data-intro-action onClick={onRequestRemove}>
              {text('common.removeSetting')}
            </Button>
          </div>
        )}
        {tab.differ('eventsSuggestionFormIntro')}
      </div>
    );
  if (!formTarget) return removing ? <Removing /> : null;
  if (intro.mode === 'replace')
    return (
      <div className="space-y-2">
        <StoredHtml
          id={`${id}-stored`}
          value={html}
          label={text('events.report.formIntroCurrent')}
        />
        <ValueRow
          label={text('events.report.formIntro')}
          help={text('events.report.formIntroHelp')}
          stored={undefined}
          value={intro.value}
          input="textarea"
          editable={editable}
          removable={false}
          error={error}
          onChange={(value) => set({ mode: 'replace', value: value ?? '' })}
        />
        {editable && (
          <Button type="button" variant="secondary" onClick={() => set({ mode: 'keep' })}>
            {text('events.report.cancelReplace')}
          </Button>
        )}
      </div>
    );
  return (
    <ValueRow
      label={text('events.report.formIntro')}
      help={text('events.report.formIntroHelp')}
      stored={stored}
      value={intro.value}
      input="textarea"
      editable={editable}
      removable
      error={error}
      difference={tab.differ('eventsSuggestionFormIntro')}
      onChange={(value) => set({ mode: 'text', value })}
    />
  );
}
