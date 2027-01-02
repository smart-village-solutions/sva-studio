import { expect, test } from '@playwright/test';

import {
  createdAt,
  expectContentOverviewReady,
  expectCreateContentActionReady,
  expectEventOrPoiEditorReady,
  expectLoginRedirect,
  expectNoSeriousAccessibilityViolations,
  expectPluginPageHeading,
  gotoHomeAsAuthenticatedUser,
  gotoShellRoot,
  mockSharedShellRequests,
  navigateClientSide,
  permissionPayload,
  selectExistingCategory,
  type EventRecord,
  type PoiRecord,
  unauthenticatedStorageState,
} from './events-poi-plugin.fixtures';
import {
  prepareEventAndPoiA11yViews,
  routeEvents,
  routePoi,
  routeUnifiedContentOverview,
} from './events-poi-plugin.routes';

if (process.env.PLAYWRIGHT_RUNTIME_PROFILE === 'local-builder') {
  test.use({ storageState: { cookies: [], origins: [] } });
}

test.describe('events and POI plugins', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ page }) => {
    await mockSharedShellRequests(page);
  });

  test('restores the filtered location list and row focus from detail', async ({ page }) => {
    const pois: PoiRecord[] = Array.from({ length: 26 }, (_, index) => ({
      id: `poi-${index + 1}`,
      name: `Standort ${index + 1}`,
      contentType: 'poi.point-of-interest',
      status: 'published',
      createdAt: '2026-04-13T12:10:00.000Z',
      updatedAt: '2026-04-13T12:10:00.000Z',
      active: true,
    }));
    await page.route('**/api/v1/mainserver/poi**', (route) => routePoi(route, pois));
    await routeUnifiedContentOverview(
      page,
      () => [],
      () => pois
    );
    await gotoHomeAsAuthenticatedUser(page);
    await navigateClientSide(
      page,
      '/admin/content?type=poi.point-of-interest&status=published&page=2&pageSize=25&sortBy=updatedAt&sortDirection=asc'
    );

    const row = page.getByRole('link', { name: /Standort 26/ });
    for (const back of [
      page.getByRole('link', { name: /^(Zurück zur Liste|Back to list)$/ }),
      page
        .getByRole('navigation', { name: /Brotkrumen-Navigation|Breadcrumb navigation/ })
        .getByRole('link', { name: /^(Inhalte|Content)$/ }),
    ]) {
      await row.click();
      await expect(page).toHaveURL(/\/admin\/poi\/poi-26/);
      await back.click();
      await expect(row).toBeFocused();
      const { searchParams } = new URL(page.url());
      expect(searchParams.get('type')).toBe('poi.point-of-interest');
      expect(searchParams.get('status')).toBe('published');
      expect(searchParams.get('page')).toBe('2');
      expect(JSON.parse(searchParams.get('sort') ?? 'null')).toEqual({
        field: 'updatedAt',
        direction: 'asc',
      });
    }
  });

  test('keeps a slow location refresh usable from acceptance to the final count', async ({
    page,
  }) => {
    await gotoHomeAsAuthenticatedUser(page);
    await page.clock.install();
    const contentType = 'poi.point-of-interest';
    let phase: 'idle' | 'hot' | 'reconciliation' | 'complete' = 'idle';
    let requests = 0;
    let acceptRefresh: (() => void) | undefined;
    const acceptance = new Promise<void>((resolve) => {
      acceptRefresh = resolve;
    });
    await page.route('**/api/v1/iam/contents/refresh', async (route) => {
      requests++;
      if (requests === 1) {
        await acceptance;
        phase = 'hot';
      }
      await route.fulfill({
        json: { data: { status: requests === 1 ? 'accepted' : 'already_running', syncStates: [] } },
      });
    });
    await page.route(/\/api\/v1\/iam\/contents\?/, async (route) => {
      const running = phase === 'hot' || phase === 'reconciliation';
      const count = phase === 'complete' ? 2 : phase === 'reconciliation' ? 1 : 0;
      const data = Array.from({ length: count }, (_, i) => ({
        id: 'poi-' + i,
        contentType,
        title: 'Prüfort ' + i,
        status: 'published',
        createdAt,
        updatedAt: createdAt,
      }));
      await route.fulfill({
        json: {
          data,
          pagination: { page: 1, pageSize: 25, total: count },
          metadata: {
            availableCount: count,
            isTotalFinal: !running,
            ...(!running && { totalCount: count }),
            hasRunningMainserverSync: running,
            hasBlockingSyncGap: phase === 'hot',
            hasStaleMainserverContent: running,
            mainserverSyncStates: [
              {
                contentType,
                hasSnapshot: phase !== 'hot',
                isSyncRunning: running,
                isStale: running,
                ...(running && { refreshPhase: phase }),
              },
            ],
          },
        },
      });
    });
    await navigateClientSide(page, '/admin/content?type=' + contentType);
    const refresh = page.getByRole('button', { name: 'Aktualisieren', exact: true });
    await expect(page.getByText('Noch keine Inhalte vorhanden')).toBeVisible();
    try {
      await refresh.dblclick();
      await expect(page.getByRole('button', { name: 'Synchronisiert ...' })).toBeDisabled();
      await expect.poll(() => requests).toBe(1);
    } finally {
      acceptRefresh?.();
    }
    const loading = page.getByText('Inhalte werden geladen ...', { exact: true });
    await expect(loading).toBeVisible();
    await expect(page.getByText(/im Hintergrund synchronisiert/)).toBeVisible();
    await page.clock.fastForward(300_000);
    await expect(loading).toBeVisible();
    await expect(page.getByText('Noch keine Inhalte vorhanden')).toHaveCount(0);
    phase = 'reconciliation';
    await page.clock.fastForward(16_000);
    await expect(page.getByText(/Die neuesten Inhalte wurden geladen/)).toBeVisible();
    const first = page.getByRole('link', { name: /Prüfort 0/ });
    await refresh.click();
    await expect.poll(() => requests).toBe(2);
    await expect(refresh).toBeEnabled();
    await first.focus();
    await expect(page.getByText(/Lokal verfügbare Inhalte/)).toBeVisible();
    phase = 'complete';
    await page.clock.fastForward(16_000);
    await expect(page.getByRole('link', { name: /Prüfort 1/ })).toBeVisible();
    await expect(page.getByText(/1–2 von 2 Inhalten/)).toBeVisible();
    await expect(first).toBeFocused();
    expect(requests).toBe(2);
  });

  test('supports POI CRUD including delete', async ({ page }) => {
    const pois: PoiRecord[] = [];
    const events: EventRecord[] = [];
    await page.route(/\/api\/v1\/mainserver\/events(?:\/.*)?(?:\?.*)?$/, async (route) =>
      routeEvents(route, events)
    );
    await page.route(/\/api\/v1\/mainserver\/poi(?:\/.*)?(?:\?.*)?$/, async (route) =>
      routePoi(route, pois)
    );
    await routeUnifiedContentOverview(
      page,
      () => events,
      () => pois
    );
    await gotoHomeAsAuthenticatedUser(page);
    await navigateClientSide(page, '/admin/content');
    await expectContentOverviewReady(page);
    await expectCreateContentActionReady(page);
    await navigateClientSide(page, '/admin/poi/new');
    await expectPluginPageHeading(
      page,
      /Ort anlegen|POI anlegen|poi\.detail\.createTitle|poi\.editor\.createTitle/
    );
    await page.locator('#poi-name').fill('Rathaus');
    await page.locator('#poi-create-categories').click();
    await selectExistingCategory(page, 'poi-category', 'Verwaltung');
    await expect(page.getByRole('tablist')).toHaveCount(0);
    await page.locator('#poi-description').fill('Zentraler Servicepunkt');
    await page.locator('#poi-street').fill('Marktplatz 1');
    await page.locator('#poi-city').fill('Musterhausen');
    await page.locator('#poi-create-contact').click();
    await page.locator('#poi-email').fill('rathaus@example.com');
    await page.locator('#poi-create-links').click();
    await page.locator('#poi-link-url-0').fill('https://example.com/poi');
    await page.locator('#poi-create-openingHours').click();
    await page.locator('#poi-opening-weekday-0').selectOption('MO');
    await page.locator('#poi-opening-time-from-0').fill('09:00');
    await page.getByRole('button', { name: 'Verborgen speichern' }).last().click();
    await page.getByRole('tab', { name: /Basis|poi\.detailTabs\.basis\.title/ }).click();
    await page.locator('#poi-name').fill('Rathaus aktualisiert');
    await page
      .getByRole('button', { name: /Speichern|poi\.actions\.save/ })
      .last()
      .click();
    await page.getByRole('button', { name: /Löschen|poi\.actions\.delete/ }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /Löschen|poi\.actions\.delete/ })
      .click();
    await expectContentOverviewReady(page);
  });

  for (const scope of ['organization', 'all']) {
    test(`keeps a transferred POI read-only with ${scope} session access`, async ({ page }) => {
      await page.route('**/iam/me/permissions?**', (route) =>
        route.fulfill({
          json: {
            ...permissionPayload,
            permissions: permissionPayload.permissions.map((grant) =>
              grant.action === 'poi.update' || grant.action === 'poi.delete'
                ? { ...grant, accessScope: scope }
                : grant
            ),
          },
        })
      );
      await page.route('**/api/v1/mainserver/poi/42*', (route) =>
        route.fulfill({
          headers: { 'X-SVA-Context-Binding': 'v1.loaded-context' },
          json: {
            data: {
              id: '42',
              name: 'Rathaus',
              visible: false,
              dataProvider: { id: 'recipient', name: 'Redaktion B' },
            },
            meta: { access: { 'poi.read': true, 'poi.update': false, 'poi.delete': false } },
          },
        })
      );
      await gotoHomeAsAuthenticatedUser(page);
      await navigateClientSide(page, '/admin/poi/42');
      await expect(page.locator('#poi-name')).toHaveValue('Rathaus');
      await expect(page.getByRole('heading', { name: 'Ort ansehen' })).toBeVisible();
      await expect(page.locator('#poi-name')).toBeDisabled();
      await expect(page.locator('#poi-active')).toBeDisabled();
      await expect(page.getByRole('button', { name: /Speichern|Löschen/ })).toHaveCount(0);
    });
  }

  test('supports event CRUD including delete', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const events: EventRecord[] = [];
    const pois: PoiRecord[] = [
      {
        id: 'poi-1',
        name: 'Rathaus',
        contentType: 'poi.point-of-interest',
        status: 'published',
        createdAt: '2026-04-13T12:10:00.000Z',
        updatedAt: '2026-04-13T12:10:00.000Z',
        active: true,
      },
    ];
    await page.route(/\/api\/v1\/mainserver\/events(?:\/.*)?(?:\?.*)?$/, async (route) =>
      routeEvents(route, events)
    );
    await page.route(/\/api\/v1\/mainserver\/poi(?:\/.*)?(?:\?.*)?$/, async (route) =>
      routePoi(route, pois)
    );
    await routeUnifiedContentOverview(
      page,
      () => events,
      () => pois
    );
    await gotoHomeAsAuthenticatedUser(page);
    await navigateClientSide(page, '/admin/content');
    await expectContentOverviewReady(page);
    await expectCreateContentActionReady(page);
    await navigateClientSide(page, '/admin/events/new');
    await expectEventOrPoiEditorReady(page, '/admin/events/new');
    await page.locator('#event-title').fill('Stadtfest');
    await page.locator('#event-create-categories').click();
    await selectExistingCategory(page, 'event-category', 'Kultur');
    await expect(page.getByRole('tablist')).toHaveCount(0);
    await page.locator('#event-description').fill('Sommerfest in der Innenstadt');
    await page.locator('#event-date-start').fill('2026-04-14');
    await page.locator('#event-street').fill('Marktplatz');
    await page.locator('#event-city').fill('Musterhausen');
    await page.locator('#event-create-contacts').click();
    await page.locator('#event-contact-email').fill('events@example.com');
    await page.locator('#event-create-links').focus();
    await page.keyboard.press('Enter');
    await page.locator('#event-url').fill('invalid-url');
    await page.locator('#event-create-links').click();
    await page.getByRole('button', { name: 'Verborgen speichern' }).last().click();
    await expect(page.locator('#event-url')).toBeVisible();
    await expect(page.locator('#event-url')).toBeFocused();
    await expect(page.locator('#event-title')).toHaveValue('Stadtfest');
    expect(events).toHaveLength(0);
    await page.locator('#event-url').fill('https://example.com/event');
    await page.getByRole('button', { name: 'Verborgen speichern' }).last().click();
    await expect(page.getByRole('combobox', { name: 'Bereich auswählen' })).toBeVisible();
    await page.locator('#event-title').fill('Stadtfest aktualisiert');
    await page
      .getByRole('button', { name: /Speichern|events\.actions\.save/ })
      .last()
      .click();
    await page.getByRole('button', { name: /Löschen|events\.actions\.delete/ }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /Löschen|events\.actions\.delete/ })
      .click();
    await expectContentOverviewReady(page);
  });

  test.describe('unauthenticated routes', () => {
    test.use({ storageState: unauthenticatedStorageState });
    test('redirects unauthenticated content overview access to login', async ({ page }) => {
      await page.unroute('**/auth/me');
      await page.route('**/auth/me', async (route) =>
        route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'unauthorized' }),
        })
      );
      await gotoShellRoot(page);
      await navigateClientSide(page, '/admin/content');
      await expectLoginRedirect(page, /^\/admin\/content(?:$|\?)/);
    });
    test('redirects unauthenticated POI create access to login', async ({ page }) => {
      await page.unroute('**/auth/me');
      await page.route('**/auth/me', async (route) =>
        route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'unauthorized' }),
        })
      );
      await gotoShellRoot(page);
      await navigateClientSide(page, '/admin/poi/new');
      await expectLoginRedirect(page, /^\/admin\/poi\/new(?:$|\?)/);
    });
  });

  test('keeps the central content overview free of serious accessibility violations', async ({
    page,
  }) => {
    await prepareEventAndPoiA11yViews(page);
    await gotoHomeAsAuthenticatedUser(page);
    await navigateClientSide(page, '/admin/content');
    await expectNoSeriousAccessibilityViolations(page);
  });
  test('keeps the event create view free of serious accessibility violations', async ({ page }) => {
    await prepareEventAndPoiA11yViews(page);
    await gotoHomeAsAuthenticatedUser(page);
    await navigateClientSide(page, '/admin/events/new');
    await expectEventOrPoiEditorReady(page, '/admin/events/new');
    await expectNoSeriousAccessibilityViolations(page);
  });
  test('keeps the POI create view free of serious accessibility violations', async ({ page }) => {
    await prepareEventAndPoiA11yViews(page);
    await gotoHomeAsAuthenticatedUser(page);
    await navigateClientSide(page, '/admin/poi/new');
    await expectEventOrPoiEditorReady(page, '/admin/poi/new');
    await expectNoSeriousAccessibilityViolations(page);
  });
});
