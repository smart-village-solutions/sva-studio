import React from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Button,
  StudioConfirmDialog,
  StudioNotice,
  useStudioEditorLeaveGuard,
} from '@sva/studio-ui-react';
import type {
  AppConfigurationConflict,
  AppConfigurationDocument,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
  AppVersionRange,
} from '@sva/sva-mainserver';
import { saveAppConfiguration } from '../../lib/app-configuration-sync-api';
import { isNewest, rangeLabel, rangeScope, text, type ReadySelection } from './-module-page';
import { ConflictCard, failureText, SaveBar, saveStatus, type ConflictRow } from './-module-save';

/**
 * Save flow shared by the module pages: draft, conflicts, feedback, the save lock, the save bar and
 * the confirmation for older versions (weather, decisions 15, 32 and 40). A module supplies its
 * draft functions (`DraftModule`) and its content.
 */

export type ModuleDocument = AppConfigurationDocument & { fields: AppConfigurationFields };
export type ModuleVersion = ReadySelection & { selected: AppVersionRange };
export type Others = { range: AppVersionRange; fields: AppConfigurationFields }[];
export type Review<F extends string> = { document: AppConfigurationDocument; conflicts: F[] };
type Feedback =
  | { kind: 'saved'; range: AppVersionRange; older: boolean }
  /** `title` replaces „Nicht gespeichert“, e.g. when part of a page was saved. */
  | { kind: 'error'; message: string; title?: string };
type Changes = AppConfigurationSave['changes'];
type Choice = 'studio' | 'mainserver' | undefined;

/**
 * What a module page contributes to the shared save flow. `F` names what a conflict can concern:
 * the module's fields, or for a tile list the list and its tile keys (vouchers, decision 3).
 */
export type DraftModule<D, F extends AppConfigurationConflict, T extends string = never> = {
  initialDraft: (fields: AppConfigurationFields) => D;
  changesOf: (draft: D, initial: D, fields: AppConfigurationFields) => Changes;
  /** Adjusts a merged draft after an edit (weather: a cleared address drops a typed key). */
  normalize?: (draft: D, initial: D) => D;
  /** Unsaved state that `changes` cannot show (weather: a key being typed; events: invalid numbers). */
  isDirty?: (draft: D, initial: D) => boolean;
  /** Tab of each field, so a refused save opens the tab of the first error; absent without tabs. */
  tabOf?: Partial<Record<F, T>>;
  /** Tab of a field error where the field alone does not say it (vouchers: the tile of the error). */
  tabOfError?: (error: AppConfigurationFieldError) => T | undefined;
};

