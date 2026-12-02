import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  publishSessionAccessSnapshot,
  readSessionAccessSnapshot,
  readVerifiedSessionAccessSnapshot,
  resetSessionAccessSnapshot,
} from '@sva/plugin-sdk';

import { clearAuthDiagnosticTrail, readAuthDiagnosticTrail } from '../lib/auth-diagnostics';
import { redirectToLogin, redirectToSessionExpiredNotice } from './auth-provider-helpers';
import { AuthProvider, useAuth } from './auth-provider';
import {
  getEffectiveAccessInvalidationGeneration,
  getEffectiveAccessRevalidationGeneration,
  isEffectiveAccessSessionCheckPending,
} from './effective-access-invalidation';

const browserLoggerMock = vi.hoisted(() => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));
let cookieState = '';

const localStorageState = new Map<string, string>();
const sessionStorageState = new Map<string, string>();
const localStorageMock = {
  getItem: vi.fn((key: string) => localStorageState.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => {
    localStorageState.set(key, value);
  }),
  removeItem: vi.fn((key: string) => {
    localStorageState.delete(key);
  }),
  clear: vi.fn(() => {
    localStorageState.clear();
  }),
};
const sessionStorageMock = {
  getItem: vi.fn((key: string) => sessionStorageState.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => {
    sessionStorageState.set(key, value);
  }),
  removeItem: vi.fn((key: string) => {
    sessionStorageState.delete(key);
  }),
  clear: vi.fn(() => {
    sessionStorageState.clear();
  }),
};

const createJsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'X-Request-Id': `req-${status}`,
    },
  });

const requireScheduledCallback = (callback: (() => void) | null): (() => void) => {
  if (callback === null) {
    throw new Error('Expected scheduled auth refresh callback to be registered.');
  }
  return callback;
};

const removeTestDocumentProperty = (property: string) => {
  Reflect.deleteProperty(document as Document & Record<string, unknown>, property);
};

const requireFetchResolver = <T,>(resolver: ((value: T) => void) | null): ((value: T) => void) => {
  if (resolver === null) {
    throw new Error('Expected deferred fetch resolver to be registered.');
  }
  return resolver;
};

vi.mock('@sva/monitoring-client/logging', () => ({
  createBrowserLogger: () => browserLoggerMock,
}));

const AuthProbe = () => {
  const auth = useAuth();

  return (
    <div>
      <p data-testid="status">{auth.isLoading ? 'loading' : 'ready'}</p>
      <p data-testid="authenticated">{auth.isAuthenticated ? 'yes' : 'no'}</p>
      <p data-testid="has-resolved-session">{auth.hasResolvedSession ? 'yes' : 'no'}</p>
      <p data-testid="is-recovering-session">{auth.isRecoveringSession ? 'yes' : 'no'}</p>
      <p data-testid="session-recovery-failed">{auth.sessionRecoveryFailed ? 'yes' : 'no'}</p>
      <p data-testid="dev-auth-available">{auth.isDevAuthAvailable ? 'yes' : 'no'}</p>
      <p data-testid="user-id">{auth.user?.id ?? 'none'}</p>
      <p data-testid="user-roles">{auth.user?.roles.join(',') ?? 'none'}</p>
      <p data-testid="error-code">{auth.error instanceof Error ? auth.error.message : 'none'}</p>
      <button type="button" onClick={() => void auth.refetch()}>
        refetch
      </button>
      <button type="button" onClick={() => void auth.loginWithDevAuth()}>
        dev-login
      </button>
      <button type="button" onClick={() => void auth.refreshSession()}>
        refresh-session
      </button>
      <button type="button" onClick={() => void auth.logout()}>
        logout
      </button>
    </div>
  );
};

