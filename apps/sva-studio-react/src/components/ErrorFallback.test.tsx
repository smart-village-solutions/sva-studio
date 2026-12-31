import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invalidateMock = vi.fn();
const browserLoggerMock = vi.hoisted(() => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({
    invalidate: invalidateMock,
  }),
}));

vi.mock('@sva/monitoring-client/logging', () => ({
  createBrowserLogger: () => browserLoggerMock,
}));

afterEach(() => {
  cleanup();
  invalidateMock.mockReset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  window.history.replaceState({}, '', '/');
  invalidateMock.mockResolvedValue(undefined);
  browserLoggerMock.debug.mockReset();
  browserLoggerMock.info.mockReset();
  browserLoggerMock.warn.mockReset();
  browserLoggerMock.error.mockReset();
});

const importErrorFallback = async () => {
  const mod = await import('./ErrorFallback');
  return mod.default;
};

describe('ErrorFallback', () => {
  it(
    'renders the localized fallback and retries via router invalidation',
    async () => {
      const resetMock = vi.fn();
      const ErrorFallback = await importErrorFallback();

      render(
        <ErrorFallback
          error={new Error('kaputt')}
          reset={resetMock}
          info={{ componentStack: '' }}
        />
      );

      expect(screen.getAllByRole('alert')).toHaveLength(2);
      fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));

      expect(resetMock).toHaveBeenCalledTimes(1);
      expect(invalidateMock).toHaveBeenCalledTimes(1);
    },
    10_000
  );

  it.each([
    {
      label: 'reports a sanitized error when router invalidation rejects',
      rejection: new Error('private router response'),
      reportErrorAvailable: true,
      expectedReports: ['Route retry failed'],
      expectedLogCalls: [],
    },
    {
      label: 'uses the browser logger when native error reporting is unavailable',
      rejection: new Error('private router response'),
      reportErrorAvailable: false,
      expectedReports: [],
      expectedLogCalls: [['Route retry failed']],
    },
    {
      label: 'does not report router failures already correlated by Mainserver',
      rejection: Object.assign(new Error('private server response'), {
        requestId: 'mainserver-request-1',
      }),
      reportErrorAvailable: true,
      expectedReports: [],
      expectedLogCalls: [],
    },
  ])('$label', async ({ rejection, reportErrorAvailable, expectedReports, expectedLogCalls }) => {
    const reportErrorMock = vi.fn<(error: Error) => void>();
    vi.stubGlobal('reportError', reportErrorAvailable ? reportErrorMock : undefined);
    invalidateMock.mockRejectedValueOnce(rejection);
    const ErrorFallback = await importErrorFallback();

    render(
      <ErrorFallback error={new Error('kaputt')} reset={vi.fn()} info={{ componentStack: '' }} />
    );
    browserLoggerMock.error.mockClear();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    });

    expect(reportErrorMock.mock.calls.map(([error]) => error.message)).toEqual(expectedReports);
    expect(browserLoggerMock.error.mock.calls).toEqual(expectedLogCalls);
  });

  it('shows debug details only with explicit opt-in on local hosts', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_ENABLE_ERROR_DEBUG_DETAILS', 'true');
    const ErrorFallback = await importErrorFallback();

    render(
      <ErrorFallback error={new Error('debug details')} reset={vi.fn()} info={{ componentStack: '' }} />
    );

    expect(screen.getByText('Lokale Diagnose')).toBeTruthy();
    expect(screen.getByText('debug details')).toBeTruthy();
  });

  it('logs through the browser logger in development mode', async () => {
    vi.resetModules();
    vi.stubEnv('DEV', true);
    const ErrorFallback = await importErrorFallback();

    render(<ErrorFallback error={new Error('kaputt')} reset={vi.fn()} info={{ componentStack: '' }} />);

    expect(browserLoggerMock.error).toHaveBeenCalledWith(
      'Route rendering failed',
      expect.objectContaining({
        error: expect.any(Error),
      })
    );
  });
});
