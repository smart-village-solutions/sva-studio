import React from 'react';
import { useServerFn } from '@tanstack/react-start';
import type {
  AppConfigurationConflict,
  AppConfigurationDocument,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationPageResult,
  AppConfigurationSave,
} from '@sva/sva-mainserver';
import { saveAppConfigurationPage } from '../../lib/app-configuration-sync-api';
import type { DraftModule, ModuleDocument, ModuleVersion, Review } from './-module-form';
import { isNewest, text } from './-module-page';
import { failureText } from './-module-save';

/**
 * Save flow of a page with several documents (contract, decision 11): one draft per document, one
 * „Einstellungen speichern“ for all of them. Only changed documents are sent; the lead variant
 * names the follow documents' variants on the server. The state has the shape `ModuleFormFrame`
 * expects, so the frame, conflict card and save bar stay shared with the module pages.
 */

type Changes = AppConfigurationSave['changes'];
type Choice = 'studio' | 'mainserver' | undefined;
type DocumentResult = AppConfigurationPageResult['documents'][number]['result'];
type Feedback =
  | { kind: 'saved'; range: ModuleVersion['selected']; older: boolean }
  | { kind: 'error'; message: string; title?: string };

// The drafts of the parts differ in type; each part is handled by its own module.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyModule = DraftModule<any, any, any>;
export type PagePart = {
  key: string;
  label: string;
  document: ModuleDocument;
  module: AnyModule;
};
type PartState = { baseline: ModuleDocument; draft: unknown };

const fieldsOf = (document: AppConfigurationDocument) => document.fields ?? {};

/** Feedback for documents that did not save, named per document (contract, decision 11). */
const partialText = (outcomes: readonly { label: string; result: DocumentResult }[]): string =>
  outcomes
    .filter(({ result }) => result.status !== 'review')
    .map(({ label, result }) => {
      if (result.status === 'saved') return text('common.page.saved', { document: label });
      if (result.status === 'review') return '';
      if (result.status === 'unprocessed')
        return text('common.page.unprocessed', { document: label });
      if (result.status === 'unconfirmed')
        return text('common.page.unconfirmed', { document: label });
      return text('common.page.failed', { document: label, reason: failureText(result) });
    })
    .concat(
      // Saving again reads every document fresh and reconciles the rest (decision 18).
      outcomes.some(({ result }) => result.status === 'unconfirmed')
        ? [text('common.page.retry')]
        : []
    )
    .join(' ');

type PartView = {
  part: PagePart;
  state: PartState;
  fields: AppConfigurationFields;
  changes: Changes;
};
type PageReview = { key: string } & Review<AppConfigurationConflict>;

/** One save per changed document; the reviewed one carries its revision and choices. */
const pageSaves = (
  view: readonly PartView[],
  review: PageReview | undefined,
  choices: AppConfigurationSave['choices']
): AppConfigurationSave[] =>
  view
    .filter((entry) => Object.keys(entry.changes).length > 0)
    .map(({ part, state, fields, changes }) => {
      const reviewed = review?.key === part.key ? review : undefined;
      return {
        id: state.baseline.id,
        baselineRevision: state.baseline.revision,
        baseline: fields,
        changes,
        reviewedRevision: reviewed?.document.revision,
        choices: reviewed ? choices : undefined,
      };
    });

/**
 * What the page does with the answer (contract, decision 11): saved documents always take their new
 * state; then all saved, one conflict to review, or the errors and a message per document.
 */
const nextStep = (
  data: AppConfigurationPageResult,
  view: readonly PartView[],
  parts: readonly PagePart[]
) => {
  const outcomes = data.documents.map(({ id, result }) => {
    const entry = view.find(({ state }) => state.baseline.id === id);
    return { key: entry?.part.key ?? '', label: entry?.part.label ?? id, result };
  });
  const saved = outcomes.flatMap(({ key, result }) =>
    result.status === 'saved' ? [{ key, document: result.document }] : []
  );
  if (outcomes.every(({ result }) => result.status === 'saved'))
    return { kind: 'saved' as const, saved };
  const reviewed = outcomes.find(({ result }) => result.status === 'review');
  if (reviewed?.result.status === 'review')
    return {
      kind: 'review' as const,
      saved,
      review: {
        key: reviewed.key,
        document: reviewed.result.document,
        conflicts: reviewed.result.conflicts,
      },
    };
  const invalid = outcomes.find(({ result }) => result.status === 'invalid');
  const errors = invalid?.result.status === 'invalid' ? invalid.result.errors : [];
  const module = parts.find(({ key }) => key === invalid?.key)?.module;
  const first = errors[0];
  const tab = first && (module?.tabOfError?.(first) ?? module?.tabOf?.[first.field]);
  return { kind: 'error' as const, saved, errors, tab, message: partialText(outcomes) };
};