describe('AuthProvider', () => {
  beforeEach(() => {
    clearAuthDiagnosticTrail();
    resetSessionAccessSnapshot();
    vi.stubEnv('VITE_SVA_DEV_AUTH', 'false');
    vi.stubEnv('VITE_MOCK_AUTH', 'false');
    cookieState = '';
    localStorageState.clear();
    sessionStorageState.clear();
    localStorageMock.getItem.mockClear();
    localStorageMock.setItem.mockClear();
    localStorageMock.removeItem.mockClear();
    localStorageMock.clear.mockClear();
    sessionStorageMock.getItem.mockClear();
    sessionStorageMock.setItem.mockClear();
    sessionStorageMock.removeItem.mockClear();
    sessionStorageMock.clear.mockClear();
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: localStorageMock,
    });
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      value: sessionStorageMock,
    });
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: () => cookieState,
      set: (value: string) => {
        cookieState = value;
      },
    });
  });

  afterEach(() => {
    clearAuthDiagnosticTrail();
    resetSessionAccessSnapshot();
    cleanup();
    vi.useRealTimers();
    browserLoggerMock.debug.mockReset();
    browserLoggerMock.info.mockReset();
    browserLoggerMock.warn.mockReset();
    browserLoggerMock.error.mockReset();
    localStorageState.clear();
    sessionStorageState.clear();
    window.history.replaceState({}, '', '/');
    vi.unstubAllGlobals();
  });

  it('loads authenticated user via /auth/me', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
            permissionActions: ['waste-management.read', 'waste-management.settings.manage'],
          },
        })
      )
    );

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    expect(screen.getByTestId('authenticated').textContent).toBe('yes');
    expect(screen.getByTestId('has-resolved-session').textContent).toBe('yes');
    expect(screen.getByTestId('session-recovery-failed').textContent).toBe('no');
    expect(screen.getByTestId('dev-auth-available').textContent).toBe('no');
    expect(screen.getByTestId('user-id').textContent).toBe('user-1');
    expect(screen.getByTestId('user-roles').textContent).toBe('editor');
    expect(browserLoggerMock.info).toHaveBeenCalledWith(
      'auth_session_authenticated',
      expect.objectContaining({
        operation: 'load_session',
        instance_id: 'instance-1',
      })
    );
    expect(readSessionAccessSnapshot()).toEqual({
      isResolved: false,
      hasError: false,
      permissionActions: [],
      unscopedPermissionActions: [],
      assignedModules: [],
      roles: [],
    });
  });

  it('starts a non-blocking projected content refresh after a successful login session load', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
            permissionActions: ['news.read', 'events.read'],
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            status: 'accepted',
            syncStates: [],
          },
        })
      );

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        '/api/v1/iam/contents/refresh',
        expect.objectContaining({
          body: JSON.stringify({
            visibleTypes: ['news.article', 'events.event-record'],
          }),
          method: 'POST',
          credentials: 'include',
          signal: expect.any(AbortSignal),
        })
      );
    });

    expect(screen.getByTestId('authenticated').textContent).toBe('yes');
    expect(screen.getByTestId('has-resolved-session').textContent).toBe('yes');
  });

  it('does not start the projected content warm-up without readable mainserver permissions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      createJsonResponse(200, {
        user: {
          id: 'user-1',
          roles: ['editor'],
          instanceId: 'instance-1',
          permissionActions: ['content.read', 'waste-management.read'],
        },
      })
    );

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/auth/me',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it.each([false, true])('renews the session silently (delayed timer: %s)', async (delayed) => {
    const now = new Date('2026-05-06T12:00:00.000Z');
    const dateNowSpy = vi.spyOn(Date, 'now').mockReturnValue(now.getTime());
    let scheduledCallback: (() => void) | null = null;
    const originalSetTimeout = window.setTimeout.bind(window);
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout').mockImplementation(((
      handler: TimerHandler,
      timeout?: number,
      ...args: unknown[]
    ): number => {
      if (timeout === 60_000 && scheduledCallback === null && typeof handler === 'function') {
        const callback = handler as (...callbackArgs: unknown[]) => void;
        scheduledCallback = () => {
          callback(...args);
        };
      }
      return originalSetTimeout(handler, timeout, ...args);
    }) as typeof window.setTimeout);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          expiresAt: now.getTime() + 120_000,
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          expiresAt: now.getTime() + 240_000,
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      );

    vi.stubGlobal('fetch', fetchMock);

    const { unmount } = render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const accessGenerationBeforeRenewal = getEffectiveAccessInvalidationGeneration();
    const revalidationBeforeRenewal = getEffectiveAccessRevalidationGeneration();
    await waitFor(() => {
      expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 60_000);
      expect(scheduledCallback).not.toBeNull();
    });

    if (delayed) dateNowSpy.mockReturnValue(now.getTime() + 121_000);
    requireScheduledCallback(scheduledCallback)();

    await waitFor(() => {
      expect(document.querySelector('iframe[title="silent-auth-recovery"]')).not.toBeNull();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const wasPendingDuringRenewal = isEffectiveAccessSessionCheckPending();
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'sva-auth:silent-sso', status: 'success' },
      })
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(isEffectiveAccessSessionCheckPending()).toBe(false);
    });
    expect(wasPendingDuringRenewal).toBe(true);
    await waitFor(() => {
      expect(getEffectiveAccessRevalidationGeneration()).toBe(revalidationBeforeRenewal + 1);
      expect(getEffectiveAccessInvalidationGeneration()).toBe(accessGenerationBeforeRenewal);
    });

    expect(readAuthDiagnosticTrail()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ event: 'auth_pre_expiry_recovery_scheduled' }),
        expect.objectContaining({ event: 'auth_pre_expiry_recovery_started' }),
      ])
    );

    unmount();
    setTimeoutSpy.mockRestore();
    dateNowSpy.mockRestore();
  });

  it.each(['expiry 503', 'focus 503', 'focus 200'])('checks expiry after %s', async (outcome) => {
    const baseTime = new Date('2026-05-06T12:00:00.000Z');
    let currentTimeMs = baseTime.getTime();
    const dateNowSpy = vi.spyOn(Date, 'now').mockImplementation(() => currentTimeMs);
    const scheduledCallbacks: Array<() => void> = [];
    const scheduledAuthTimeouts: number[] = [];
    let expiryCallback: (() => void) | null = null;
    const originalSetTimeout = window.setTimeout.bind(window);
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout').mockImplementation(((
      handler: TimerHandler,
      timeout?: number,
      ...args: unknown[]
    ): number => {
      if (
        typeof handler === 'function' &&
        typeof timeout === 'number' &&
        timeout >= 59_000 &&
        timeout <= 60_000
      ) {
        const callback = handler as (...callbackArgs: unknown[]) => void;
        scheduledAuthTimeouts.push(timeout);
        scheduledCallbacks.push(() => {
          callback(...args);
        });
      }
      if (timeout === 999 && typeof handler === 'function') {
        const callback = handler as (...callbackArgs: unknown[]) => void;
        expiryCallback = () => callback(...args);
      }
      return originalSetTimeout(handler, timeout, ...args);
    }) as typeof window.setTimeout);

    const activeSession = (seconds: number) =>
      createJsonResponse(200, {
        expiresAt: baseTime.getTime() + seconds * 1_000,
        user: { id: 'user-1', roles: ['editor'], instanceId: 'instance-1' },
      });
    let finishFocusCheck!: (response: Response) => void;
    let finishFinalCheck!: (response: Response) => void;
    const failedFocusCheck = new Promise<Response>((resolve) => {
      finishFocusCheck = resolve;
    });
    const finalCheck = new Promise<Response>((resolve) => {
      finishFinalCheck = resolve;
    });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    onTestFinished(async () => {
      await act(async () => {
        finishFocusCheck(createJsonResponse(503, {}));
        finishFinalCheck(createJsonResponse(503, {}));
      });
      visibility.mockRestore();
      setTimeoutSpy.mockRestore();
      dateNowSpy.mockRestore();
    });
    const focusFailed = outcome === 'focus 503';
    const focusRenewed = outcome === 'focus 200';
    const fetchMock = vi.fn().mockResolvedValueOnce(activeSession(120));
    if (focusFailed) fetchMock.mockReturnValueOnce(failedFocusCheck);
    fetchMock
      .mockResolvedValueOnce(activeSession(120))
      .mockResolvedValueOnce(activeSession(120))
      .mockReturnValueOnce(finalCheck);

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    await waitFor(() => {
      expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 60_000);
      expect(scheduledCallbacks).toHaveLength(1);
    });

    currentTimeMs += 60_000;
    if (focusFailed) {
      await act(async () => document.dispatchEvent(new Event('visibilitychange')));
      expect(fetchMock).toHaveBeenCalledTimes(2);
    }
    await act(async () => scheduledCallbacks[0]?.());
    if (focusFailed) {
      expect(document.querySelector('iframe[title="silent-auth-recovery"]')).toBeNull();
      await act(async () => finishFocusCheck(createJsonResponse(503, {})));
    }

    await waitFor(() => {
      expect(document.querySelector('iframe[title="silent-auth-recovery"]')).not.toBeNull();
    });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'sva-auth:silent-sso', status: 'failure' },
      })
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(focusFailed ? 3 : 2);
    });

    await waitFor(() => {
      expect(scheduledAuthTimeouts).toEqual([60_000, 59_000]);
      expect(scheduledCallbacks).toHaveLength(2);
    });

    currentTimeMs += 59_000;
    await act(async () => {
      scheduledCallbacks[1]?.();
      await Promise.resolve();
    });
    currentTimeMs += 1;
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'sva-auth:silent-sso', status: 'failure' },
      })
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(focusFailed ? 4 : 3));
    expect(scheduledAuthTimeouts).toEqual([60_000, 59_000]);
    expect(
      readAuthDiagnosticTrail().filter(({ event }) => event === 'auth_pre_expiry_recovery_started')
    ).toHaveLength(2);

    await waitFor(() => expect(expiryCallback).not.toBeNull());
    currentTimeMs += 999;
    if (focusRenewed) {
      await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    }
    await act(async () => requireScheduledCallback(expiryCallback)());
    const expectedCalls = focusFailed ? 5 : 4;
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(expectedCalls));
    const statusDuringFinalCheck = screen.getByTestId('status').textContent;
    await act(async () =>
      finishFinalCheck(outcome === 'expiry 503' ? createJsonResponse(503, {}) : activeSession(240))
    );
    expect(statusDuringFinalCheck).toBe('ready');
    expect(screen.getByTestId('authenticated').textContent).toBe(
      outcome === 'expiry 503' ? 'no' : 'yes'
    );
    expect(fetchMock).toHaveBeenCalledTimes(expectedCalls);
  });

  it('resolves to the signed-out state immediately while silent recovery still runs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        createJsonResponse(401, {
          error: {
            code: 'unauthorized',
            message: 'invalid',
            classification: 'session_store_or_session_hydration',
            status: 'recovery_laeuft',
            recommendedAction: 'erneut_anmelden',
            safeDetails: {
              reason_code: 'invalid_session',
            },
          },
          requestId: 'req-auth-401',
        })
      )
    );

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('is-recovering-session').textContent).toBe('yes');
    });

    expect(screen.getByTestId('status').textContent).toBe('ready');
    expect(screen.getByTestId('authenticated').textContent).toBe('no');
    expect(screen.getByTestId('has-resolved-session').textContent).toBe('yes');
    expect(screen.getByTestId('user-id').textContent).toBe('none');

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'sva-auth:silent-sso', status: 'failure' },
      })
    );

    await waitFor(() => {
      expect(screen.getByTestId('is-recovering-session').textContent).toBe('no');
    });

    expect(browserLoggerMock.info).toHaveBeenCalledWith(
      'auth_session_unauthenticated',
      expect.objectContaining({
        status: 401,
      })
    );
  });

  it('attempts silent session recovery once after a 401 and retries the session lookup', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(401, {
          error: {
            code: 'unauthorized',
            message: 'expired',
            classification: 'session_store_or_session_hydration',
            status: 'recovery_laeuft',
            recommendedAction: 'erneut_anmelden',
            safeDetails: {
              reason_code: 'session_expired',
            },
          },
          requestId: 'req-auth-401',
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-2',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      );

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('is-recovering-session').textContent).toBe('yes');
    });
    expect(screen.getByTestId('status').textContent).toBe('ready');
    expect(screen.getByTestId('authenticated').textContent).toBe('no');
    expect(screen.getByTestId('has-resolved-session').textContent).toBe('yes');

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'sva-auth:silent-sso', status: 'success' },
      })
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(screen.getByTestId('is-recovering-session').textContent).toBe('no');
    });
    expect(screen.getByTestId('has-resolved-session').textContent).toBe('yes');
    expect(browserLoggerMock.info).toHaveBeenCalledWith(
      'auth_silent_recovery_succeeded',
      expect.objectContaining({
        operation: 'silent_session_recovery',
      })
    );
  });

  it('stays unauthenticated when silent recovery fails', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      createJsonResponse(401, {
        error: {
          code: 'unauthorized',
          message: 'expired',
          classification: 'session_store_or_session_hydration',
          status: 'recovery_laeuft',
          recommendedAction: 'erneut_anmelden',
          safeDetails: {
            reason_code: 'session_expired',
          },
        },
        requestId: 'req-auth-401',
      })
    );

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('is-recovering-session').textContent).toBe('yes');
    });
    expect(screen.getByTestId('status').textContent).toBe('ready');
    expect(screen.getByTestId('authenticated').textContent).toBe('no');
    expect(screen.getByTestId('has-resolved-session').textContent).toBe('yes');

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'sva-auth:silent-sso', status: 'failed' },
      })
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    expect(screen.getByTestId('authenticated').textContent).toBe('no');
    expect(screen.getByTestId('is-recovering-session').textContent).toBe('no');
    expect(screen.getByTestId('session-recovery-failed').textContent).toBe('no');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('marks a known session as expired and redirects to the notice page after failed recovery', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      createJsonResponse(401, {
        error: {
          code: 'unauthorized',
          message: 'expired',
          classification: 'session_store_or_session_hydration',
          status: 'recovery_laeuft',
          recommendedAction: 'erneut_anmelden',
          safeDetails: {
            reason_code: 'session_expired',
          },
        },
        requestId: 'req-auth-401',
      })
    );
    const assignMock = vi.fn();
    const originalLocation = window.location;

    window.localStorage.setItem('sva_auth_had_session', '1');
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        pathname: '/admin/users',
        search: '?page=2',
        assign: assignMock,
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('is-recovering-session').textContent).toBe('yes');
    });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'sva-auth:silent-sso', status: 'failed' },
      })
    );

    await waitFor(() => {
      expect(screen.getByTestId('session-recovery-failed').textContent).toBe('yes');
    });

    expect(assignMock).toHaveBeenCalledWith(
      '/?auth=session-expired&returnTo=%2Fadmin%2Fusers%3Fpage%3D2'
    );

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('marks a known session as expired when auth me still returns 401 after successful recovery', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(401, {
          error: {
            code: 'unauthorized',
            message: 'expired',
            classification: 'session_store_or_session_hydration',
            status: 'recovery_laeuft',
            recommendedAction: 'erneut_anmelden',
            safeDetails: {
              reason_code: 'session_expired',
            },
          },
          requestId: 'req-auth-401',
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(401, {
          error: {
            code: 'unauthorized',
            message: 'expired-again',
            classification: 'session_store_or_session_hydration',
            status: 'recovery_laeuft',
            recommendedAction: 'erneut_anmelden',
            safeDetails: {
              reason_code: 'session_expired',
            },
          },
          requestId: 'req-auth-401-retry',
        })
      );
    const assignMock = vi.fn();
    const originalLocation = window.location;

    window.localStorage.setItem('sva_auth_had_session', '1');
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        origin: originalLocation.origin,
        pathname: '/admin/users',
        search: '?page=2',
        assign: assignMock,
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('is-recovering-session').textContent).toBe('yes');
    });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'sva-auth:silent-sso', status: 'success' },
      })
    );

    await waitFor(() => {
      expect(screen.getByTestId('session-recovery-failed').textContent).toBe('yes');
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(assignMock).toHaveBeenCalledWith(
      '/?auth=session-expired&returnTo=%2Fadmin%2Fusers%3Fpage%3D2'
    );

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it.each([false, true])(
    'handles a missing session cookie for known sessions with dev auth %s',
    async (devAuth) => {
      vi.stubEnv('VITE_SVA_DEV_AUTH', String(devAuth));
      const fetchMock = vi.fn().mockResolvedValueOnce(
        createJsonResponse(401, {
          error: {
            code: 'unauthorized',
            message: 'missing session',
            classification: 'session_store_or_session_hydration',
            status: 'recovery_laeuft',
            recommendedAction: 'erneut_anmelden',
            safeDetails: {
              reason_code: 'missing_session_cookie',
            },
          },
          requestId: 'req-auth-401',
        })
      );
      const assignMock = vi.fn();
      const originalLocation = window.location;

      window.localStorage.setItem('sva_auth_had_session', '1');
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: {
          ...originalLocation,
          origin: originalLocation.origin,
          pathname: '/',
          search: '',
          assign: assignMock,
        },
      });
      vi.stubGlobal('fetch', fetchMock);

      render(
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('session-recovery-failed').textContent).toBe(
          devAuth ? 'no' : 'yes'
        );
        expect(screen.getByTestId('status').textContent).toBe('ready');
        expect(screen.getByTestId('authenticated').textContent).toBe('no');
      });

      if (devAuth) {
        expect(assignMock).not.toHaveBeenCalled();
        expect(fetchMock).toHaveBeenCalledTimes(1);
      } else {
        expect(assignMock).toHaveBeenCalledWith('/auth/login?returnTo=%2F');
      }

      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  );

  it('ignores cross-origin silent-sso messages and accepts same-origin success', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(401, {
          error: {
            code: 'unauthorized',
            message: 'expired',
            classification: 'session_store_or_session_hydration',
            status: 'recovery_laeuft',
            recommendedAction: 'erneut_anmelden',
            safeDetails: {
              reason_code: 'session_expired',
            },
          },
          requestId: 'req-auth-401',
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-3',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      );

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('is-recovering-session').textContent).toBe('yes');
    });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://example.invalid',
        data: { type: 'sva-auth:silent-sso', status: 'success' },
      })
    );

    await waitFor(() => {
      expect(screen.getByTestId('is-recovering-session').textContent).toBe('yes');
    });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'sva-auth:silent-sso', status: 'success' },
      })
    );

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('yes');
    });
  });

  it('supports explicit refetch', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['admin'],
            instanceId: 'instance-1',
          },
        })
      );

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('user-id').textContent).toBe('user-1');
    });

    fireEvent.click(screen.getByRole('button', { name: 'refetch' }));

    await waitFor(() => {
      expect(screen.getByTestId('user-id').textContent).toBe('user-1');
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/auth/me',
      expect.objectContaining({
        credentials: 'include',
        signal: expect.any(AbortSignal),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/auth/me',
      expect.objectContaining({
        credentials: 'include',
        signal: expect.any(AbortSignal),
      })
    );
  });

  it.each([
    { status: 200, roles: 'editor', invalidations: 0, revalidations: 1 },
    { status: 403, roles: 'none', invalidations: 1, revalidations: 0 },
  ])('revalidates the session when the document becomes visible again ($status)', async ({
    status,
    roles,
    invalidations,
    revalidations,
  }) => {
    let visibilityState: DocumentVisibilityState = 'hidden';
    let resolveVisibleSession: ((response: Response) => void) | null = null;
    const originalVisibilityStateDescriptor = Object.getOwnPropertyDescriptor(
      document,
      'visibilityState'
    );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      )
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveVisibleSession = resolve;
          })
      );

    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });

    try {
      render(
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('status').textContent).toBe('ready');
      });

      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'));
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const accessGenerationBeforeResume = getEffectiveAccessInvalidationGeneration();
      const revalidationBeforeResume = getEffectiveAccessRevalidationGeneration();
      publishSessionAccessSnapshot({
        isResolved: true,
        subjectId: 'user-1',
        instanceId: 'instance-1',
        organizationId: null,
        permissionActions: ['content.read'],
        assignedModules: [],
        roles: ['editor'],
      });
      const visibleAccess = readVerifiedSessionAccessSnapshot();
      expect(visibleAccess?.isResolved).toBe(true);

      visibilityState = 'visible';
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'));
        document.dispatchEvent(new Event('visibilitychange'));
      });

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });
      expect(screen.getByTestId('status').textContent).toBe('ready');
      expect(readSessionAccessSnapshot()).toBe(visibleAccess);
      expect(readVerifiedSessionAccessSnapshot()).toBeUndefined();
      expect(getEffectiveAccessInvalidationGeneration()).toBe(accessGenerationBeforeResume);
      expect(getEffectiveAccessRevalidationGeneration()).toBe(revalidationBeforeResume);

      await act(async () => {
        requireFetchResolver(resolveVisibleSession)(
          createJsonResponse(status, {
            user: { id: 'user-1', roles: ['editor'], instanceId: 'instance-1' },
          })
        );
      });

      expect(screen.getByTestId('user-roles').textContent).toBe(roles);
      expect(getEffectiveAccessInvalidationGeneration()).toBe(
        accessGenerationBeforeResume + invalidations
      );
      expect(getEffectiveAccessRevalidationGeneration()).toBe(
        revalidationBeforeResume + revalidations
      );
    } finally {
      if (originalVisibilityStateDescriptor) {
        Object.defineProperty(document, 'visibilityState', originalVisibilityStateDescriptor);
      } else {
        removeTestDocumentProperty('visibilityState');
      }
    }
  });

  it('revalidates tenant module access while lifecycle readiness is pending', async () => {
    let intervalCallback: (() => void) | undefined;
    const originalSetInterval = window.setInterval;
    const originalClearInterval = window.clearInterval;
    const setIntervalSpy = vi.spyOn(window, 'setInterval').mockImplementation(((
      handler: TimerHandler,
      timeout?: number
    ) => {
      if (timeout === 10_000) {
        intervalCallback = handler as () => void;
        return 7_777 as unknown as ReturnType<typeof window.setInterval>;
      }
      return originalSetInterval(handler, timeout);
    }) as typeof window.setInterval);
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval').mockImplementation((intervalId) => {
      if (intervalId !== (7_777 as unknown as number)) {
        originalClearInterval(intervalId);
      }
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
            assignedModules: [],
            moduleAccessPending: true,
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
            assignedModules: ['waste-management'],
            moduleAccessPending: false,
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 10_000));

    await act(async () => {
      intervalCallback?.();
      await Promise.resolve();
    });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(clearIntervalSpy).toHaveBeenCalledWith(7_777));
  });

  it('joins an in-flight session refresh and revalidates access once for repeated visibility events', async () => {
    let visibilityState: DocumentVisibilityState = 'hidden';
    let resolveSecondFetch: ((response: Response) => void) | null = null;
    const originalVisibilityStateDescriptor = Object.getOwnPropertyDescriptor(
      document,
      'visibilityState'
    );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      )
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveSecondFetch = resolve;
          })
      );

    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });

    try {
      render(
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('status').textContent).toBe('ready');
      });
      await waitFor(() => {
        expect(screen.getByTestId('has-resolved-session').textContent).toBe('yes');
        expect(screen.getByTestId('authenticated').textContent).toBe('yes');
        expect(screen.getByTestId('user-id').textContent).toBe('user-1');
      });

      const revalidationBeforeResume = getEffectiveAccessRevalidationGeneration();
      fireEvent.click(screen.getByRole('button', { name: 'refresh-session' }));
      visibilityState = 'visible';
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'));
        document.dispatchEvent(new Event('visibilitychange'));
      });

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });

      requireFetchResolver(resolveSecondFetch)(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor', 'system_admin'],
            instanceId: 'instance-1',
          },
        })
      );

      await waitFor(() => {
        expect(screen.getByTestId('user-roles').textContent).toContain('system_admin');
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(getEffectiveAccessRevalidationGeneration()).toBe(revalidationBeforeResume + 1);
    } finally {
      if (originalVisibilityStateDescriptor) {
        Object.defineProperty(document, 'visibilityState', originalVisibilityStateDescriptor);
      } else {
        removeTestDocumentProperty('visibilityState');
      }
    }
  });

  it('does not revalidate on visibility regain without a confirmed session snapshot', async () => {
    let visibilityState: DocumentVisibilityState = 'hidden';
    const originalVisibilityStateDescriptor = Object.getOwnPropertyDescriptor(
      document,
      'visibilityState'
    );
    const fetchMock = vi.fn().mockResolvedValue(
      createJsonResponse(401, {
        error: {
          code: 'unauthorized',
          message: 'expired',
          classification: 'session_store_or_session_hydration',
          status: 'recovery_laeuft',
          recommendedAction: 'erneut_anmelden',
          safeDetails: {
            reason_code: 'session_expired',
          },
        },
        requestId: 'req-auth-401',
      })
    );

    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });

    try {
      render(
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('status').textContent).toBe('ready');
      });

      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          data: { type: 'sva-auth:silent-sso', status: 'failed' },
        })
      );

      await waitFor(() => {
        expect(screen.getByTestId('authenticated').textContent).toBe('no');
      });

      visibilityState = 'visible';
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'));
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      if (originalVisibilityStateDescriptor) {
        Object.defineProperty(document, 'visibilityState', originalVisibilityStateDescriptor);
      } else {
        removeTestDocumentProperty('visibilityState');
      }
    }
  });

  it('keeps the last confirmed user snapshot while refreshing the session silently', async () => {
    let resolveSecondFetch: ((response: Response) => void) | null = null;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      )
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveSecondFetch = resolve;
          })
      );

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('user-id').textContent).toBe('user-1');
    });

    fireEvent.click(screen.getByRole('button', { name: 'refresh-session' }));

    expect(screen.getByTestId('status').textContent).toBe('ready');
    expect(screen.getByTestId('authenticated').textContent).toBe('yes');
    expect(screen.getByTestId('user-id').textContent).toBe('user-1');
    expect(screen.getByTestId('user-roles').textContent).toBe('editor');

    requireFetchResolver(resolveSecondFetch)(
      createJsonResponse(200, {
        user: {
          id: 'user-1',
          roles: ['editor', 'iam_admin'],
          instanceId: 'instance-1',
        },
      })
    );

    await waitFor(() => {
      expect(screen.getByTestId('user-roles').textContent).toContain('iam_admin');
    });
  });

  it('does not expose a foreground auth error when a silent session refresh fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      )
      .mockRejectedValueOnce(new Error('silent-refresh-failed'));

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('user-id').textContent).toBe('user-1');
    });

    fireEvent.click(screen.getByRole('button', { name: 'refresh-session' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    expect(screen.getByTestId('authenticated').textContent).toBe('yes');
    expect(screen.getByTestId('user-id').textContent).toBe('user-1');
    expect(screen.getByTestId('error-code').textContent).toBe('none');
  });

  it('refreshes only the session snapshot and does not invalidate effective access or revoke the session', async () => {
    const initialInvalidationGeneration = getEffectiveAccessInvalidationGeneration();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['system_admin'],
            instanceId: 'instance-1',
          },
        })
      );

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    fireEvent.click(screen.getByRole('button', { name: 'refresh-session' }));

    await waitFor(() => {
      expect(screen.getByTestId('user-roles').textContent).toBe('system_admin');
    });

    expect(screen.getByTestId('status').textContent).toBe('ready');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/auth/me', expect.any(Object));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/auth/me', expect.any(Object));
    expect(fetchMock).not.toHaveBeenCalledWith('/auth/logout', expect.any(Object));
    expect(getEffectiveAccessInvalidationGeneration()).toBe(initialInvalidationGeneration);
  });

  it('resets local auth state on logout', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      )
      .mockResolvedValueOnce(createJsonResponse(200, { ok: true }));

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('yes');
    });

    fireEvent.click(screen.getByRole('button', { name: 'logout' }));

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('no');
    });

    expect(screen.getByTestId('session-recovery-failed').textContent).toBe('no');
    expect(window.localStorage.getItem('sva_auth_had_session')).toBeNull();
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/auth/logout',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        headers: {
          'x-sva-logout-intent': 'user',
        },
        signal: expect.any(AbortSignal),
      })
    );
  });

  it('supports explicit local dev login and uses the dedicated endpoint for logout in dev auth mode', async () => {
    vi.stubEnv('VITE_SVA_DEV_AUTH', 'true');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(401, {
          error: {
            code: 'unauthorized',
            message: 'missing session',
            classification: 'session_store_or_session_hydration',
            status: 'recovery_laeuft',
            recommendedAction: 'erneut_anmelden',
            safeDetails: {
              reason_code: 'missing_session_cookie',
            },
          },
          requestId: 'req-auth-401',
        })
      )
      .mockResolvedValueOnce(createJsonResponse(200, { ok: true }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'dev:local-admin',
            roles: ['system_admin'],
            instanceId: 'de-musterhausen',
          },
        })
      )
      .mockResolvedValueOnce(createJsonResponse(200, { ok: true }));

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    expect(screen.getByTestId('dev-auth-available').textContent).toBe('yes');

    fireEvent.click(screen.getByRole('button', { name: 'dev-login' }));

    cookieState = 'sva_dev_auth=1';

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('yes');
    });

    fireEvent.click(screen.getByRole('button', { name: 'logout' }));

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('no');
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/auth/dev-login?returnTo=%2F',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
        },
        signal: expect.any(AbortSignal),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/auth/dev-logout',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        signal: expect.any(AbortSignal),
      })
    );
  });

  it('keeps standard logout when dev auth is available but no dev auth session is active', async () => {
    vi.stubEnv('VITE_SVA_DEV_AUTH', 'true');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          user: {
            id: 'user-1',
            roles: ['editor'],
            instanceId: 'instance-1',
          },
        })
      )
      .mockResolvedValueOnce(createJsonResponse(200, { ok: true }));

    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('yes');
    });

    fireEvent.click(screen.getByRole('button', { name: 'logout' }));

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('no');
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/auth/logout',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        headers: {
          'x-sva-logout-intent': 'user',
        },
        signal: expect.any(AbortSignal),
      })
    );
  });

  it.each([redirectToLogin, redirectToSessionExpiredNotice])(
    'lets an unsaved editor retain its document during auth recovery',
    (redirect) => {
      const originalLocation = window.location;
      const assign = vi.fn();
      const retain = vi.fn((event: Event) => event.preventDefault());
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: {
          ...originalLocation,
          pathname: '/admin/news/new',
          search: '',
          assign,
        },
      });
      window.addEventListener('studio:auth-recovery-navigation', retain);
      try {
        redirect({ authFlowId: 'test-draft', attempt: 1 });
        expect(retain).toHaveBeenCalledOnce();
        expect(assign).not.toHaveBeenCalled();
      } finally {
        window.removeEventListener('studio:auth-recovery-navigation', retain);
        Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
      }
    }
  );

  it('stores a diagnostic trail with a shared authFlowId for failed recovery redirects', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      createJsonResponse(401, {
        error: {
          code: 'unauthorized',
          message: 'expired',
          classification: 'session_store_or_session_hydration',
          status: 'recovery_laeuft',
          recommendedAction: 'erneut_anmelden',
          safeDetails: {
            reason_code: 'session_expired',
          },
        },
        requestId: 'req-session-expired',
      })
    );
    const assignMock = vi.fn();
    const originalLocation = window.location;

    window.localStorage.setItem('sva_auth_had_session', '1');
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        pathname: '/admin/users',
        search: '?page=2',
        assign: assignMock,
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('is-recovering-session').textContent).toBe('yes');
    });

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'sva-auth:silent-sso', status: 'failed' },
      })
    );

    await waitFor(() => {
      expect(assignMock).toHaveBeenCalled();
    });

    const trail = readAuthDiagnosticTrail();
    expect(
      trail.some(
        (entry) =>
          entry.event === 'auth_me_401_received' && entry.requestId === 'req-session-expired'
      )
    ).toBe(true);
    expect(trail.some((entry) => entry.event === 'auth_redirect_session_expired')).toBe(true);
    expect(trail[0]?.authFlowId).toBeTruthy();
    const currentFlowId = trail.find(
      (entry) => entry.event === 'auth_me_401_received' && entry.requestId === 'req-session-expired'
    )?.authFlowId;
    expect(currentFlowId).toBeTruthy();
    expect(
      trail.some(
        (entry) =>
          entry.authFlowId === currentFlowId && entry.event === 'auth_silent_recovery_started'
      )
    ).toBe(true);
    expect(
      trail.some(
        (entry) =>
          entry.authFlowId === currentFlowId && entry.event === 'auth_redirect_session_expired'
      )
    ).toBe(true);

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });
});
