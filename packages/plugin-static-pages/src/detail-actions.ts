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

function usePublishedContent(page: Detail) {
  const [value, setValue] = useState(page.content);
  const [confirmed, setConfirmed] = useState<Pick<Detail, 'content' | 'fingerprint'>>(page);
  const [freshContent, setFreshContent] = useState<string>();
  const dirty = confirmed.content !== value;
  const applyConfirmed = (
    current: Pick<Detail, 'content' | 'fingerprint'>,
    preserveDraft = false
  ) => {
    setConfirmed(current);
    if (!preserveDraft) setValue(current.content);
    setFreshContent(preserveDraft ? current.content : undefined);
  };
  const restoreConfirmed = () => {
    setValue(confirmed.content);
    setFreshContent(undefined);
  };
  return {
    value,
    setValue,
    dirty,
    freshContent,
    baseline: confirmed.fingerprint,
    applyConfirmed,
    restoreConfirmed,
  };
}

export function useDetailActions(page: Detail, onReload: () => void) {
  const invalidate = useStudioTableInvalidation();
  const saveFeedback = useDetailSaveFeedback(page.id);
  const { value, setValue, dirty, freshContent, baseline, applyConfirmed, restoreConfirmed } =
    usePublishedContent(page);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<string>();
  const [variantTarget, setVariantTarget] = useState<string | null>(null);
  const allowed = page.canUpdate && status !== 'unconfirmed' && !pending;
  const go = useVariantNavigation();
  const discard = () => {
    setVariantTarget(null);
    restoreConfirmed();
    saveFeedback.reset();
    if (!status || ['unconfirmed', 'conflict', 'reconciliation'].includes(status)) return;
    setStatus(undefined);
  };
  useStudioEditorLeaveGuard({ enabled: true, hasUnsavedChanges: dirty, onDiscard: discard });
  const publish = async (after?: string) => {
    if (!allowed || !dirty) return;
    const operationId = saveFeedback.beginSaving();
    setPending(true);
    try {
      const result = await request<Result>('/' + page.id, {
        method: 'PATCH',
        body: { baseline, content: value },
      });
      setStatus(result.status);
      if (result.status === 'saved') {
        saveFeedback.markSaved(operationId);
        setVariantTarget(null);
        applyConfirmed(result.page);
        if (result.reconciliationRequired) setStatus('reconciliation');
        void invalidate(['static-pages'], false);
        if (after) go(after, result.reconciliationRequired);
        else onReload();
      } else saveFeedback.markFailed(operationId);
    } catch (error) {
      saveFeedback.markFailed(operationId);
      setStatus(writeFailureStatus(error));
    } finally {
      setPending(false);
    }
  };
  const checkCurrent = async () => {
    setPending(true);
    try {
      const current = await byId(page.id);
      applyConfirmed(current, dirty);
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
    saveStatus: saveFeedback.status,
    markDirty: saveFeedback.markDirty,
    publish,
    checkCurrent,
    go,
    invalidate,
  };
}
