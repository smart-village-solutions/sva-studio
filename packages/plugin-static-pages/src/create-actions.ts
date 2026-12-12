import { useNavigate } from '@tanstack/react-router';
import {
  addStudioCreatedSaveFeedback,
  getStudioFormFieldProps,
  useStudioEditorLeaveGuard,
  useStudioSaveFeedback,
  useStudioTableInvalidation,
} from '@sva/studio-ui-react';
import { useRef, useState } from 'react';
import { detailPath } from './editor-controls.js';
import {
  list,
  normalizeKey,
  request,
  writeFailureStatus,
  type Detail,
  type Result,
  type Translator,
} from './static-pages-api.js';

function validateKey(key: string, pt: Translator) {
  if (!key) return pt('validation.keyRequired');
  if (key.length > 255) return pt('validation.keyLength');
  return undefined;
}

function validateVersion(version: string, required: boolean, pt: Translator) {
  if (!version) return required ? pt('validation.versionRequired') : undefined;
  return /^\d{1,15}(?:\.\d{1,15}){0,2}$/.test(version) && /[1-9]/.test(version)
    ? undefined
    : pt('validation.versionFormat');
}

function useCreateDraft(source: Detail | undefined, pt: Translator, status: string | undefined) {
  const [key, setKey] = useState(source?.name ?? '');
  const [version, setVersion] = useState('');
  const [content, setContent] = useState(source?.content ?? '');
  const [submitted, setSubmitted] = useState(false);
  const keyInput = useRef<HTMLInputElement>(null);
  const versionInput = useRef<HTMLInputElement>(null);
  const dirty =
    key !== (source?.name ?? '') || version !== '' || content !== (source?.content ?? '');
  const leaveGuard = useStudioEditorLeaveGuard({
    enabled: true,
    hasUnsavedChanges: status !== 'saved' && dirty,
  });
  const normalizedKey = source?.name ?? normalizeKey(key);
  const keyError = validateKey(normalizedKey, pt);
  const versionError = validateVersion(version, Boolean(source), pt);
  const keyField = getStudioFormFieldProps({
    id: 'static-page-name',
    error: submitted && keyError ? { type: 'validation', message: keyError } : undefined,
    hasDescription: true,
  });
  const versionField = getStudioFormFieldProps({
    id: 'static-page-version',
    error:
      (submitted || version !== '') && versionError
        ? { type: 'validation', message: versionError }
        : undefined,
    hasDescription: true,
  });

  return {
    key,
    setKey,
    version,
    setVersion,
    content,
    setContent,
    normalizedKey,
    keyError,
    versionError,
    keyInput,
    versionInput,
    keyField,
    versionField,
    setSubmitted,
    leaveGuard,
  };
}

const findPublishedVariant = async (name: string, version: string) =>
  (await list()).find((page) => page.name === name && page.version === (version || null));

export function useCreateActions(source: Detail | undefined, pt: Translator) {
  const navigate = useNavigate();
  const invalidate = useStudioTableInvalidation();
  const [status, setStatus] = useState<string>();
  const [pending, setPending] = useState(false);
  const draft = useCreateDraft(source, pt, status);
  const {
    content,
    version,
    normalizedKey,
    keyError,
    versionError,
    keyInput,
    versionInput,
    setSubmitted,
    leaveGuard,
  } = draft;
  const saveFeedback = useStudioSaveFeedback();
  const locked = pending || status === 'unconfirmed' || status === 'saved';

  const publish = async () => {
    if (locked) return;
    setSubmitted(true);
    if (keyError || versionError) {
      (keyError ? keyInput : versionInput).current?.focus();
      return;
    }
    const revision = leaveGuard.captureRevision();
    const operationId = saveFeedback.beginSaving();
    setPending(true);
    try {
      const result = await request<Result>('', {
        method: 'POST',
        body: { name: normalizedKey, version: version || null, content },
      });
      setStatus(result.status);
      if (result.status === 'saved') {
        saveFeedback.markSaved(operationId);
        leaveGuard.acknowledgeSaved(revision);
        void invalidate(['static-pages'], false);
        void navigate({
          to: detailPath,
          params: { id: result.page.id },
          search: true,
          state: (previous) =>
            addStudioCreatedSaveFeedback(
              { ...previous, staticPageReconciliation: result.reconciliationRequired },
              'static-pages',
              result.page.id
            ),
        });
      } else saveFeedback.markFailed(operationId);
    } catch (error) {
      saveFeedback.markFailed(operationId);
      setStatus(writeFailureStatus(error));
    } finally {
      setPending(false);
    }
  };

  const checkCreated = async () => {
    setPending(true);
    try {
      const match = await findPublishedVariant(normalizedKey, version);
      if (!match) return setStatus('checkedMissing');
      void navigate({
        to: detailPath,
        params: { id: match.id },
        search: true,
        state: (previous) => ({ ...previous, staticPageReconciliation: true }),
      });
    } catch {
      setStatus('unconfirmed');
    } finally {
      setPending(false);
    }
  };

  return { ...draft, status, pending, saveFeedback, locked, publish, checkCreated };
}
