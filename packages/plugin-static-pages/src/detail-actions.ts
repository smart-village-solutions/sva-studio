import { useLocation, useNavigate } from '@tanstack/react-router';
import {
  useStudioEditorLeaveGuard,
  useStudioSaveFeedback,
  useStudioTableInvalidation,
  hasStudioCreatedSaveFeedback,
  removeStudioSaveFeedback,
} from '@sva/studio-ui-react';
import { useEffect, useState } from 'react';
import { byId, request, writeFailureStatus, type Detail, type Result } from './static-pages-api.js';
import { detailPath } from './editor-controls.js';

function useDetailSaveFeedback(id: string) {
  const locationState = useLocation({ select: (location) => location.state });
  const navigate = useNavigate();
  const wasCreated = hasStudioCreatedSaveFeedback(locationState, 'static-pages', id);
  const feedback = useStudioSaveFeedback(wasCreated);
  useEffect(() => {
    if (!wasCreated) return;
    void navigate({
      to: detailPath,
      params: { id },
      search: true,
      replace: true,
      state: (previous) => removeStudioSaveFeedback(previous),
    });
  }, [wasCreated, navigate, id]);
  return feedback;
}

function useVariantNavigation() {
  const navigate = useNavigate();
  return (id: string, reconciliationRequired?: boolean) =>
    void navigate({
      to: detailPath,
      params: { id },
      search: true,
      ignoreBlocker: true,
      state: (previous) => ({ ...previous, staticPageReconciliation: reconciliationRequired }),
    });
}

export function useDetailActions(page: Detail, onReload: () => void) {
  const invalidate = useStudioTableInvalidation();
  const {
    status: saveStatus,
    beginSaving,
    markSaved,
    markFailed,
    markDirty,
    reset,
  } = useDetailSaveFeedback(page.id);
  const [value, setValue] = useState(page.content);
  const [baseline, setBaseline] = useState(page.fingerprint);
  const [freshContent, setFreshContent] = useState<string>();
  const [savedValue, setSavedValue] = useState(page.content);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<string>();
  const [variantTarget, setVariantTarget] = useState<string | null>(null);
  const dirty = savedValue !== value;
  const allowed = page.canUpdate && status !== 'unconfirmed' && !pending;
  const go = useVariantNavigation();
  const discard = () => {
    setVariantTarget(null);
    setValue(savedValue);
    setFreshContent(undefined);
    reset();
    if (status !== 'unconfirmed') setStatus(undefined);
  };
  useStudioEditorLeaveGuard({ enabled: true, hasUnsavedChanges: dirty, onDiscard: discard });
  const publish = async (after?: string) => {
    if (!allowed || !dirty) return;
    const operationId = beginSaving();
    setPending(true);
    try {
      const result = await request<Result>('/' + page.id, {
        method: 'PATCH',
        body: { baseline, content: value },
      });
      setStatus(result.status);
      if (result.status === 'saved') {
        markSaved(operationId);
        setVariantTarget(null);
        setSavedValue(result.page.content);
        setValue(result.page.content);
        setBaseline(result.page.fingerprint);
        setFreshContent(undefined);
        if (result.reconciliationRequired) setStatus('reconciliation');
        void invalidate(['static-pages'], false);
        if (after) go(after, result.reconciliationRequired);
        else onReload();
      } else markFailed(operationId);
    } catch (error) {
      markFailed(operationId);
      setStatus(writeFailureStatus(error));
    } finally {
      setPending(false);
    }
  };
  const checkCurrent = async () => {
    setPending(true);
    try {
      const current = await byId(page.id);
      setBaseline(current.fingerprint);
      setSavedValue(current.content);
      setFreshContent(current.content);
      setStatus('reloaded');
      onReload();
    } catch {
      setStatus('unconfirmed');
    } finally {
      setPending(false);
    }
  };
  return {
    value,
    setValue,
    freshContent,
    pending,
    status,
    dirty,
    discard,
    variantTarget,
    setVariantTarget,
    allowed,
    saveStatus,
    markDirty,
    publish,
    checkCurrent,
    go,
    invalidate,
  };
}