/** Save, conflict and feedback state of a module form. */
export function useModuleSave<D, F extends AppConfigurationConflict, T extends string = never>({
  document,
  version,
  module,
  onSaved,
  onTab,
}: {
  document: ModuleDocument;
  version: ModuleVersion;
  module: DraftModule<D, F, T>;
  onSaved: (document: AppConfigurationDocument) => void;
  onTab?: (tab: T) => void;
}) {
  const save = useServerFn(saveAppConfiguration);
  const [baseline, setBaseline] = React.useState(document);
  const fields = baseline.fields ?? {};
  const initial = module.initialDraft(fields);
  const [draft, setDraft] = React.useState(initial);
  const [review, setReview] = React.useState<Review<F>>();
  const [choices, setChoices] = React.useState<AppConfigurationSave['choices']>();
  const [serverErrors, setServerErrors] = React.useState<AppConfigurationFieldError[]>([]);
  const [feedback, setFeedback] = React.useState<Feedback>();
  const [busy, setBusy] = React.useState(false);

  const clear = () => {
    setReview(undefined);
    setChoices(undefined);
    setServerErrors([]);
    setFeedback(undefined);
  };
  const changes = module.changesOf(draft, initial, fields);
  const dirty = Object.keys(changes).length > 0 || !!module.isDirty?.(draft, initial);

  const apply = (result: Awaited<ReturnType<typeof save>>) => {
    // Refused before any write: say so instead of the unconfirmed text.
    if (!result.ok && result.error === 'denied') {
      setFeedback({ kind: 'error', message: text('common.saveDenied') });
      return;
    }
    if (!result.ok) throw new Error('unconfirmed');
    const data = result.data;
    if (data.status === 'saved') {
      const savedFields = data.document.fields ?? {};
      setBaseline({ ...data.document, fields: savedFields });
      setDraft(module.initialDraft(savedFields));
      clear();
      onSaved(data.document);
      setFeedback({ kind: 'saved', range: version.selected, older: !isNewest(version) });
      return;
    }
    if (data.status === 'review') {
      setReview({ document: data.document, conflicts: data.conflicts as F[] });
      setChoices(undefined);
      return;
    }
    if (data.status === 'invalid') {
      setServerErrors(data.errors);
      const first = data.errors[0];
      const tab = first && (module.tabOfError?.(first) ?? module.tabOf?.[first.field as F]);
      if (tab) onTab?.(tab);
    }
    setFeedback({ kind: 'error', message: failureText(data) });
  };

  const submit = async () => {
    setBusy(true);
    setFeedback(undefined);
    try {
      apply(
        await save({
          data: {
            id: baseline.id,
            baselineRevision: baseline.revision,
            baseline: fields,
            changes,
            reviewedRevision: review?.document.revision,
            choices,
          },
        })
      );
    } catch {
      setFeedback({ kind: 'error', message: text('unconfirmed') });
    } finally {
      setBusy(false);
    }
  };

  // With every change undone, a pending review has nothing left to confirm: it is dropped, so a
  // later change does not bring back its rows and choices (weather, decision 35). Its document is
  // the current Mainserver state, so the page shows that from now on.
  React.useEffect(() => {
    if (dirty || !review) return;
    const current = { ...review.document, fields: review.document.fields ?? {} };
    setBaseline(current);
    setDraft(module.initialDraft(current.fields));
    setReview(undefined);
    setChoices(undefined);
    onSaved(review.document);
  }, [dirty, review, module, onSaved]);

  return {
    fields,
    initial,
    draft,
    changes,
    dirty,
    review: dirty ? review : undefined,
    choices,
    serverErrors,
    /** Whether a conflict review was answered; server errors after it may stem from it. */
    reviewed: !!review,
    feedback,
    busy,
    submit,
    // One decision per row: a field group gets the same choice on every field (events, decision 8).
    // A different choice can make the combination valid again, so the server's verdict no longer holds.
    choose: (chosen: readonly AppConfigurationConflict[], value: Choice) => {
      setChoices((previous) => ({
        ...previous,
        ...Object.fromEntries(chosen.map((field) => [field, value])),
      }));
      setServerErrors([]);
    },
    // A change keeps the conflict review and its choices: the next save answers with the conflicts
    // that are still open.
    change: (next: Partial<D>) => {
      setDraft((previous) => {
        const merged = { ...previous, ...next };
        return module.normalize ? module.normalize(merged, initial) : merged;
      });
      setServerErrors([]);
      setFeedback(undefined);
    },
    reset: () => {
      setDraft(initial);
      clear();
    },
  };
}

export type ModuleSaveState = ReturnType<typeof useModuleSave<unknown, AppConfigurationConflict>>;

/** Tab badge: changed or erroneous fields of the tab (weather, decision 40). */
export const tabState = (
  fields: readonly string[],
  changes: object,
  errors: object,
  changed = false
) => {
  const error = fields.some((field) => field in errors);
  return {
    hasChanges: changed || error || fields.some((field) => field in changes),
    changeLabel: text(error ? 'common.tabError' : 'common.tabChanged'),
  };
};

function SaveFeedback({ feedback }: { feedback: Feedback | undefined }) {
  if (feedback?.kind === 'saved')
    return (
      <StudioNotice
        tone="success"
        role="status"
        title={text('versions.savedFor', { range: rangeLabel(feedback.range) })}
      >
        {feedback.older ? text('versions.newestUnchanged') : undefined}
      </StudioNotice>
    );
  if (feedback?.kind === 'error')
    return (
      <StudioNotice tone="error" role="alert" title={feedback.title ?? text('common.notSaved')}>
        {feedback.message}
      </StudioNotice>
    );
  return null;
}

