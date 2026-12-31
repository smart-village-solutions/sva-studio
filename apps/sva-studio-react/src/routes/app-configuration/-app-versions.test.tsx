import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModulesArea, useAppVersion, type AppVersionSelection } from './-app-versions';

const state = vi.hoisted(() => ({
  read: vi.fn(),
  pathname: '/app-configuration/modules/weather',
  organization: 'org',
}));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@tanstack/react-router', () => ({
  useRouterState: ({ select }: { select: (s: unknown) => string }) =>
    select({ location: { pathname: state.pathname } }),
}));
vi.mock('../../lib/app-configuration-sync-api', () => ({ readAppConfiguration: state.read }));
vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => ({ user: { id: 'user', instanceId: 'sandbox' } }),
}));
vi.mock('../../hooks/use-organization-context', () => ({
  useOrganizationContext: () => ({ context: { activeOrganizationId: state.organization } }),
}));

const record = (id: string, version: string | null, name = 'globalSettings') => ({
  id,
  name,
  version,
  updatedAt: '2026-12-01T00:00:00Z',
});
const records = [
  record('1', null),
  record('2', '2.1.0'),
  record('3', '3.0.0'),
  record('7', '1.0.0', 'voucherHome'),
  record('8', '2.0.0', 'voucherHome'),
];

let current: Record<string, AppVersionSelection> = {};
function Probe({ name }: { name: string }) {
  current[name] = useAppVersion(name);
  const selection = current[name];
  return (
    <p>{selection.status === 'ready' ? `${name}:${selection.selected?.id}` : selection.status}</p>
  );
}
const ready = (name: string) => {
  const selection = current[name];
  if (selection?.status !== 'ready') throw new Error(`${name} not ready`);
  return selection;
};
const area = (...names: string[]) => (
  <AppModulesArea>
    {names.map((name) => (
      <Probe key={name} name={name} />
    ))}
  </AppModulesArea>
);

beforeEach(() => {
  current = {};
  state.pathname = '/app-configuration/modules/weather';
  state.organization = 'org';
  state.read.mockResolvedValue({ ok: true, data: records });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('App version selection', () => {
  it('starts with the newest variant, which is editable, and older ones read-only', async () => {
    render(area('globalSettings'));
    await screen.findByText('globalSettings:3');
    expect(ready('globalSettings').editable).toBe(true);
    act(() => ready('globalSettings').select('2'));
    expect(ready('globalSettings')).toMatchObject({ selected: { id: '2' }, editable: false });
    act(() => ready('globalSettings').unlock());
    expect(ready('globalSettings').editable).toBe(true);
  });

  it('keeps the selection per file and never transfers an unlock', async () => {
    render(area('globalSettings', 'voucherHome'));
    await screen.findByText('voucherHome:8');
    act(() => ready('globalSettings').select('2'));
    act(() => ready('globalSettings').unlock());
    act(() => ready('voucherHome').select('7'));
    expect(ready('voucherHome').editable).toBe(false);
    expect(ready('globalSettings')).toMatchObject({ selected: { id: '2' }, editable: false });
    act(() => ready('globalSettings').selectNewest());
    expect(ready('globalSettings').selected?.id).toBe('3');
  });

  it('resets when leaving the area and when the organization changes', async () => {
    const view = render(area('globalSettings'));
    await screen.findByText('globalSettings:3');
    act(() => ready('globalSettings').select('2'));
    expect(ready('globalSettings').selected?.id).toBe('2');
    state.organization = 'other';
    view.rerender(area('globalSettings'));
    expect(await screen.findByText('globalSettings:3')).toBeTruthy();

    act(() => ready('globalSettings').select('2'));
    expect(ready('globalSettings').selected?.id).toBe('2');
    state.pathname = '/app-configuration';
    view.rerender(area());
    state.pathname = '/app-configuration/modules';
    view.rerender(area('globalSettings'));
    expect(await screen.findByText('globalSettings:3')).toBeTruthy();
  });

  it('keeps the selection between Allgemein and the module pages (#2181)', async () => {
    state.pathname = '/app-configuration/general';
    const view = render(area('globalSettings'));
    await screen.findByText('globalSettings:3');
    act(() => ready('globalSettings').select('2'));
    state.pathname = '/app-configuration/modules/weather';
    view.rerender(area('globalSettings'));
    expect(ready('globalSettings').selected?.id).toBe('2');
  });

  it('does not preselect tied newest variants and never unlocks duplicates', async () => {
    state.read.mockResolvedValue({ ok: true, data: [record('1', '2.1'), record('2', '2.1.0')] });
    render(area('globalSettings'));
    await screen.findByText('globalSettings:undefined');
    act(() => ready('globalSettings').select('1'));
    act(() => ready('globalSettings').unlock());
    expect(ready('globalSettings').editable).toBe(false);
  });

  it('reports unreadable versions, a missing file and load errors', async () => {
    state.read.mockResolvedValueOnce({ ok: true, data: [record('1', 'v3')] });
    const view = render(area('globalSettings', 'voucherHome'));
    await waitFor(() => expect(current.globalSettings?.status).toBe('invalid'));
    expect(current.voucherHome?.status).toBe('missing');
    state.read.mockResolvedValueOnce({ ok: false, error: 'failed' });
    state.organization = 'other';
    view.rerender(area('globalSettings'));
    await screen.findByText('error');
  });
});