export function usePageSave<T extends string>({
  leadId,
  parts,
  version,
  onSaved,
  onTab,
}: {
  leadId: string;
  parts: readonly PagePart[];
  version: ModuleVersion;
  onSaved: (key: string, document: AppConfigurationDocument) => void;
  onTab?: (tab: T) => void;
}) {
  const save = useServerFn(saveAppConfigurationPage);
  const [states, setStates] = React.useState<Record<string, PartState>>(() =>
    Object.fromEntries(
      parts.map((part) => [
        part.key,
        { baseline: part.document, draft: part.module.initialDraft(fieldsOf(part.document)) },
      ])
    )
  );
  const [review, setReview] = React.useState<PageReview>();
  const [choices, setChoices] = React.useState<AppConfigurationSave['choices']>();
  const [serverErrors, setServerErrors] = React.useState<AppConfigurationFieldError[]>([]);
  const [feedback, setFeedback] = React.useState<Feedback>();
  const [busy, setBusy] = React.useState(false);

  const view = parts.map((part) => {
    const state = states[part.key] as PartState;
    const fields = fieldsOf(state.baseline);
    const initial = part.module.initialDraft(fields);
    const changes: Changes = part.module.changesOf(state.draft, initial, fields);
    const dirty = Object.keys(changes).length > 0 || !!part.module.isDirty?.(state.draft, initial);
    return { part, state, fields, initial, changes, dirty };
  });
  const dirty = view.some((entry) => entry.dirty);
  const changes = Object.assign({}, ...view.map((entry) => entry.changes)) as Changes;

  const clear = () => {
    setReview(undefined);
    setChoices(undefined);
    setServerErrors([]);
    setFeedback(undefined);
  };
  const replace = (key: string, document: AppConfigurationDocument) => {
    const part = parts.find((candidate) => candidate.key === key);
    if (!part) return;
    const baseline = { ...document, fields: fieldsOf(document) };
    setStates((previous) => ({
      ...previous,
      [key]: { baseline, draft: part.module.initialDraft(baseline.fields) },
    }));
    onSaved(key, document);
  };

  const apply = (result: Awaited<ReturnType<typeof save>>) => {
    if (!result.ok && result.error === 'denied') {
      setFeedback({ kind: 'error', message: text('common.saveDenied') });
      return;
    }
    if (!result.ok) throw new Error('unconfirmed');
    const next = nextStep(result.data, view, parts);
    for (const { key, document } of next.saved) replace(key, document);
    if (next.kind === 'saved') {
      clear();
      setFeedback({ kind: 'saved', range: version.selected, older: !isNewest(version) });
      return;
    }
    if (next.kind === 'review') {
      setReview(next.review);
      setChoices(undefined);
      return;
    }
    setServerErrors(next.errors);
    if (next.tab) onTab?.(next.tab as T);
    setFeedback({
      kind: 'error',
      message: next.message,
      // Part of the page is saved: not „Nicht gespeichert“ (contract, decision 11).
      title: next.saved.length > 0 ? text('common.page.partialTitle') : undefined,
    });
  };

  const submit = async () => {
    setBusy(true);
    setFeedback(undefined);
    try {
      apply(await save({ data: { leadId, saves: pageSaves(view, review, choices) } }));
    } catch {
      setFeedback({ kind: 'error', message: text('unconfirmed') });
    } finally {
      setBusy(false);
    }
  };

  // Every change undone: a pending review has nothing left to confirm (weather, decision 35).
  const reviewKey = review?.key;
  const reviewDocument = review?.document;
  React.useEffect(() => {
    if (dirty || !reviewKey || !reviewDocument) return;
    setReview(undefined);
    setChoices(undefined);
    replace(reviewKey, reviewDocument);
    // `replace` only uses the parts, which come with the documents.
  }, [dirty, reviewKey, reviewDocument]);

  const partOf = (key: string) => {
    const entry = view.find(({ part }) => part.key === key);
    if (!entry) throw new Error(`Unknown page part ${key}`);
    return entry;
  };

  return {
    /** Fields, loaded draft, draft and changes of one document. */
    part: <D,>(key: string) => {
      const entry = partOf(key);
      return {
        fields: entry.fields as AppConfigurationFields,
        initial: entry.initial as D,
        draft: entry.state.draft as D,
        changes: entry.changes,
      };
    },
    changes,
    dirty,
    review: dirty && review ? review : undefined,
    choices,
    serverErrors,
    feedback,
    busy,
    submit,
    choose: (chosen: readonly AppConfigurationConflict[], value: Choice) => {
      setChoices((previous) => ({
        ...previous,
        ...Object.fromEntries(chosen.map((field) => [field, value])),
      }));
      setServerErrors([]);
    },
    change: <D,>(key: string, next: Partial<D>) => {
      setStates((previous) => {
        const current = previous[key] as PartState;
        const part = partOf(key).part;
        const merged = { ...(current.draft as D), ...next };
        const initial = part.module.initialDraft(fieldsOf(current.baseline));
        return {
          ...previous,
          [key]: { ...current, draft: part.module.normalize?.(merged, initial) ?? merged },
        };
      });
      setServerErrors([]);
      setFeedback(undefined);
    },
    reset: () => {
      setStates((previous) =>
        Object.fromEntries(
          parts.map((part) => {
            const current = previous[part.key] as PartState;
            return [
              part.key,
              { ...current, draft: part.module.initialDraft(fieldsOf(current.baseline)) },
            ];
          })
        )
      );
      clear();
    },
  };
}
