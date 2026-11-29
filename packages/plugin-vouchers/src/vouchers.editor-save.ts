import type { useNavigate } from '@tanstack/react-router';
import { MainserverApiError, readMainserverMutationFailureOutcome } from '@sva/plugin-sdk';
import { saveMainserverGalleryWithLocalDrafts } from '@sva/studio-ui-react';
import { commitVoucher, prepareVoucher, type VoucherPreparation } from './vouchers.api.js';
import { parseVoucherDraft, voucherToDraft } from './vouchers.form-model.js';
import type { VoucherEditorState } from './vouchers.editor-state.js';

const voucherPendingKey = (state: VoucherEditorState) =>
  `voucher-pending:${state.principal}:${state.id ?? 'new'}`;

const storeVoucherAttempt = (state: VoucherEditorState, prepared: VoucherPreparation) =>
  sessionStorage.setItem(
    voucherPendingKey(state),
    JSON.stringify({ preparationId: prepared.preparationId, payloadHash: prepared.payloadHash })
  );

const applySavedVoucher = async (
  state: VoucherEditorState,
  navigate: ReturnType<typeof useNavigate>,
  response: Awaited<ReturnType<typeof commitVoucher>>,
  revision: ReturnType<VoucherEditorState['guard']['captureRevision']>
) => {
  sessionStorage.removeItem(voucherPendingKey(state));
  state.setUnknown(false);
  state.setPreparation(null);
  if (state.guard.acknowledgeSaved(revision)) {
    state.setDraft(voucherToDraft(response.data));
    state.setSavedDraft(JSON.stringify(voucherToDraft(response.data)));
    state.setDirty(false);
  }
  state.setRecord(response.data);
  state.setBaseFingerprint(response.data.contentFingerprint);
  state.setFetchedAt(new Date().toISOString());
  state.setMessage(state.t(response.meta.reset ? 'messages.savedReset' : 'messages.saved'));
  if (response.data.id !== state.id) {
    try {
      await navigate({ to: '/admin/vouchers/$id', params: { id: response.data.id } });
    } catch {
      state.setFailure(state.t('messages.savedNavigation'));
    }
  }
};

export const saveVoucherEditor = async (
  state: VoucherEditorState,
  navigate: ReturnType<typeof useNavigate>,
  prepared: VoucherPreparation
) => {
  state.setBusy(true);
  state.setFailure('');
  const revision = state.guard.captureRevision();
  // Keep the server-issued identity in this tab before sending the destructive request.
  const pendingKey = voucherPendingKey(state);
  try {
    storeVoucherAttempt(state, prepared);
    const response = await commitVoucher(
      parseVoucherDraft(state.draft),
      state.id,
      prepared,
      state.principal
    );
    await applySavedVoucher(state, navigate, response, revision);
  } catch (error) {
    if (
      error instanceof MainserverApiError &&
      [
        'forbidden',
        'voucher_invalid_input',
        'voucher_content_conflict',
        'voucher_confirmation_required',
        'voucher_no_changes',
        'voucher_media_unavailable',
        'voucher_ownership_conflict',
        'voucher_snapshot_incomplete',
        'voucher_poi_provider_unsupported',
        'voucher_inactive_categories',
        'voucher_dependents_unsupported',
        'voucher_identity_conflict',
        'csrf_validation_failed',
      ].includes(error.code)
    ) {
      sessionStorage.removeItem(pendingKey);
      state.setPreparation(null);
      state.setUnknown(false);
      state.setFailure(
        error.code.startsWith('voucher_')
          ? state.t(`errors.${error.code}`)
          : state.t('messages.error')
      );
    } else {
      state.setPreparation(null);
      state.setUnknown(true);
      state.setFailure(state.t('messages.unknown'));
    }
  } finally {
    state.setBusy(false);
  }
};
export const saveVoucherGallery = async (
  state: VoucherEditorState,
  navigate: ReturnType<typeof useNavigate>
) => {
  const revision = state.guard.captureRevision();
  let commitStarted = false;
  try {
    const { saved } = await saveMainserverGalleryWithLocalDrafts({
      media: state.draft.mediaContents,
      targetType: 'vouchers.voucher',
      getTargetId: (saved: Awaited<ReturnType<typeof commitVoucher>>) => saved.data.id,
      save: async (media, operationId) => {
        const voucher = parseVoucherDraft(state.draft, media);
        let prepared: VoucherPreparation;
        try {
          const result = await prepareVoucher(
            voucher,
            state.id,
            state.principal,
            state.baseFingerprint,
            operationId
          );
          prepared = result.data;
          if (prepared.requiresReset) throw new MainserverApiError('voucher_confirmation_required');
          storeVoucherAttempt(state, prepared);
        } catch (cause) {
          const error = cause instanceof Error ? cause : new Error('voucher_preparation_failed');
          Object.defineProperty(error, 'mutationOutcome', {
            value: 'not_applied',
            configurable: true,
          });
          throw error;
        }
        commitStarted = true;
        return commitVoucher(voucher, state.id, prepared, state.principal, operationId);
      },
    });
    await applySavedVoucher(state, navigate, saved, revision);
  } catch (error) {
    if (!commitStarted || readMainserverMutationFailureOutcome(error) === 'not_applied') {
      sessionStorage.removeItem(voucherPendingKey(state));
      state.setFailure(
        error instanceof MainserverApiError && error.code.startsWith('voucher_')
          ? state.t(`errors.${error.code}`)
          : state.t('messages.mediaUploadError')
      );
    } else {
      state.setUnknown(true);
      state.setFailure(state.t('messages.unknown'));
    }
  }
};
