import React from 'react';
import { logBrowserOperationStart } from '../lib/browser-operation-logging';
import {
  authLogger,
  MODULE_ACCESS_REVALIDATION_INTERVAL_MS,
  PRE_EXPIRY_REAUTH_LEAD_MS,
  computePreExpiryRetryDelayMs,
} from './auth-provider-helpers';
import type { AuthSessionBase } from './auth-session-base';
import type { AuthLoadMode } from './auth-provider-types';
import {
  readPendingEffectiveAccessSessionCheck,
  revalidateEffectiveAccessAfterSessionCheck,
  requestEffectiveAccessInvalidation,
} from './effective-access-invalidation';

export const useAuthSessionEffects = (
  base: AuthSessionBase,
  loadUser: (mode: AuthLoadMode) => Promise<boolean>
) => {
  const {
    confirmedUserRef,
    inFlightSilentLoadRef,
    user,
    clearSessionExpiryTimer,
    sessionExpiresAt,
    preExpiryRecoveryAttemptsRef,
    sessionExpiryTimeoutRef,
    authFlowIdRef,
    authAttemptRef,
    recordTrail,
  } = base;
  const refreshSessionAndAccess = React.useCallback(async () => {
    const refreshed = await loadUser('background');
    if (refreshed) requestEffectiveAccessInvalidation();
  }, [loadUser]);

  React.useEffect(() => {
    const currentDocument = globalThis.document;
    if (!currentDocument) {
      return;
    }

    const handleVisibilityChange = () => {
      if (currentDocument.visibilityState !== 'visible' || !confirmedUserRef.current) {
        return;
      }

      revalidateEffectiveAccessAfterSessionCheck(() => loadUser('background'));
    };

    currentDocument.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      currentDocument.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [confirmedUserRef, loadUser]);

  React.useEffect(() => {
    const currentWindow = globalThis.window;
    if (!currentWindow || !user?.moduleAccessPending) {
      return;
    }

    const intervalId = currentWindow.setInterval(() => {
      requestEffectiveAccessInvalidation();
      void refreshSessionAndAccess();
    }, MODULE_ACCESS_REVALIDATION_INTERVAL_MS);

    return () => {
      currentWindow.clearInterval(intervalId);
    };
  }, [refreshSessionAndAccess, user?.moduleAccessPending]);

  React.useEffect(() => {
    clearSessionExpiryTimer();

    const expiresAt = sessionExpiresAt;
    if (!user || expiresAt === null || typeof globalThis.window === 'undefined') {
      return;
    }

    const attemptCount =
      preExpiryRecoveryAttemptsRef.current.expiresAt === expiresAt
        ? preExpiryRecoveryAttemptsRef.current.count
        : 0;
    let disposed = false;
    const cleanup = () => {
      disposed = true;
      clearSessionExpiryTimer();
    };
    const afterCurrentCheck = (run: () => void): void => {
      if (disposed || confirmedUserRef.current !== user) return;
      const currentCheck =
        readPendingEffectiveAccessSessionCheck() ?? inFlightSilentLoadRef.current;
      if (currentCheck) {
        void currentCheck.then(() => afterCurrentCheck(run));
      } else {
        run();
      }
    };
    const checkExpiredSession = () =>
      afterCurrentCheck(() => {
        // The third state marks the final check so a stale expiry cannot schedule it again.
        preExpiryRecoveryAttemptsRef.current = { expiresAt, count: 3 };
        revalidateEffectiveAccessAfterSessionCheck(() => loadUser('expiry'));
      });

    const renewSession = (attempt: number, delayMs: number) =>
      afterCurrentCheck(() => {
        const mode = Date.now() >= expiresAt ? 'expiry' : 'background';
        const count = mode === 'expiry' ? 3 : attempt + 1;
        preExpiryRecoveryAttemptsRef.current = {
          expiresAt,
          count,
        };
        logBrowserOperationStart(authLogger, 'auth_pre_expiry_recovery_started', {
          auth_flow_id: authFlowIdRef.current,
          attempt: authAttemptRef.current,
          operation: 'pre_expiry_session_recovery',
          expires_at: expiresAt,
          lead_ms: PRE_EXPIRY_REAUTH_LEAD_MS,
          delay_ms: delayMs,
        });
        recordTrail('auth_pre_expiry_recovery_started', {
          recoveryStep: 'pre_expiry_session_check',
          result: 'started',
          safeDetails: {
            auth_flow_id: authFlowIdRef.current,
            recovery_step: 'pre_expiry_session_check',
          },
        });
        revalidateEffectiveAccessAfterSessionCheck(async () => {
          const refreshed = await loadUser(mode);
          // A transient failure can leave the confirmed user and expiry unchanged.
          if (!disposed && confirmedUserRef.current === user) {
            scheduleSessionCheck(count);
          }
          return refreshed;
        });
      });

    const scheduleSessionCheck = (attempt: number) => {
      const msUntilExpiry = expiresAt - Date.now();
      if (msUntilExpiry <= 0) {
        if (attempt < 3) checkExpiredSession();
        return;
      }
      if (attempt >= 2) {
        sessionExpiryTimeoutRef.current = globalThis.window.setTimeout(
          checkExpiredSession,
          msUntilExpiry
        );
        return;
      }
      const delayMs =
        msUntilExpiry > PRE_EXPIRY_REAUTH_LEAD_MS
          ? msUntilExpiry - PRE_EXPIRY_REAUTH_LEAD_MS
          : attempt > 0
            ? computePreExpiryRetryDelayMs(msUntilExpiry)
            : 0;
      sessionExpiryTimeoutRef.current = globalThis.window.setTimeout(
        () => renewSession(attempt, delayMs),
        delayMs
      );
    };

    scheduleSessionCheck(attemptCount);

    recordTrail('auth_pre_expiry_recovery_scheduled', {
      recoveryStep: 'pre_expiry_timer_scheduled',
      result: 'scheduled',
      safeDetails: {
        auth_flow_id: authFlowIdRef.current,
        recovery_step: 'pre_expiry_timer_scheduled',
      },
    });

    return cleanup;
  }, [
    clearSessionExpiryTimer,
    loadUser,
    inFlightSilentLoadRef,
    recordTrail,
    sessionExpiresAt,
    user,
  ]);

  React.useEffect(() => {
    void loadUser('foreground');
  }, [loadUser]);
};
