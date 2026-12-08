import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { normalizeWasteManagementSearchParams } from '../src/search-params.js';
import { WasteManagementMainserverSyncStatus } from '../src/waste-management-sync-status.js';

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
  }: {
    children: React.ReactNode;
    to: string;
    params: { jobId: string };
    search: { from: string; wasteReturn: Record<string, unknown> };
  }) => (
    <a data-return-search={JSON.stringify(search.wasteReturn)} href={`${to.replace('$jobId', params.jobId)}?from=${search.from}`}>
      {children as React.ReactNode}
    </a>
  ),
}));

const pt = (key: string, options?: Readonly<Record<string, string | number>>) =>
  options ? `${key}:${JSON.stringify(options)}` : key;

const baseProps = {
  canOpenJobDetails: true,
  canRunMainserverSync: true,
  error: false,
  loading: false,
  onStartSync: vi.fn(async () => undefined),
  pt,
  returnSearch: normalizeWasteManagementSearchParams({ tab: 'tours', q: 'Bio', page: 2 }),
  starting: false,
} as const;

describe('WasteManagementMainserverSyncStatus', () => {
  beforeEach(() => {
    baseProps.onStartSync.mockClear();
  });
  afterEach(cleanup);

  it('shows a calm clean state without a synchronization button', () => {
    render(
      <WasteManagementMainserverSyncStatus
        {...baseProps}
        status={{ sourceState: 'clean', expectedYearWindow: [2026, 2027] }}
      />
    );

    expect(screen.getByText('page.syncStatus.cleanTitle')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('includes the active Waste search in job links', () => {
    render(
      <WasteManagementMainserverSyncStatus
        {...baseProps}
        status={{
          sourceState: 'clean',
          expectedYearWindow: [2026, 2027],
          lastSuccessfulSync: {
            id: 'job-1',
            status: 'succeeded',
            finishedAt: '2026-01-02T10:00:00Z',
            sourceRevision: '1',
            yearWindow: [2026, 2027],
          },
        }}
      />
    );
    const link = screen.getByRole('link', { name: 'page.syncStatus.openLastSuccess' });
    expect(JSON.parse(link.getAttribute('data-return-search') ?? '{}')).toMatchObject({
      tab: 'tours',
      q: 'Bio',
      page: 2,
    });
  });

  it('exposes loading without an assertive alert and errors as an alert', () => {
    const { rerender } = render(
      <WasteManagementMainserverSyncStatus {...baseProps} loading status={null} />
    );

    expect(
      screen.getByText('page.syncStatus.loadingTitle').closest('section')?.getAttribute('aria-busy')
    ).toBe('true');
    expect(screen.queryByRole('alert')).toBeNull();

    rerender(<WasteManagementMainserverSyncStatus {...baseProps} error status={null} />);
    expect(screen.getByRole('alert').textContent).toContain('page.syncStatus.errorTitle');
  });

  it('renders unknown state fail-closed with a secondary retry action', () => {
    render(
      <WasteManagementMainserverSyncStatus
        {...baseProps}
        status={{ sourceState: 'unknown', expectedYearWindow: [2026, 2027] }}
      />
    );

    expect(screen.getByText('page.syncStatus.unknownTitle')).toBeTruthy();
    expect(screen.queryByText('page.syncStatus.finishChangesFirst')).toBeNull();
    expect(
      (
        screen.getByRole('button', {
          name: 'page.syncStatus.startAction',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
  });

  it('disables repeated starts while the synchronization request is pending', () => {
    render(
      <WasteManagementMainserverSyncStatus
        {...baseProps}
        starting
        status={{ sourceState: 'pending', expectedYearWindow: [2026, 2027] }}
      />
    );

    expect(
      (
        screen.getByRole('button', {
          name: 'page.syncStatus.startingAction',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
  });

  it('keeps a newer failed attempt actionable even when the last successful revision matches', () => {
    render(
      <WasteManagementMainserverSyncStatus
        {...baseProps}
        status={{
          sourceState: 'clean',
          expectedYearWindow: [2026, 2027],
          lastSuccessfulSync: {
            id: 'job-1',
            status: 'succeeded',
            sourceRevision: '7',
            yearWindow: [2026, 2027],
          },
          latestAttempt: { id: 'job-2', status: 'failed' },
        }}
      />
    );

    expect(screen.getByText('page.syncStatus.failedTitle')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'page.syncStatus.startAction' })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'page.syncStatus.openLatestAttempt' }).getAttribute('href')
    ).toBe('/monitoring/jobs/job-2?from=waste-sync');
    expect(
      screen.getByRole('link', { name: 'page.syncStatus.openLastSuccess' }).getAttribute('href')
    ).toBe('/monitoring/jobs/job-1?from=waste-sync');
  });

  it('keeps the highlighted action inside the pending status block', () => {
    render(
      <WasteManagementMainserverSyncStatus
        {...baseProps}
        status={{ sourceState: 'pending', expectedYearWindow: [2026, 2027] }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'page.syncStatus.startAction' }));
    expect(baseProps.onStartSync).toHaveBeenCalledOnce();
    expect(screen.getByText('page.syncStatus.finishChangesFirst')).toBeTruthy();
  });

  it('shows real create and delete counts for a running job', () => {
    render(
      <WasteManagementMainserverSyncStatus
        {...baseProps}
        status={{
          sourceState: 'pending',
          expectedYearWindow: [2026, 2027],
          activeJob: {
            id: 'job-1',
            status: 'running',
            progress: {
              completedSteps: 3,
              totalSteps: 6,
              currentStepKey: 'diff-sync-state',
              currentStepLabel: 'diff-sync-state',
              details: { plannedCreateCount: 42, plannedDeleteCount: 3 },
            },
          },
        }}
      />
    );

    expect(
      screen.getByText(
        'page.syncStatus.runningCreateCountOther:{"count":42} page.syncStatus.runningDeleteCountOther:{"count":3}'
      )
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'page.syncStatus.openJob' })).toBeTruthy();
  });

  it('explains pending work without exposing an action to read-only users', () => {
    render(
      <WasteManagementMainserverSyncStatus
        {...baseProps}
        canRunMainserverSync={false}
        status={{ sourceState: 'pending', expectedYearWindow: [2026, 2027] }}
      />
    );

    expect(screen.getByText('page.syncStatus.permissionRequired')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
