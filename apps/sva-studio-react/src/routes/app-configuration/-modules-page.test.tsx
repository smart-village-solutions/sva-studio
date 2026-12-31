import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModulesArea } from './-app-versions';
import { AppModulesPage } from './-modules-page';

const state = vi.hoisted(() => ({ read: vi.fn(), allowed: new Set<string>(), snapshot: 'ready' }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@tanstack/react-router', () => ({
  useRouterState: ({ select }: { select: (s: unknown) => string }) =>
    select({ location: { pathname: '/app-configuration/modules' } }),
  Link: ({ children, to, className }: { children: React.ReactNode; to: string; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));
vi.mock('../../lib/app-configuration-sync-api', () => ({ readAppConfiguration: state.read }));
vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => ({ user: { id: 'user', instanceId: 'sandbox' } }),
}));
vi.mock('../../hooks/use-organization-context', () => ({
  useOrganizationContext: () => ({ context: { activeOrganizationId: 'org' } }),
}));
vi.mock('../../providers/effective-access-provider', () => ({
  useEffectiveAccess: () => ({
    snapshot: { status: state.snapshot },
    decide: (requirement: { actions: { values: string[] } }) => ({
      status: requirement.actions.values.every((action) => state.allowed.has(action))
        ? 'allowed'
        : 'denied',
    }),
  }),
}));

const renderPage = () =>
  render(
    <AppModulesArea>
      <AppModulesPage />
    </AppModulesArea>
  );

beforeEach(() => {
  state.snapshot = 'ready';
  state.read.mockResolvedValue({
    ok: true,
    data: [{ id: '4', name: 'globalSettings', version: '4.1.0', updatedAt: '2026-12-01T00:00:00Z' }],
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  state.allowed.clear();
});

describe('App modules overview', () => {
  it('shows the weather tile in its group with the version selector for weather readers', async () => {
    state.allowed.add('weather.appConfiguration.read');
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Module' })).toBeTruthy();
    const group = screen.getByRole('heading', { level: 2, name: 'Alltag und Service (1)' });
    expect(group).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /^Inhalte/ })).toBeNull();
    const tile = screen.getByRole('link', { name: /Wetter/ });
    expect(tile.getAttribute('href')).toBe('/app-configuration/modules/weather');
    expect(tile.textContent).toContain('Unwetterwarnungen und Wassertemperatur');
    expect(await screen.findByRole('combobox', { name: 'App-Version' })).toBeTruthy();
    expect(screen.getByText('Aktuelle Version')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Diese Version bearbeiten' })).toBeNull();
  });

  it('shows the places tile in the content group for places readers only (#2190)', () => {
    state.allowed.add('poi.appConfiguration.read');
    renderPage();
    expect(screen.getByRole('heading', { level: 2, name: 'Inhalte (1)' })).toBeTruthy();
    const tile = screen.getByRole('link', { name: /Orte/ });
    expect(tile.getAttribute('href')).toBe('/app-configuration/modules/places');
    expect(tile.textContent).toContain('Einstellungen für Orte und Karte');
    expect(screen.queryByRole('link', { name: /Wetter/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: /^Alltag und Service/ })).toBeNull();
  });

  it('shows the events tile in the content group for events readers only (#2189)', () => {
    state.allowed.add('events.appConfiguration.read');
    renderPage();
    expect(screen.getByRole('heading', { level: 2, name: 'Inhalte (1)' })).toBeTruthy();
    const tile = screen.getByRole('link', { name: /Events/ });
    expect(tile.getAttribute('href')).toBe('/app-configuration/modules/events');
    expect(tile.textContent).toContain('Kalender- und Detailoptionen für Veranstaltungen');
    expect(screen.queryByRole('link', { name: /Wetter/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: /^Alltag und Service/ })).toBeNull();
  });

  it('shows the vouchers tile in „Alltag und Service“ before Wetter for voucher readers (#2191)', () => {
    state.allowed.add('vouchers.appConfiguration.read');
    state.allowed.add('weather.appConfiguration.read');
    renderPage();
    const group = screen.getByRole('heading', { level: 2, name: 'Alltag und Service (2)' }).closest('section')!;
    const links = within(group).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/app-configuration/modules/vouchers',
      '/app-configuration/modules/weather',
    ]);
    expect(links[0]!.textContent).toContain('Kacheln der Gutschein-Startseite');
    expect(screen.queryByRole('heading', { name: /^Inhalte/ })).toBeNull();
  });

  it('shows the news tile first in „Inhalte“ for news readers (#2188)', () => {
    state.allowed.add('news.appConfiguration.read');
    state.allowed.add('events.appConfiguration.read');
    renderPage();
    const tiles = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(tiles).toEqual(['/app-configuration/modules/news', '/app-configuration/modules/events']);
    expect(screen.getByRole('link', { name: /Nachrichten/ })).toBeTruthy();
  });

  it('does not show the news tile for content rights alone', () => {
    state.allowed.add('news.read');
    state.allowed.add('news.update');
    renderPage();
    expect(screen.queryByRole('link', { name: /Nachrichten/ })).toBeNull();
  });

  it('does not show the vouchers tile for content rights alone', () => {
    state.allowed.add('vouchers.read');
    state.allowed.add('vouchers.update');
    renderPage();
    expect(screen.queryByRole('link', { name: /Gutscheine/ })).toBeNull();
  });

  it('does not show the places tile for content or App-Konfiguration rights alone', () => {
    for (const action of ['poi.read', 'poi.update', 'application-workspace.settings.read'])
      state.allowed.add(action);
    renderPage();
    expect(screen.queryByRole('link', { name: /Orte/ })).toBeNull();
    expect(screen.getByText('Kein App-Modul verfügbar')).toBeTruthy();
  });

  it('does not show the events tile for content rights alone', () => {
    state.allowed.add('events.read');
    state.allowed.add('events.update');
    renderPage();
    expect(screen.queryByRole('link', { name: /Events/ })).toBeNull();
  });

  it('shows only the loading state until the rights are known', () => {
    state.snapshot = 'loading';
    state.allowed.add('weather.appConfiguration.read');
    renderPage();
    expect(screen.getByRole('status').textContent).toBe('Einstellungen werden geladen …');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByRole('link', { name: /Wetter/ })).toBeNull();
  });

  it('hides tiles and the selector without a module or globalSettings read right', () => {
    // A module without a page yet.
    state.allowed.add('waste-management.appConfiguration.read');
    renderPage();
    expect(screen.queryByRole('link', { name: /Wetter/ })).toBeNull();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'App-Version' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Kein App-Modul verfügbar');
  });
});
