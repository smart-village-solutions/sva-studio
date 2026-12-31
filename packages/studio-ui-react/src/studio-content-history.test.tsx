import { cleanup, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StudioContentHistory, type StudioContentHistoryLabels } from './studio-content-history.js';

const labels: StudioContentHistoryLabels = {
  loading: 'Loading history',
  error: 'History failed',
  empty: 'No history',
  createHint: 'Save first',
  tableLabel: 'Content history',
  time: 'Time',
  action: 'Action',
  actor: 'Actor',
  summary: 'Summary',
  sourceNotice: 'Only changes made in Studio are shown.',
  emptySummary: 'No details',
};

afterEach(cleanup);

describe('StudioContentHistory', () => {
  it('handles horizontal arrow keys only while the history region can scroll', async () => {
    render(
      <StudioContentHistory
        contentId="content-1"
        contentType="generic"
        labels={labels}
        formatAction={(action) => action}
        loadHistory={async () => [
          {
            id: '1',
            action: 'updated',
            actor: 'Ada',
            changedFields: ['title'],
            createdAt: '2026-01-01T10:00:00Z',
          },
        ]}
      />
    );
    const region = await screen.findByRole('region', { name: labels.tableLabel });
    const cell = screen.getByRole('cell', { name: 'Ada' });
    let scrollPosition = 0;
    // Happy DOM does not clamp scroll positions to the size of the content.
    Object.defineProperty(region, 'scrollLeft', {
      get: () => scrollPosition,
      set: (position: number) => {
        scrollPosition = Math.max(0, Math.min(60, position));
      },
    });

    region.focus();
    expect(document.activeElement).toBe(region);
    expect(fireEvent.keyDown(region, { key: 'ArrowLeft' })).toBe(true);
    expect(region.scrollLeft).toBe(0);
    expect(fireEvent.keyDown(region, { key: 'ArrowRight' })).toBe(false);
    expect(region.scrollLeft).toBeGreaterThan(0);
    const position = region.scrollLeft;

    for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
      expect(fireEvent.keyDown(region, { key: 'ArrowRight', [modifier]: true })).toBe(true);
    }
    expect(fireEvent.keyDown(region, { key: 'ArrowDown' })).toBe(true);
    expect(fireEvent.keyDown(cell, { key: 'ArrowRight' })).toBe(true);
    const prevented = createEvent.keyDown(region, { key: 'ArrowRight' });
    prevented.preventDefault();
    fireEvent(region, prevented);
    expect(region.scrollLeft).toBe(position);

    expect(fireEvent.keyDown(region, { key: 'ArrowLeft' })).toBe(false);
    expect(region.scrollLeft).toBe(0);
  });

  it('loads, sorts, and renders host-owned history with its coverage notice', async () => {
    const loadHistory = vi.fn().mockResolvedValue([
      {
        id: '1',
        action: 'created',
        actor: 'Ada',
        changedFields: [],
        createdAt: '2026-01-01T10:00:00Z',
      },
      {
        id: '2',
        action: 'updated',
        actor: 'Lin',
        changedFields: ['title'],
        createdAt: '2026-01-02T10:00:00Z',
      },
    ]);

    render(
      <StudioContentHistory
        contentType="generic"
        contentId="content-1"
        loadHistory={loadHistory}
        labels={labels}
        formatAction={(action) => action.toUpperCase()}
        formatDate={(value) => value.slice(0, 10)}
      />
    );

    expect(screen.getByRole('note').textContent).toContain('Only changes made in Studio');
    await waitFor(() =>
      expect(screen.queryByRole('table', { name: 'Content history' })).not.toBeNull()
    );
    for (const header of screen.getAllByRole('columnheader')) {
      expect(header.getAttribute('scope')).toBe('col');
    }
    expect(screen.getAllByRole('row')[1]?.textContent).toContain('UPDATED');
    expect(loadHistory).toHaveBeenCalledWith('content-1', expect.any(AbortSignal));
  });

  it.each([
    {
      locale: 'de',
      tableLabel: 'Historie',
      headers: ['Zeitpunkt', 'Aktion', 'Bearbeitet von', 'Zusammenfassung'],
      actions: ['Erstellt', 'Status geändert', 'Aktualisiert'],
      formattedDate: '01.07.2026, 00:15',
    },
    {
      locale: 'en',
      tableLabel: 'History',
      headers: ['Time', 'Action', 'Changed by', 'Summary'],
      actions: ['Created', 'Status changed', 'Updated'],
      formattedDate: '01/07/2026, 00:15',
    },
  ] as const)(
    'uses translated defaults and editor time for $locale',
    async ({ locale, tableLabel, headers, actions, formattedDate }) => {
      const previousLanguage = document.documentElement.lang;
      document.documentElement.lang = locale;
      try {
        const translations = new Map([
          ['history.tableLabel', tableLabel],
          ['history.columns.time', headers[0]],
          ['history.columns.action', headers[1]],
          ['history.columns.actor', headers[2]],
          ['history.columns.summary', headers[3]],
          ['history.actions.created', actions[0]],
          ['history.actions.statusChanged', actions[1]],
          ['history.actions.updated', actions[2]],
        ]);
        const loadHistory = vi.fn().mockResolvedValue(
          ['created', 'status_changed', 'other'].map((action, index) => ({
            id: String(index),
            action,
            actor: 'Editor',
            changedFields: [],
            createdAt: index === 0 ? '2026-06-30T22:15:00Z' : 'invalid',
          }))
        );

        render(
          <StudioContentHistory
            contentId="content-1"
            contentType="generic"
            loadHistory={loadHistory}
            translate={(key) => translations.get(key) ?? key}
          />
        );

        expect(await screen.findByRole('table', { name: tableLabel })).toBeTruthy();
        expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(
          headers
        );
        for (const action of actions)
          expect(screen.getByRole('cell', { name: action })).toBeTruthy();
        expect(screen.getByRole('cell', { name: formattedDate })).toBeTruthy();
        expect(screen.getAllByRole('cell', { name: 'invalid' })).toHaveLength(2);
      } finally {
        document.documentElement.lang = previousLanguage;
      }
    }
  );

  it('combines translated defaults with an explicit action formatter and hidden source notice', async () => {
    const loadHistory = vi
      .fn()
      .mockResolvedValue([
        {
          id: '1',
          action: 'status_changed',
          actor: 'Ada',
          changedFields: [],
          createdAt: '2026-01-01T10:00:00Z',
        },
      ]);

    render(
      <StudioContentHistory
        contentId="content-1"
        contentType="generic"
        loadHistory={loadHistory}
        translate={(key) => key}
        labels={{ sourceNotice: '' }}
        formatAction={() => 'Geändert'}
      />
    );

    const table = await screen.findByRole('table', { name: 'history.tableLabel' });
    expect(table.textContent).toContain('Geändert');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('shows create, empty, and error states without exposing stale entries', async () => {
    const { rerender } = render(
      <StudioContentHistory
        contentType="generic"
        loadHistory={vi.fn()}
        labels={labels}
        formatAction={(action) => action}
        formatDate={(value) => value}
      />
    );
    expect(screen.queryByText('Save first')).not.toBeNull();

    const loadHistory = vi
      .fn()
      .mockRejectedValueOnce(new Error('forbidden'))
      .mockResolvedValueOnce([]);
    rerender(
      <StudioContentHistory
        contentType="generic"
        contentId="content-1"
        loadHistory={loadHistory}
        labels={labels}
        formatAction={(action) => action}
        formatDate={(value) => value}
      />
    );
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('History failed'));
    expect(screen.queryByRole('table')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'shared.errorFallback.retry' }));
    expect(await screen.findByText('No history')).toBeTruthy();
    expect(loadHistory).toHaveBeenCalledTimes(2);
  });
});