const saveAction = ({
  editable,
  review,
  pending,
  invalid,
  ready,
  busy,
}: {
  editable: boolean;
  review: boolean;
  pending: boolean;
  invalid: boolean;
  ready: boolean;
  busy: boolean;
}) => {
  if (!editable) return undefined;
  // While saving, the button stays focusable (aria-disabled), so keyboard focus is not lost.
  if (review)
    return (
      <Button
        type="submit"
        className="w-full sm:w-[220px]"
        disabled={pending || invalid}
        aria-disabled={busy || undefined}
      >
        {text('common.confirmSync')}
      </Button>
    );
  if (!ready) return undefined;
  return (
    <Button type="submit" className="w-full sm:w-[220px]" aria-disabled={busy || undefined}>
      {text('common.saveSettings')}
    </Button>
  );
};

/** Inputs are locked while saving: the answer replaces the form (weather, decision 32). */
export type Lock = (content: React.ReactNode) => React.ReactNode;

/** Form of a module page: its content, conflict card, save bar and the older-version confirmation. */
export function ModuleFormFrame({
  state,
  version,
  canWrite,
  conflictTitle,
  conflictRows,
  invalid,
  invalidStatus,
  reportDirty,
  children,
}: {
  state: Pick<
    ModuleSaveState,
    'dirty' | 'review' | 'choices' | 'busy' | 'feedback' | 'submit' | 'choose' | 'reset'
  >;
  version: ModuleVersion;
  canWrite: boolean;
  conflictTitle: string;
  conflictRows: ConflictRow[];
  invalid: boolean;
  /** Save bar text for an invalid draft; default: the general one. */
  invalidStatus?: string;
  reportDirty: (dirty: boolean) => void;
  /** Tabs or the single area of the page; `lock` disables its inputs while saving. */
  children: (lock: Lock) => React.ReactNode;
}) {
  const [confirmOlder, setConfirmOlder] = React.useState(false);
  const { dirty, review, choices } = state;
  const editable = canWrite && version.editable;
  React.useLayoutEffect(() => reportDirty(dirty), [dirty, reportDirty]);
  React.useEffect(() => () => reportDirty(false), [reportDirty]);
  useStudioEditorLeaveGuard({ enabled: true, hasUnsavedChanges: dirty, onDiscard: state.reset });
  const pending = !!review?.conflicts.some((field) => !choices?.[field]);

  // After saving, the save button is gone; focus that fell back to the page goes to the result.
  const statusRef = React.useRef<HTMLParagraphElement>(null);
  React.useEffect(() => {
    if (
      state.feedback?.kind === 'saved' &&
      globalThis.document.activeElement === globalThis.document.body
    )
      statusRef.current?.focus();
  }, [state.feedback]);

  const requestSave = () => {
    if (state.busy || !dirty || invalid || !editable || pending) return;
    if (isNewest(version)) void state.submit();
    else setConfirmOlder(true);
  };
  const lock: Lock = (content) => (
    <fieldset disabled={state.busy} className="m-0 min-w-0 border-0 p-0">
      {content}
    </fieldset>
  );

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        requestSave();
      }}
    >
      {children(lock)}
      {review &&
        lock(
          <ConflictCard
            title={conflictTitle}
            rows={conflictRows}
            choices={choices}
            choose={state.choose}
          />
        )}
      {canWrite && (
        <SaveBar
          status={saveStatus({
            busy: state.busy,
            review: !!review,
            conflicts: review?.conflicts.length ?? 0,
            editable,
            dirty,
            invalid,
            invalidText: invalidStatus,
          })}
          action={saveAction({
            editable,
            review: !!review,
            pending,
            invalid,
            ready: dirty && !invalid,
            busy: state.busy,
          })}
          notice={<SaveFeedback feedback={state.feedback} />}
          statusRef={statusRef}
        />
      )}
      <StudioConfirmDialog
        open={confirmOlder}
        title={text('versions.confirmTitle')}
        description={text('versions.confirmText', { scope: rangeScope(version.selected) })}
        confirmLabel={text('versions.confirmSave')}
        cancelLabel={text('versions.cancel')}
        confirmVariant="primary"
        onConfirm={() => {
          setConfirmOlder(false);
          void state.submit();
        }}
        onCancel={() => setConfirmOlder(false)}
      />
    </form>
  );
}
