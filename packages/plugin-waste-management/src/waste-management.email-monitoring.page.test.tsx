import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  publishSessionAccessSnapshot,
  resetSessionAccessSnapshot,
  registerPluginTranslationResolver,
  registerPluginLocaleResolver,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import { wasteManagementPluginTranslations } from './plugin.translations.js';
import {
  wasteEmailMonitoringPermission,
  type WasteEmailMonitoringOverview,
} from '@sva/waste-management-contracts';
import { WasteEmailMonitoringPage } from './waste-management.email-monitoring.page.js';
import {
  getWasteEmailMonitoring,
  searchWasteEmailMonitoring,
} from './waste-management.api.read.js';
import { WasteManagementApiError } from './waste-management.api.shared.js';
vi.mock('./waste-management.api.read.js', () => ({
  getWasteEmailMonitoring: vi.fn(),
  searchWasteEmailMonitoring: vi.fn(),
}));
vi.mock('@sva/plugin-sdk', async (original) => ({
  ...(await original<typeof import('@sva/plugin-sdk')>()),
  usePluginTranslation: vi.fn(() => (key: string) => key),
}));
const testRoute = vi.hoisted(() => ({
  search: {} as Record<string, unknown>,
  listeners: new Set<() => void>(),
}));
const setTestRoute = (search: Record<string, unknown>) => {
  testRoute.search = search;
  for (const listener of testRoute.listeners) listener();
};
vi.mock('@tanstack/react-router', () => ({
  useSearch: () =>
    React.useSyncExternalStore(
      (listener) => {
        testRoute.listeners.add(listener);
        return () => testRoute.listeners.delete(listener);
      },
      () => testRoute.search
    ),
  useNavigate:
    () =>
    ({ search }: { search: Record<string, unknown> }) =>
      setTestRoute(search),
  Link: ({
    to,
    search,
    children,
    ...props
  }: {
    to: string;
    search: Record<string, unknown>;
    children: React.ReactNode;
    'data-subscription-id'?: string;
  }) => (
    <a
      {...props}
      href={`${to}?${new URLSearchParams(
        Object.entries(search)
          .filter(([, value]) => value !== undefined)
          .map(([key, value]) => [key, String(value)])
      )}`}
      onClick={(event) => {
        event.preventDefault();
        setTestRoute(search);
      }}
    >
      {children}
    </a>
  ),
}));
const subscription = {
  id: '11111111-1111-4111-8111-111111111111',
  maskedEmail: 'p*****p@e********e',
  status: 'active' as const,
  city: 'Testort',
  createdAt: '2026-11-10T10:00:00Z',
  activatedAt: null,
  unsubscribedAt: null,
  items: [
    { fraction: 'Bio A', slotId: 'bio:email:first' },
    { fraction: 'Altpapier', slotId: 'legacy-slot' },
  ],
  lastSentEmail: { kind: 'doi' as const, sentAt: '2026-11-10T10:00:00Z' },
  doiEmail: { status: 'sent' as const, sentAt: '2026-11-10T10:00:00Z' },
  nextEmail: {
    kind: 'reminder' as const,
    status: 'pending' as const,
    scheduledAt: '2026-11-12T06:00:00Z',
  },
};
const data = {
  subscriptions: [subscription],
  total: 1,
  activeTotal: 2,
  deliveries: [],
  deliveryTotal: 0,
};
const allow = (permissions: string[], instanceId = 'tenant-a') =>
  publishSessionAccessSnapshot({
    isResolved: true,
    permissionActions: permissions,
    assignedModules: ['waste-management'],
    roles: [],
    instanceId,
    subjectId: 'reader',
  });
