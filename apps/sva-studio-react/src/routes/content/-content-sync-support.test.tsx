import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ContentProjectionStatus,
  ContentSyncSupport,
  projectionFailureMessage,
} from './-content-sync-support';
import { IamHttpError } from '../../lib/iam-http-client';
import type { IamContentListMetadata } from '../../lib/iam-api-content-types';

const diagnostic = {
  instanceId: 'bb-prignitz',
  contentType: 'news.article',
  source: 'organization' as const,
  outcome: 'not_possible' as const,
  reasonCode: 'binding_not_verified',
  occurredAt: '2026-10-20T10:00:00Z',
  requestId: 'recovery-request',
  originalRequestId: 'original-request',
};
const error = new IamHttpError({
  status: 503,
  code: 'mainserver_credentials_missing',
  message: 'raw provider detail must not be shown',
  requestId: 'list-request',
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('content sync support', () => {
  it.each([
    ['mainserver_credentials_missing', 'Für den Abgleich fehlt ein gültiger Mainserver-Zugang.'],
    ['integration_disabled', 'Wende dich an die Administration.'],
  ])('does not suggest refreshing for %s', (code, expected) => {
    const message = projectionFailureMessage(code);
    expect(message).toContain(expected);
    expect(message).not.toContain('Aktualisieren');
  });

  it.each([
    ['projection_limit_reached', 'Liste unvollständig · Abgleichgrenze erreicht'],
    ['projection_invalid_rows', 'Übersprungene ungültige Datensätze: 2.'],
  ])('shows the projection status without credential support for %s', (lastErrorCode, message) => {
    const metadata: IamContentListMetadata = {
      mainserverSyncStates: [
        {
          contentType: 'news.article',
          lastErrorCode,
          isStale: true,
          isSyncRunning: false,
          hasSnapshot: true,
          skippedInvalidCount: 2,
        },
      ],
      hasStaleMainserverContent: true,
      hasBlockingSyncGap: false,
      hasRunningMainserverSync: false,
      isTotalFinal: false,
    };
    render(
      <>
        <ContentProjectionStatus metadata={metadata} />
        <ContentSyncSupport metadata={metadata} error={null} />
      </>
    );
    expect(screen.getByText((text) => text.includes(message))).toBeTruthy();
    expect(screen.queryByText(/automatische Zugangsprüfung/)).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('does not present a regular refresh as a credential check', () => {
    render(<ContentSyncSupport metadata={null} error={null} pending />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('explains a source failure next to the retained snapshot and its support reference', () => {
    render(
      <ContentProjectionStatus
        metadata={{
          mainserverSyncStates: [
            {
              contentType: 'poi.point-of-interest',
              lastErrorCode: 'network_error',
              refreshRunId: '4a77a014-49cc-4192-a430-ef07b700d593',
              lastSucceededAt: '2026-12-10T09:00:00Z',
              isStale: true,
              isSyncRunning: false,
              hasSnapshot: true,
            },
          ],
          hasStaleMainserverContent: true,
          hasBlockingSyncGap: false,
          hasRunningMainserverSync: false,
        }}
      />
    );
    const message = screen.getByText(/Der Mainserver war beim Abgleich nicht erreichbar/);
    expect(message.textContent).toContain('letzten erfolgreichen Abgleich');
    expect(message.textContent).toContain('4a77a014-49cc-4192-a430-ef07b700d593');
    expect(message.textContent).not.toContain('network_error');
  });

  it('explains the exact safe cause and offers a selectable diagnostic block without raw details', () => {
    render(<ContentSyncSupport diagnostics={[diagnostic]} metadata={null} error={error} />);
    expect(screen.getByText(/support@smart-village.solutions/)).toBeTruthy();
    const text = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(text.readOnly).toBe(true);
    expect(text.value).toContain('bb-prignitz');
    expect(text.value).toContain('binding_not_verified');
    expect(text.value).toContain('original-request');
    expect(text.value).toContain('recovery-request');
    expect(text.value).toContain('2026-10-20T10:00:00Z');
    expect(text.value).not.toContain(error.message);
    expect(
      screen.getByText(/keine eindeutige aktuelle verifizierte Organisationsbindung/)
    ).toBeTruthy();
  });

  it('copies only the projected support text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<ContentSyncSupport diagnostics={[diagnostic]} metadata={null} error={error} />);
    fireEvent.click(screen.getByRole('button', { name: /Diagnoseangaben kopieren/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0]?.[0]).toBe(
      (screen.getByRole('textbox') as HTMLTextAreaElement).value
    );
    expect(screen.getByRole('status').textContent).toMatch(/kopiert/);
  });

  it('retains selectable text when clipboard fails', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('unavailable')) },
    });
    render(<ContentSyncSupport diagnostics={[diagnostic]} metadata={null} error={error} />);
    fireEvent.click(screen.getByRole('button', { name: /Diagnoseangaben kopieren/ }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/manuell kopieren/));
    expect(screen.getByRole('textbox')).toBeTruthy();
  });

  it('shows only a neutral accessible status while checking', () => {
    render(<ContentSyncSupport diagnostics={[diagnostic]} metadata={null} error={error} pending />);
    expect(screen.getByRole('status').textContent).toMatch(/automatisch/);
    expect(screen.queryByRole('textbox')).not.toBeTruthy();
  });

  it('does not display a support error after successful recovery and content refresh', () => {
    render(
      <ContentSyncSupport
        diagnostics={[{ ...diagnostic, outcome: 'restored', reasonCode: 'restored' }]}
        metadata={null}
        error={null}
      />
    );
    expect(screen.queryByRole('alert')).not.toBeTruthy();
  });
});