beforeEach(() => {
  testRoute.search = {};
  registerPluginLocaleResolver(() => ({ locale: 'de', supportedLocales: ['de', 'en'] }));
  vi.mocked(usePluginTranslation).mockImplementation(() => (key: string) => key);
  resetSessionAccessSnapshot();
  vi.mocked(getWasteEmailMonitoring).mockReset().mockResolvedValue(data);
  vi.mocked(searchWasteEmailMonitoring).mockReset().mockResolvedValue(data);
});
afterEach(cleanup);
describe('email monitoring page', () => {
  it.each([
    ['de', '12.11.2026'],
    ['en', '11/12/2026'],
  ] as const)(
    'resolves monitoring copy through the real %s plugin namespace',
    async (locale, pickupLabel) => {
      const actual = await vi.importActual<typeof import('@sva/plugin-sdk')>('@sva/plugin-sdk');
      vi.mocked(usePluginTranslation).mockImplementation(actual.usePluginTranslation);
      registerPluginLocaleResolver(() => ({ locale, supportedLocales: ['de', 'en'] }));
      registerPluginTranslationResolver((key, variables) => {
        const value = key
          .split('.')
          .reduce<unknown>(
            (node, part) =>
              node && typeof node === 'object'
                ? (node as Record<string, unknown>)[part]
                : undefined,
            wasteManagementPluginTranslations[locale]
          );
        return typeof value === 'string'
          ? Object.entries(variables ?? {}).reduce(
              (text, [name, replacement]) => text.split(`{{${name}}}`).join(String(replacement)),
              value
            )
          : key;
      });
      vi.mocked(getWasteEmailMonitoring).mockResolvedValue({
        ...data,
        deliveryTotal: 1,
        deliveries: [
          {
            id: 'localized-delivery',
            kind: 'reminder',
            status: 'sent',
            createdAt: subscription.createdAt,
            scheduledAt: subscription.createdAt,
            sentAt: subscription.createdAt,
            attempts: 1,
            fraction: 'Bio',
            pickupDate: '2026-11-12',
            error: null,
          },
        ],
      });
      allow([wasteEmailMonitoringPermission]);
      render(<WasteEmailMonitoringPage />);
      await screen.findByRole('heading', {
        name: wasteManagementPluginTranslations[locale].wasteManagement.emailMonitoring.title,
      });
      await screen.findAllByText(subscription.maskedEmail);
      const copy = wasteManagementPluginTranslations[locale].wasteManagement.emailMonitoring;
      const table = within(screen.getByRole('table', { name: copy.subscriptions }));
      expect(screen.getByText(copy.activeSubscriptions.replace('{{count}}', '2'))).toBeTruthy();
      expect(table.getByText(copy.doiStatus)).toBeTruthy();
      expect(table.getByText(copy.deliveryStates.sent, { exact: false })).toBeTruthy();
      const [select] = screen.getAllByRole('link', { name: copy.select });
      if (!select) throw new Error('missing subscription action');
      fireEvent.click(select);
      await screen.findAllByText(copy.pickup.replace('{{date}}', pickupLabel));
      expect(document.body.textContent).not.toMatch(
        /waste-management\.emailMonitoring|wasteManagement\.emailMonitoring/
      );
    }
  );
  it('does not fetch with general monitoring or calendar rights', async () => {
    allow(['iam.monitoring.read', 'waste-management.read']);
    render(<WasteEmailMonitoringPage />);
    expect(screen.getByText('emailMonitoring.forbidden')).toBeTruthy();
    expect(getWasteEmailMonitoring).not.toHaveBeenCalled();
    expect(searchWasteEmailMonitoring).not.toHaveBeenCalled();
  });

  it('keeps monitoring controls mounted while the first subscription request loads', async () => {
    let resolveSubscriptions: (value: WasteEmailMonitoringOverview) => void = () => undefined;
    const subscriptions = new Promise<WasteEmailMonitoringOverview>((resolve) => {
      resolveSubscriptions = resolve;
    });
    vi.mocked(getWasteEmailMonitoring).mockReturnValue(subscriptions);
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);

    const filter = screen.getByRole('combobox', { name: 'emailMonitoring.statusFilter' });
    const heading = screen.getByRole('heading', { name: 'emailMonitoring.subscriptions' });
    expect(screen.getByText('emailMonitoring.loading')).toBeTruthy();
    expect(screen.queryByText('emailMonitoring.empty')).toBeNull();

    resolveSubscriptions(data);
    await screen.findAllByText(subscription.maskedEmail);

    expect(screen.getByRole('combobox', { name: 'emailMonitoring.statusFilter' })).toBe(filter);
    expect(screen.getByRole('heading', { name: 'emailMonitoring.subscriptions' })).toBe(heading);
    expect(screen.queryByText('emailMonitoring.loading')).toBeNull();
  });
  it('refetches subscriptions with the selected page size from the first page', async () => {
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await screen.findAllByText(subscription.maskedEmail);
    fireEvent.change(screen.getByRole('combobox', { name: 'emailMonitoring.pageSizeLabel' }), {
      target: { value: '25' },
    });
    await waitFor(() =>
      expect(getWasteEmailMonitoring).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 25,
        deliveryPage: 1,
      })
    );
  });

  it('submits the full address in search mode and restores the regular list when cleared', async () => {
    const address = 'Rédaktion@example.invalid';
    const matched = { ...subscription, maskedEmail: 'r******n@e********d' };
    vi.mocked(searchWasteEmailMonitoring).mockResolvedValue({ ...data, subscriptions: [matched] });
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await screen.findAllByText(subscription.maskedEmail);
    const field = screen.getByRole('textbox', { name: 'emailMonitoring.emailSearch.label' });
    const submit = screen.getByRole('button', { name: 'emailMonitoring.emailSearch.submit' });
    fireEvent.change(field, { target: { value: 'example.invalid' } });
    fireEvent.click(submit);
    expect(searchWasteEmailMonitoring).not.toHaveBeenCalled();
    expect(screen.getByText('emailMonitoring.emailSearch.invalid')).toBeTruthy();

    fireEvent.change(field, { target: { value: address } });
    fireEvent.click(submit);
    await screen.findAllByText(matched.maskedEmail);
    expect(searchWasteEmailMonitoring).toHaveBeenCalledExactlyOnceWith(
      { email: address, page: 1, pageSize: 100, deliveryPage: 1 },
      { signal: expect.any(AbortSignal) }
    );
    const status = screen.getByRole('combobox', { name: 'emailMonitoring.statusFilter' });
    expect(status).toHaveProperty('value', 'active');
    expect(status).toHaveProperty('disabled', true);
    expect(window.location.href).not.toContain(encodeURIComponent(address));
    expect(document.body.textContent).not.toContain(address);

    fireEvent.change(field, { target: { value: '' } });
    await screen.findAllByText(subscription.maskedEmail);
    expect(getWasteEmailMonitoring).toHaveBeenLastCalledWith({
      page: 1,
      pageSize: 100,
      deliveryPage: 1,
    });
    expect(status).toHaveProperty('disabled', false);
    expect(status).toHaveProperty('value', '');
  });

  it.each(['edit', 'reset', 'tenant', 'permission'] as const)(
    'aborts an address search on %s and ignores its late response',
    async (change) => {
      let signal: AbortSignal | undefined;
      let finish!: (value: WasteEmailMonitoringOverview) => void;
      vi.mocked(searchWasteEmailMonitoring).mockImplementationOnce((_query, options) => {
        signal = options?.signal;
        return new Promise((resolve) => {
          finish = resolve;
        });
      });
      allow([wasteEmailMonitoringPermission]);
      render(<WasteEmailMonitoringPage />);
      await screen.findAllByText(subscription.maskedEmail);
      const field = screen.getByRole('textbox', { name: 'emailMonitoring.emailSearch.label' });
      fireEvent.change(field, {
        target: { value: 'contact@example.invalid' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'emailMonitoring.emailSearch.submit' }));
      await waitFor(() => expect(searchWasteEmailMonitoring).toHaveBeenCalledOnce());
      switch (change) {
        case 'edit':
          fireEvent.change(field, { target: { value: 'other@example.invalid' } });
          break;
        case 'reset':
          fireEvent.click(screen.getByRole('button', { name: 'filters.reset' }));
          break;
        case 'tenant':
          act(() => allow([wasteEmailMonitoringPermission], 'tenant-b'));
          expect(
            screen.getByRole('textbox', { name: 'emailMonitoring.emailSearch.label' })
          ).toHaveProperty('value', '');
          break;
        case 'permission':
          act(() => allow(['waste-management.read']));
          break;
      }
      expect(signal?.aborted).toBe(true);
      if (change === 'permission')
        expect(screen.getByText('emailMonitoring.forbidden')).toBeTruthy();
      else await screen.findAllByText(subscription.maskedEmail);
      await act(async () =>
        finish({ ...data, subscriptions: [{ ...subscription, maskedEmail: 'l***e@e*****e' }] })
      );
      expect(screen.queryAllByText('l***e@e*****e')).toHaveLength(0);
    }
  );

  it('opens the subscription by ID after a different address search', async () => {
    allow([wasteEmailMonitoringPermission]);
    vi.mocked(searchWasteEmailMonitoring).mockResolvedValue({ ...data, subscriptions: [] });
    render(<WasteEmailMonitoringPage />);
    await screen.findAllByText(subscription.maskedEmail);
    fireEvent.change(screen.getByRole('textbox', { name: 'emailMonitoring.emailSearch.label' }), {
      target: { value: 'other@example.invalid' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'emailMonitoring.emailSearch.submit' }));
    await waitFor(() => expect(searchWasteEmailMonitoring).toHaveBeenCalledOnce());

    act(() => setTestRoute({ subscriptionId: subscription.id, deliveryPage: 2 }));

    await waitFor(() =>
      expect(getWasteEmailMonitoring).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 100,
        deliveryPage: 2,
        subscriptionId: subscription.id,
        view: 'detail',
      })
    );
    expect(searchWasteEmailMonitoring).toHaveBeenCalledOnce();
  });

  it('reports server-side address validation without exposing the submitted address in the message', async () => {
    vi.mocked(searchWasteEmailMonitoring).mockRejectedValue(
      new WasteManagementApiError('invalid_request')
    );
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await screen.findAllByText(subscription.maskedEmail);
    fireEvent.change(screen.getByRole('textbox', { name: 'emailMonitoring.emailSearch.label' }), {
      target: { value: 'contact@example.invalid' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'emailMonitoring.emailSearch.submit' }));
    expect(await screen.findByText('emailMonitoring.emailSearch.invalid')).toBeTruthy();
  });
  it('shows stored sent and scheduled emails directly in the subscription overview', async () => {
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await screen.findAllByText(subscription.maskedEmail);
    const overview = within(screen.getByRole('table', { name: 'emailMonitoring.subscriptions' }));
    expect(overview.getByText('emailMonitoring.lastSentEmail')).toBeTruthy();
    expect(overview.getByText('emailMonitoring.kinds.doi', { exact: false })).toBeTruthy();
    expect(overview.getByText('emailMonitoring.nextEmail')).toBeTruthy();
    expect(overview.getByText('emailMonitoring.kinds.reminder', { exact: false })).toBeTruthy();
    expect(overview.getByText('emailMonitoring.kinds.doi · 10.11.2026, 11:00')).toBeTruthy();
    expect(overview.getByText('12.11.2026, 07:00', { exact: false })).toBeTruthy();
  });
  it.each(['pending', 'failed', 'sent'] as const)(
    'shows the %s DOI independently of a later reminder',
    async (status) => {
      vi.mocked(getWasteEmailMonitoring).mockResolvedValue({
        ...data,
        subscriptions: [
          {
            ...subscription,
            doiEmail: {
              status,
              sentAt: status === 'sent' ? '2026-11-10T10:00:00Z' : null,
            },
            lastSentEmail: { kind: 'reminder', sentAt: '2026-11-11T10:00:00Z' },
          },
        ],
      });
      allow([wasteEmailMonitoringPermission]);
      render(<WasteEmailMonitoringPage />);
      const table = within(
        await screen.findByRole('table', { name: 'emailMonitoring.subscriptions' })
      );
      await table.findByText('emailMonitoring.doiStatus');
      expect(
        table.getByText(`emailMonitoring.deliveryStates.${status}`, { exact: false })
      ).toBeTruthy();
      expect(table.getByText('11.11.2026, 11:00', { exact: false })).toBeTruthy();
    }
  );
  it('keeps the active count separate from filtered results and shows zero after refresh', async () => {
    vi.mocked(usePluginTranslation).mockImplementation(
      () => (key, variables) =>
        key === 'emailMonitoring.activeSubscriptions'
          ? `Aktive E-Mail-Abos ${variables?.count}`
          : key
    );
    vi.mocked(getWasteEmailMonitoring)
      .mockResolvedValueOnce(data)
      .mockResolvedValueOnce({ ...data, subscriptions: [], total: 0 })
      .mockResolvedValueOnce({ ...data, subscriptions: [], total: 0, activeTotal: 0 });
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await screen.findByText('Aktive E-Mail-Abos 2');
    fireEvent.change(screen.getByRole('combobox', { name: 'emailMonitoring.statusFilter' }), {
      target: { value: 'pending' },
    });
    await screen.findByText('emailMonitoring.empty');
    expect(await screen.findByText('Aktive E-Mail-Abos 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'emailMonitoring.refresh' }));
    await screen.findByText('Aktive E-Mail-Abos 0');
  });
  it.each(['missing', 'empty', 'processing'] as const)(
    'explains %s sending records without claiming a future delivery',
    async (state) => {
      const legacySubscription = { ...subscription };
      Reflect.deleteProperty(legacySubscription, 'lastSentEmail');
      Reflect.deleteProperty(legacySubscription, 'nextEmail');
      const row =
        state === 'missing'
          ? legacySubscription
          : state === 'empty'
            ? { ...legacySubscription, lastSentEmail: null, nextEmail: null }
            : {
                ...subscription,
                nextEmail: { ...subscription.nextEmail, status: 'processing' as const },
              };
      vi.mocked(getWasteEmailMonitoring).mockResolvedValue({ ...data, subscriptions: [row] });
      allow([wasteEmailMonitoringPermission]);
      render(<WasteEmailMonitoringPage />);
      await screen.findAllByText(subscription.maskedEmail);
      const overview = within(screen.getByRole('table', { name: 'emailMonitoring.subscriptions' }));
      if (state === 'empty') {
        expect(overview.getByText('emailMonitoring.noSentEmail')).toBeTruthy();
        expect(overview.getByText('emailMonitoring.noNextEmail')).toBeTruthy();
      } else if (state === 'missing') {
        expect(overview.getAllByText('emailMonitoring.unavailable')).toHaveLength(2);
        expect(overview.queryByText('emailMonitoring.noSentEmail')).toBeNull();
      } else {
        expect(overview.getByText('emailMonitoring.deliveryStates.processing')).toBeTruthy();
        expect(overview.queryByText('emailMonitoring.nextEmail')).toBeNull();
      }
    }
  );
  it('opens an addressable detail screen and restores the list on return', async () => {
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await screen.findAllByText(subscription.maskedEmail);
    expect(screen.queryByText(/legacy-slot/)).toBeNull();
    expect(screen.queryByText(subscription.id)).toBeNull();
    expect(screen.getAllByText('emailMonitoring.reminder').length).toBeGreaterThan(0);
    const [button] = screen.getAllByRole('link', { name: 'emailMonitoring.select' });
    if (!button) throw new Error('missing subscription action');
    fireEvent.click(button);
    await waitFor(() =>
      expect(getWasteEmailMonitoring).toHaveBeenLastCalledWith(
        expect.objectContaining({ subscriptionId: subscription.id, deliveryPage: 1 })
      )
    );
    await screen.findByText('emailMonitoring.deliveryNotice');
    expect(screen.queryByRole('table', { name: 'emailMonitoring.subscriptions' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'emailMonitoring.backToSubscriptions' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'emailMonitoring.statusFilter' }), {
      target: { value: 'pending' },
    });
    await waitFor(() =>
      expect(getWasteEmailMonitoring).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 100,
        status: 'pending',
        deliveryPage: 1,
      })
    );
  });

  it.each([false, true])('handles responsive focus handoff (focus moved: %s)', async (focusMoved) => {
    const observers = new Map<Element, ResizeObserverCallback>();
    vi.stubGlobal('ResizeObserver', class {
      private target?: Element;
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(target: Element) {
        this.target = target;
        observers.set(target, this.callback);
      }
      disconnect() {
        if (this.target) observers.delete(this.target);
      }
    });

    try {
      allow([wasteEmailMonitoringPermission]);
      render(
        <React.StrictMode>
          <WasteEmailMonitoringPage />
        </React.StrictMode>
      );
      await screen.findAllByText(subscription.maskedEmail);
      const visibleSubscriptionLink = () =>
        screen.getAllByRole('link', { name: 'emailMonitoring.select' }).find(
          (link) => !link.closest('.hidden')
        )!;
      fireEvent.click(visibleSubscriptionLink());
      await screen.findByText('emailMonitoring.deliveryNotice');
      fireEvent.click(screen.getByRole('link', { name: 'emailMonitoring.backToSubscriptions' }));

      const wideLink = visibleSubscriptionLink();
      expect(document.activeElement).toBe(wideLink);
      const search = screen.getByRole('textbox', { name: 'emailMonitoring.emailSearch.label' });
      if (focusMoved) search.focus();
      const table = wideLink.closest('[data-layout]');
      const resize = table && observers.get(table);
      if (!resize) throw new Error('Missing responsive table observer');
      await act(async () =>
        resize([{ contentRect: { width: 390 } }] as ResizeObserverEntry[], {} as ResizeObserver)
      );

      const compactLink = visibleSubscriptionLink();
      expect(compactLink).not.toBe(wideLink);
      expect(document.activeElement).toBe(focusMoved ? search : compactLink);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it.each([
    ['activatedAt', '2026-11-11T10:00:00Z', 'active', '11.11.2026, 11:00'],
    ['unsubscribedAt', '2026-11-12T10:00:00Z', 'unsubscribed', '12.11.2026, 11:00'],
  ] as const)(
    'refreshes the selected subscription %s from the response',
    async (field, value, status, expected) => {
      allow([wasteEmailMonitoringPermission]);
      render(
        <React.StrictMode>
          <WasteEmailMonitoringPage />
        </React.StrictMode>
      );
      await screen.findAllByText(subscription.maskedEmail);
      const [select] = screen.getAllByRole('link', { name: 'emailMonitoring.select' });
      if (!select) throw new Error('missing subscription action');
      fireEvent.click(select);
      await screen.findByText('emailMonitoring.deliveryNotice');
      vi.mocked(getWasteEmailMonitoring).mockResolvedValue({
        ...data,
        subscriptions: [{ ...subscription, status, [field]: value }],
      });
      fireEvent.click(screen.getByRole('button', { name: 'emailMonitoring.refresh' }));
      await within(
        screen.getByRole('region', { name: 'emailMonitoring.deliveries' })
      ).findAllByText(expected);
    }
  );
  it('keeps message controls and omits old dates when the selected row leaves the current list', async () => {
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await screen.findAllByText(subscription.maskedEmail);
    const [select] = screen.getAllByRole('link', { name: 'emailMonitoring.select' });
    if (!select) throw new Error('missing subscription action');
    fireEvent.click(select);
    await screen.findByText('emailMonitoring.deliveryNotice');
    vi.mocked(getWasteEmailMonitoring).mockResolvedValue({ ...data, subscriptions: [], total: 0 });
    const refresh = screen.getByRole('button', { name: 'emailMonitoring.refresh' });
    refresh.focus();
    fireEvent.click(refresh);
    const details = within(screen.getByRole('region', { name: 'emailMonitoring.deliveries' }));
    await details.findByText('emailMonitoring.subscriptionUnavailable');
    const oldDate = '10.11.2026, 11:00';
    expect(details.queryByText(oldDate)).toBeNull();
    expect(details.getByRole('link', { name: 'emailMonitoring.backToSubscriptions' })).toBeTruthy();
    expect(document.activeElement).toBe(refresh);
  });
  it('loads one subscription on direct entry and uses only safe filters for the return link', async () => {
    testRoute.search = {
      subscriptionId: subscription.id,
      page: 2,
      status: 'pending',
      email: 'private@example.invalid',
    };
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await screen.findByText(`emailMonitoring.deliveries · ${subscription.maskedEmail}`);
    expect(getWasteEmailMonitoring).toHaveBeenCalledExactlyOnceWith({
      page: 1,
      pageSize: 100,
      view: 'detail',
      subscriptionId: subscription.id,
      deliveryPage: 1,
    });
    const back = screen.getByRole('link', { name: 'emailMonitoring.backToSubscriptions' });
    expect(back.getAttribute('href')).not.toContain('private');
    fireEvent.click(back);
    await waitFor(() =>
      expect(getWasteEmailMonitoring).toHaveBeenLastCalledWith({
        page: 2,
        pageSize: 100,
        status: 'pending',
        deliveryPage: 1,
      })
    );
  });
  it('refreshes and paginates without exposing mail contents', async () => {
    const subscriptions = Array.from({ length: 101 }, (_, index) => ({
      ...subscription,
      id: `subscription-${index + 1}`,
      maskedEmail: `m*****${index + 1}@e********e`,
    }));
    vi.mocked(getWasteEmailMonitoring).mockImplementation(async ({ page, pageSize }) => ({
      ...data,
      subscriptions:
        pageSize === 'all' ? subscriptions : subscriptions.slice((page - 1) * pageSize, page * pageSize),
      total: subscriptions.length,
    }));
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    expect(await screen.findAllByText('m*****1@e********e')).not.toHaveLength(0);
    const table = within(screen.getByRole('table', { name: 'emailMonitoring.subscriptions' }));
    expect(table.getAllByRole('row')).toHaveLength(101);
    expect(table.getByText('m*****100@e********e')).toBeTruthy();
    expect(table.queryByText('m*****101@e********e')).toBeNull();
    expect(getWasteEmailMonitoring).toHaveBeenLastCalledWith({
      page: 1,
      pageSize: 100,
      deliveryPage: 1,
    });
    fireEvent.click(screen.getByRole('button', { name: 'emailMonitoring.next' }));
    await waitFor(() =>
      expect(getWasteEmailMonitoring).toHaveBeenLastCalledWith({
        page: 2,
        pageSize: 100,
        deliveryPage: 1,
      })
    );
    await screen.findAllByText('m*****101@e********e');
    expect(
      within(screen.getByRole('table', { name: 'emailMonitoring.subscriptions' })).getAllByRole(
        'row'
      )
    ).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'emailMonitoring.refresh' }));
    await waitFor(() => expect(getWasteEmailMonitoring).toHaveBeenCalledTimes(3));
    fireEvent.change(screen.getByLabelText('emailMonitoring.pageSizeLabel'), {
      target: { value: 'all' },
    });
    await waitFor(() =>
      expect(getWasteEmailMonitoring).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 'all',
        deliveryPage: 1,
      })
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole('table', { name: 'emailMonitoring.subscriptions' })).getAllByRole(
          'row'
        )
      ).toHaveLength(102)
    );
    expect(screen.getByRole('button', { name: 'emailMonitoring.next' })).toHaveProperty('disabled', true);
    expect(document.body.textContent).not.toContain('philipp@example.de');
  });
  it('discards a late response from the previous tenant', async () => {
    let resolveOld!: (value: typeof data) => void;
    vi.mocked(getWasteEmailMonitoring).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        })
    );
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await waitFor(() => expect(getWasteEmailMonitoring).toHaveBeenCalledTimes(1));
    const otherData = { ...data, subscriptions: [{ ...subscription, maskedEmail: 'n*w@t**t' }] };
    vi.mocked(getWasteEmailMonitoring).mockResolvedValue(otherData);
    act(() => allow([wasteEmailMonitoringPermission], 'tenant-b'));
    await screen.findAllByText('n*w@t**t');
    await act(async () => resolveOld(data));
    expect(screen.queryAllByText(subscription.maskedEmail)).toHaveLength(0);
  });
  it.each(['success', 'failure'] as const)(
    'moves focus into pending delivery details and retains it after %s',
    async (outcome) => {
      allow([wasteEmailMonitoringPermission]);
      render(<WasteEmailMonitoringPage />);
      await screen.findAllByText(subscription.maskedEmail);
      let finish!: () => void;
      vi.mocked(getWasteEmailMonitoring).mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            finish = () =>
              outcome === 'success' ? resolve(data) : reject(new Error('test transport failure'));
          })
      );
      const [button] = screen.getAllByRole('link', { name: 'emailMonitoring.select' });
      if (!button) throw new Error('missing subscription action');
      button.focus();
      fireEvent.click(button);
      await waitFor(() => expect(getWasteEmailMonitoring).toHaveBeenCalledTimes(2));
      const heading = within(
        screen.getByRole('region', { name: 'emailMonitoring.deliveries' })
      ).getByRole('heading');
      expect(document.activeElement).toBe(heading);
      await act(async () => finish());
      expect(document.activeElement).toBe(heading);
      if (outcome === 'failure')
        expect(await screen.findByText('emailMonitoring.error')).toBeTruthy();
      fireEvent.click(screen.getByRole('link', { name: 'emailMonitoring.backToSubscriptions' }));
      expect(document.activeElement?.getAttribute('data-subscription-id')).toBe(subscription.id);
    }
  );
  it('retains the pagination control while the next page loads', async () => {
    vi.mocked(getWasteEmailMonitoring).mockResolvedValueOnce({ ...data, total: 101 });
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await screen.findAllByText(subscription.maskedEmail);
    let finish!: () => void;
    vi.mocked(getWasteEmailMonitoring).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ ...data, subscriptions: [] });
        })
    );
    const button = screen.getByRole('button', { name: 'emailMonitoring.next' });
    button.focus();
    fireEvent.click(button);
    await waitFor(() => expect(getWasteEmailMonitoring).toHaveBeenCalledTimes(2));
    expect(button.isConnected).toBe(true);
    expect(document.activeElement).toBe(button);
    expect(screen.queryAllByText(subscription.maskedEmail)).toHaveLength(0);
    await act(async () => finish());
    expect(button.isConnected).toBe(true);
  });
  it('shows safe delivery details and clears the previous delivery page while another loads', async () => {
    allow([wasteEmailMonitoringPermission]);
    render(<WasteEmailMonitoringPage />);
    await screen.findAllByText(subscription.maskedEmail);
    vi.mocked(getWasteEmailMonitoring).mockResolvedValueOnce({
      ...data,
      deliveryTotal: 101,
      deliveries: [
        {
          id: 'delivery-1',
          kind: 'reminder',
          status: 'failed',
          createdAt: subscription.createdAt,
          scheduledAt: subscription.createdAt,
          sentAt: null,
          attempts: 2,
          fraction: 'Bio',
          pickupDate: '2026-11-12',
          error: 'dispatch_failed',
        },
      ],
    });
    const [open] = screen.getAllByRole('link', { name: 'emailMonitoring.select' });
    if (!open) throw new Error('missing subscription action');
    fireEvent.click(open);
    await screen.findAllByText('emailMonitoring.deliveryStates.failed');
    expect(screen.getAllByText('emailMonitoring.errors.dispatch_failed').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Bio').length).toBeGreaterThan(0);
    let finish!: () => void;
    vi.mocked(getWasteEmailMonitoring).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ ...data, deliveryTotal: 101 });
        })
    );
    const next = within(
      screen.getByRole('region', { name: 'emailMonitoring.deliveries' })
    ).getByRole('button', { name: 'emailMonitoring.next' });
    next.focus();
    fireEvent.click(next);
    await waitFor(() =>
      expect(getWasteEmailMonitoring).toHaveBeenLastCalledWith(
        expect.objectContaining({ subscriptionId: subscription.id, deliveryPage: 2 })
      )
    );
    expect(screen.queryAllByText('Bio')).toHaveLength(0);
    expect(document.activeElement).toBe(next);
    await act(async () => finish());
    expect(next.isConnected).toBe(true);
  });
});
