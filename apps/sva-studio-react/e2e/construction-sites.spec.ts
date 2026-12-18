import { expect, test } from '@playwright/test';
import {
  gotoHomeAsAuthenticatedUser,
  mockSharedShellRequests,
  navigateClientSide,
} from './news-plugin.fixtures';
import type { ConstructionSiteRecord } from '@sva/plugin-construction-sites';

test.use({
  storageState: { cookies: [], origins: [] },
  launchOptions: { args: ['--enable-unsafe-swiftshader'] },
});

test('shows imported source geometry and its details in the existing map', async ({ page }) => {
  await mockSharedShellRequests(page);
  const instanceId = 'de-musterhausen';
  const actions = ['construction-sites.read', 'construction-sites.update'];
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      json: {
        user: {
          id: 'editor-1',
          name: 'Redaktion',
          email: 'redaktion@example.test',
          instanceId,
          assignedModules: ['construction-sites'],
          roles: ['editor'],
          permissionActions: actions,
        },
      },
    })
  );
  await page.route('**/iam/me/permissions?**', (route) =>
    route.fulfill({
      json: {
        instanceId,
        permissions: actions.map((action) => ({
          action,
          resourceType: 'construction-sites',
        })),
      },
    })
  );
  await page.route('**/api/v1/mainserver/categories?**', (route) =>
    route.fulfill({ json: { data: [] } })
  );
  await page.route('**/api/v1/mainserver/mutation-capabilities', (route) =>
    route.fulfill({ json: { enabledActions: [] } })
  );
  await page.route('**/api/v1/iam/map-geocoding/config', (route) =>
    route.fulfill({
      json: {
        provider: 'mapstick',
        styleUrl: '/api/v1/iam/map-geocoding/mapstick/styles/osm-bright/style.json',
        autocompleteEnabled: false,
        geocodeEnabled: false,
        reverseGeocodeEnabled: false,
        killSwitchEnabled: false,
      },
    })
  );
  const section = [
    [13.4015, 52.5197],
    [13.4038, 52.5208],
    [13.4061, 52.5201],
    [13.409, 52.5214],
  ];
  const testRoads = [
    [
      [13.399, 52.522],
      [13.404, 52.5222],
      [13.411, 52.523],
    ],
    [
      [13.399, 52.518],
      [13.404, 52.5187],
      [13.411, 52.519],
    ],
    [
      [13.403, 52.517],
      [13.404, 52.5208],
      [13.405, 52.524],
    ],
    [
      [13.406, 52.517],
      [13.407, 52.5208],
      [13.408, 52.524],
    ],
  ];
  await page.route('**/api/v1/iam/map-geocoding/mapstick/styles/*/style.json', (route) =>
    route.fulfill({
      json: {
        version: 8,
        sources: {
          roads: {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: { type: 'MultiLineString', coordinates: testRoads },
            },
          },
        },
        layers: [
          { id: 'background', type: 'background', paint: { 'background-color': '#e5ece4' } },
          {
            id: 'road-outline',
            type: 'line',
            source: 'roads',
            paint: { 'line-color': '#b3bfb9', 'line-width': 9 },
          },
          {
            id: 'roads',
            type: 'line',
            source: 'roads',
            paint: { 'line-color': '#f8faf8', 'line-width': 7 },
          },
        ],
      },
    })
  );
  const data = {
    id: '42',
    genericType: 'ConstructionSite',
    title: 'K12 – Fahrbahneinengung',
    visible: true,
    updatedAt: '2026-12-18T15:00:00Z',
    contentFingerprint: 'a'.repeat(64),
    dataProvider: { id: '18', name: 'Verkehrsredaktion' },
    input: {
      title: 'K12 – Fahrbahneinengung',
      visible: true,
      direction: 'Richtung Ortsmitte',
      cause: 'Unterhaltungsarbeiten',
      restrictions: [{ description: 'Verkehr einspurig' }],
      contentBlocks: [],
      dates: [{ dateStart: '2026-12-18', dateEnd: '2026-12-18' }],
      locations: [],
      categories: [],
      mediaContents: [],
      geometry: {
        version: 1,
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: '857949dc-2a7f-4fdb-8f07-5527333f7043',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                [13.4023, 52.5214],
                [13.4044, 52.5216],
                [13.406, 52.5213],
              ],
            },
          },
        ],
      },
    },
    sourcePreview: {
      geometry: {
        bounds: [13.4015, 52.5197, 13.409, 52.5214],
        data: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'MultiLineString', coordinates: [section] },
            },
          ],
        },
      },
      periods: ['18.12.2026 · 08:00–15:00'],
      restrictions: ['Verkehr einspurig'],
      links: [
        { url: 'https://example.test/baustellen/k12', description: 'Verkehrsmeldung der Kommune' },
      ],
    },
  } satisfies ConstructionSiteRecord;
  await page.route('**/api/v1/mainserver/construction-sites/42', (route) =>
    route.fulfill({
      json: {
        data,
        meta: {
          access: {
            'construction-sites.read': true,
            'construction-sites.update': true,
          },
        },
      },
    })
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await gotoHomeAsAuthenticatedUser(page, 'Redaktion');
  await navigateClientSide(page, '/admin/construction-sites/42');
  await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(data.title);
  await page.getByRole('tab', { name: 'Inhalt', exact: true }).click();
  const map = page.getByRole('region', { name: 'Baustellenkarte' });
  await expect(map).toHaveAttribute('aria-busy', 'false');
  await expect(map.locator('canvas')).toBeVisible();
  await expect(map.getByText('Importierte Geometrie · nur Ansicht')).toBeVisible();
  await expect(map.getByText('Im Studio gezeichnet', { exact: true })).toBeVisible();
  await expect(page.getByText('18.12.2026 · 08:00–15:00', { exact: true })).toBeVisible();
  await expect(page.getByText('Verkehr einspurig', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Verkehrsmeldung der Kommune' })).toHaveAttribute(
    'href',
    'https://example.test/baustellen/k12'
  );
  await expect(page.getByText('Eigene Formen · 1 von 10', { exact: true })).toBeVisible();
  await map
    .locator('..')
    .screenshot({ path: test.info().outputPath('baustellen-kartenlegende.png') });
});

for (const { resource, contentType, navigation, menuLabel } of [
  { resource: 'construction-sites', contentType: 'construction-sites.construction-site', navigation: 'browser back', menuLabel: 'Baustellen' },
  { resource: 'construction-sites', contentType: 'construction-sites.construction-site', navigation: 'sidebar', menuLabel: 'Baustellen' },
  { resource: 'jobs', contentType: 'jobs.job', navigation: 'sidebar', menuLabel: 'Stellenanzeigen' },
] as const) {
  test(`shows previously loaded ${resource} rows while refreshing after ${navigation}`, async ({
    page,
  }) => {
    await mockSharedShellRequests(page);
    await page.route('**/auth/me', (route) =>
      route.fulfill({
        json: {
          user: {
            id: 'kc-editor-1',
            name: 'Editor One',
            email: 'editor@example.com',
            instanceId: 'de-musterhausen',
            assignedModules: [resource],
            roles: ['editor'],
            permissionActions: [`${resource}.read`],
          },
        },
      })
    );
    await page.route('**/iam/me/permissions?**', (route) =>
      route.fulfill({
        json: {
          instanceId: 'de-musterhausen',
          permissions: [{ action: `${resource}.read`, resourceType: resource }],
        },
      })
    );
    await page.route('**/api/v1/mainserver/categories?**', (route) =>
      route.fulfill({ json: { data: [] } })
    );
    await page.route('**/api/v1/mainserver/mutation-capabilities', (route) =>
      route.fulfill({ json: { enabledActions: [] } })
    );
    let returning = false;
    let backgroundRead = false;
    let releaseRefresh: () => void = () => undefined;
    const refresh = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    await page.route(`**/api/v1/mainserver/${resource}?**`, async (route) => {
      const refreshRead = returning;
      if (refreshRead) {
        backgroundRead = true;
        await refresh;
      }
      await route.fulfill({
        json: {
          data: [
            {
              id: '42',
              genericType: resource === 'jobs' ? 'Job' : 'ConstructionSite',
              title: refreshRead ? 'Brückenbau aktualisiert' : 'Brückenbau vorher',
              visible: true,
              input: {
                direction: '',
                cause: '',
                restrictions: [],
                dates: [],
                locations: [],
                companies: [],
                employmentType: 'full_time',
                publicationDate: '2026-11-01',
              },
              updatedAt: '2026-11-01T12:00:00Z',
            },
          ],
          pagination: { page: 1, pageSize: 25, hasNextPage: false, total: 1 },
        },
      });
    });
    const path = `/admin/content?type=${contentType}&page=1`;
    await gotoHomeAsAuthenticatedUser(page);
    try {
      await navigateClientSide(page, path);
      await expect(page.getByRole('row', { name: /Brückenbau vorher/ })).toBeVisible();
      await page.getByRole('complementary').getByRole('link', { name: 'Übersicht' }).click();
      await expect(page.getByRole('heading', { name: 'SVA Studio' })).toBeVisible();
      returning = true;
      if (navigation === 'browser back') {
        await page.goBack();
      } else {
        const sidebar = page.getByRole('complementary');
        const contentGroup = sidebar.getByRole('button', { name: 'Inhalte', exact: true });
        if ((await contentGroup.getAttribute('aria-expanded')) === 'false')
          await contentGroup.click();
        await sidebar.getByRole('link', { name: menuLabel, exact: true }).click();
      }
      await expect.poll(() => backgroundRead).toBe(true);
      await expect(page.getByRole('row', { name: /Brückenbau vorher/ })).toBeVisible();
      await page.getByRole('link', { name: 'Brückenbau vorher' }).focus();
      await expect(page.getByRole('link', { name: 'Brückenbau vorher' })).toBeFocused();
      releaseRefresh();
      await expect(page.getByRole('link', { name: 'Brückenbau aktualisiert' })).toBeFocused();
    } finally {
      releaseRefresh();
    }
  });
}

test('draws and edits construction site geometry and roundtrips the existing record', async ({
  page,
}) => {
  test.slow();
  await mockSharedShellRequests(page);
  let mapUnavailable = false;
  let readOnly = false;
  await page.route('**/api/v1/iam/map-geocoding/config', (route) =>
    route.fulfill({
      json: {
        provider: 'mapstick',
        styleUrl: '/api/v1/iam/map-geocoding/mapstick/styles/osm-bright/style.json',
        autocompleteEnabled: false,
        geocodeEnabled: false,
        reverseGeocodeEnabled: false,
        killSwitchEnabled: mapUnavailable,
      },
    })
  );
  await page.route('**/api/v1/iam/map-geocoding/mapstick/styles/*/style.json', (route) =>
    route.fulfill({
      json: {
        version: 8,
        sources: {},
        layers: [
          { id: 'background', type: 'background', paint: { 'background-color': '#eeeeee' } },
        ],
      },
    })
  );
  const actions = ['read', 'create', 'update'].map((action) => `construction-sites.${action}`);
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      json: {
        user: {
          id: 'kc-editor-1',
          name: 'Editor One',
          email: 'editor@example.com',
          instanceId: 'de-musterhausen',
          assignedModules: ['construction-sites'],
          roles: ['editor'],
          permissionActions: readOnly ? ['construction-sites.read'] : actions,
        },
      },
    })
  );
  await page.route('**/iam/me/permissions?**', (route) =>
    route.fulfill({
      json: {
        instanceId: 'de-musterhausen',
        permissions: (readOnly ? ['construction-sites.read'] : actions).map((action) => ({
          action,
          resourceType: 'construction-sites',
        })),
        subject: {
          actorUserId: 'kc-editor-1',
          effectiveUserId: 'kc-editor-1',
          isImpersonating: false,
        },
        evaluatedAt: '2026-11-01T12:00:00Z',
      },
    })
  );
  await page.route('**/api/v1/mainserver/categories?**', (route) =>
    route.fulfill({ json: { data: [{ id: '1', name: 'Verkehr' }] } })
  );
  let saved: ConstructionSiteRecord | undefined;
  let creates = 0;
  let updates = 0;
  await page.route('**/api/v1/mainserver/construction-sites**', async (route) => {
    const method = route.request().method();
    expect(route.request().headers()['x-sva-acting-principal-type']).toBe('user');
    if (method === 'POST' || method === 'PATCH') {
      const body = route.request().postDataJSON() as {
        site: ConstructionSiteRecord['input'];
        baseFingerprint?: string;
      };
      if (method === 'POST') creates++;
      else {
        updates++;
        expect(body.baseFingerprint).toBe('a'.repeat(64));
      }
      saved = {
        id: '42',
        genericType: 'ConstructionSite',
        title: body.site.title,
        visible: body.site.visible,
        input: body.site,
        updatedAt: '2026-11-01T12:00:00Z',
        contentFingerprint: 'a'.repeat(64),
        dataProvider: { id: 'provider-user', name: 'Editor One' },
      };
      return route.fulfill({ status: method === 'POST' ? 201 : 200, json: { data: saved } });
    }
    return route.fulfill({
      headers: { 'X-SVA-Context-Binding': 'v1.loaded-context' },
      json:
        saved && new URL(route.request().url()).pathname.endsWith('/42')
          ? {
              data: saved,
              meta: {
                access: { 'construction-sites.read': true, 'construction-sites.update': !readOnly },
              },
            }
          : {
              data: saved ? [saved] : [],
              pagination: { page: 1, pageSize: 25, hasNextPage: false, total: saved ? 1 : 0 },
            },
    });
  });
  await gotoHomeAsAuthenticatedUser(page);
  await navigateClientSide(page, '/admin/construction-sites/new');
  await expect(page.getByRole('heading', { name: 'Baustelle anlegen', exact: true })).toBeVisible();
  await expect(page.getByRole('tablist')).toHaveCount(0);
  // The drawing control becomes enabled after the editor mounts on the client.
  await expect(page.getByRole('button', { name: 'Strecke zeichnen', exact: true })).toBeEnabled({
    timeout: 15000,
  });
  const title = page.locator('#cs-title');
  await title.fill('Brückenbau');
  await page.locator('#cs-dates-0-dateEnd').fill('2026-12-20');
  await page.locator('#cs-dates-0-dateStart').fill('2026-11-15');
  await expect(page.locator('#cs-dates-0-dateEnd')).toHaveValue('20.12.2026');
  await expect(title).toHaveValue('Brückenbau');
  await page.getByRole('button', { name: 'Standort setzen', exact: true }).click();
  const locationCanvas = page.getByRole('region', { name: 'Baustellenkarte' }).locator('canvas');
  await locationCanvas.click({ position: { x: 70, y: 50 } });
  await expect(page.locator('#cs-locations-0-latitude')).not.toHaveValue('');
  const primaryLatitude = await page.locator('#cs-locations-0-latitude').inputValue();
  await page.getByRole('button', { name: 'Strecke zeichnen', exact: true }).click();
  const canvas = page.getByRole('region', { name: 'Baustellenkarte' }).locator('canvas');
  await canvas.click({ position: { x: 120, y: 100 } });
  await expect(page.getByRole('button', { name: 'Baustelle anlegen', exact: true })).toBeDisabled();
  await canvas.click({ position: { x: 260, y: 160 } });
  await page.keyboard.press('Enter');
  const line = page.getByRole('group', { name: 'Strecke 1', exact: true });
  await expect(line).toBeVisible();
  const latitudeBeforeDrag = await line
    .getByLabel('Punkt 2: Breitengrad', { exact: true })
    .inputValue();
  await canvas.click({ position: { x: 190, y: 130 } });
  await expect(
    page.getByRole('button', { name: 'Ausgewählte Form löschen', exact: true })
  ).toBeEnabled();
  const canvasBounds = await canvas.boundingBox();
  if (!canvasBounds) throw new Error('missing map canvas');
  await page.mouse.move(canvasBounds.x + 260, canvasBounds.y + 160);
  await page.mouse.down();
  await page.mouse.move(canvasBounds.x + 280, canvasBounds.y + 180, { steps: 5 });
  await page.mouse.up();
  // Selecting the midpoint inserts point 2; the original endpoint is now point 3.
  await expect(line.getByLabel('Punkt 3: Breitengrad', { exact: true })).not.toHaveValue(
    latitudeBeforeDrag
  );
  await page.getByRole('button', { name: 'Fläche zeichnen', exact: true }).click();
  await canvas.click({ position: { x: 340, y: 80 } });
  await canvas.click({ position: { x: 440, y: 80 } });
  await canvas.click({ position: { x: 390, y: 200 } });
  await page.keyboard.press('Enter');
  await expect(page.getByRole('group', { name: 'Fläche 2', exact: true })).toBeVisible();
  await page
    .getByRole('group', { name: 'Kartenwerkzeuge', exact: true })
    .getByRole('button', { name: 'Rückgängig', exact: true })
    .click();
  await expect(page.getByRole('group', { name: 'Fläche 2', exact: true })).toHaveCount(0);
  await page
    .getByRole('group', { name: 'Kartenwerkzeuge', exact: true })
    .getByRole('button', { name: 'Wiederholen', exact: true })
    .click();
  await page.getByRole('button', { name: 'Fläche 2 auswählen', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Fläche 2', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Strecke 1 auswählen', exact: true }).click();
  const drawnLatitude = await line.getByLabel('Punkt 3: Breitengrad', { exact: true }).inputValue();
  await page.getByRole('button', { name: 'Kartenstil wählen', exact: true }).click();
  const styleResponse = page.waitForResponse('**/mapstick/styles/fiord-color/style.json');
  await page
    .getByRole('combobox', { name: 'Kartenstil wählen', exact: true })
    .selectOption('fiord-color');
  await styleResponse;
  await page.keyboard.press('Escape');
  await expect(line.getByLabel('Punkt 3: Breitengrad', { exact: true })).toHaveValue(drawnLatitude);
  await expect(page.locator('#cs-locations-0-latitude')).toHaveValue(primaryLatitude);
  await expect(page.getByRole('button', { name: 'Fläche 2 auswählen', exact: true })).toBeVisible();
  await canvas.screenshot({ path: test.info().outputPath('construction-geometry-map.png') });
  await page.getByRole('button', { name: 'Strecke 1 auswählen', exact: true }).click();
  await line.getByLabel('Punkt 2: Längengrad', { exact: true }).fill('');
  await expect(page.getByRole('button', { name: 'Strecke zeichnen', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Fläche 2 auswählen', exact: true }).click();
  await page.getByRole('button', { name: 'Strecke 1 auswählen', exact: true }).click();
  await expect(line.getByLabel('Punkt 2: Längengrad', { exact: true })).toHaveValue('');
  await line.getByLabel('Punkt 2: Längengrad', { exact: true }).fill('13.5010000001');
  await page.screenshot({
    path: test.info().outputPath('construction-site-create-desktop.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  await page.screenshot({
    path: test.info().outputPath('construction-site-create-mobile.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Baustelle anlegen', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Gespeicherte Baustelle öffnen' })).toBeVisible();
  expect(creates).toBe(1);
  expect(saved?.visible).toBe(false);
  expect(saved?.input.locations[0]?.latitude).toBe(Number(primaryLatitude));
  expect(saved?.input.geometry?.features.map((f) => f.geometry.type)).toEqual([
    'LineString',
    'Polygon',
  ]);
  expect(saved?.input.geometry?.features[0]?.geometry.coordinates[1]).toEqual(
    expect.arrayContaining([13.501])
  );
  await page.getByRole('link', { name: 'Gespeicherte Baustelle öffnen' }).click();
  await expect(page.locator('#cs-title')).toHaveValue('Brückenbau');
  await page.getByRole('tab', { name: 'Inhalt', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Strecke 1', exact: true })).toBeVisible();
  await page
    .getByRole('group', { name: 'Strecke 1', exact: true })
    .getByLabel('Punkt 2: Längengrad', { exact: true })
    .fill('13.5020000001');
  const geometryTools = page.getByRole('group', { name: 'Kartenwerkzeuge', exact: true });
  await geometryTools.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(
    page
      .getByRole('group', { name: 'Strecke 1', exact: true })
      .getByLabel('Punkt 2: Längengrad', { exact: true })
  ).toHaveValue('13.501');
  await geometryTools.getByRole('button', { name: 'Wiederholen', exact: true }).click();
  await expect(
    page
      .getByRole('group', { name: 'Strecke 1', exact: true })
      .getByLabel('Punkt 2: Längengrad', { exact: true })
  ).toHaveValue('13.502');

  await page.getByRole('button', { name: 'Fläche 2 auswählen', exact: true }).click();
  await page
    .getByRole('group', { name: 'Fläche 2', exact: true })
    .getByRole('button', { name: 'Form löschen', exact: true })
    .click();
  await page.getByRole('tab', { name: 'Basis', exact: true }).click();
  await page.locator('#cs-dates-0-dateEnd').fill('2026-12-30');
  await page.getByRole('button', { name: 'Änderungen speichern', exact: true }).click();
  await expect(page.getByText('Die Baustelle wurde gespeichert.', { exact: true })).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('construction-site-edit.png'),
    fullPage: true,
  });
  expect(creates).toBe(1);
  expect(updates).toBe(1);
  expect(saved?.input.dates[0]?.dateEnd).toBe('2026-12-30');
  expect(saved?.input.geometry?.features).toHaveLength(1);
  expect(saved?.input.geometry?.features[0]?.geometry.coordinates[1]).toEqual(
    expect.arrayContaining([13.502])
  );
  // The same form remains usable without a map connection.
  mapUnavailable = true;
  await page.reload();
  await page.getByRole('tab', { name: 'Inhalt', exact: true }).click();
  await expect(
    page.getByText(
      'Die Karte ist derzeit nicht verfügbar. Sie können die Koordinaten weiterhin eingeben.',
      { exact: true }
    )
  ).toBeVisible();
  await page
    .getByRole('group', { name: 'Strecke 1', exact: true })
    .getByLabel('Punkt 2: Längengrad', { exact: true })
    .fill('13.503');
  await page.getByRole('button', { name: 'Änderungen speichern', exact: true }).click();
  await expect(page.getByText('Die Baustelle wurde gespeichert.', { exact: true })).toBeVisible();
  expect(updates).toBe(2);
  expect(saved?.input.locations[0]?.latitude).toBe(Number(primaryLatitude));
  mapUnavailable = false;
  readOnly = true;
  await page.reload();
  await page.getByRole('tab', { name: 'Inhalt', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Baustellenkarte' }).locator('canvas')
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Baustellenkarte' })).toHaveAttribute(
    'aria-busy',
    'false'
  );
  await expect(page.getByRole('group', { name: 'Kartenwerkzeuge', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Form löschen', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Änderungen speichern', exact: true })).toHaveCount(
    0
  );
  await page.screenshot({
    path: test.info().outputPath('construction-site-read-only.png'),
    fullPage: true,
  });
  readOnly = false;
  await page.reload();
  await page.getByRole('tab', { name: 'Inhalt', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Strecke zeichnen', exact: true })).toBeEnabled();
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await page.screenshot({
    path: test.info().outputPath('construction-site-edit-dark.png'),
    fullPage: true,
  });
  await page
    .getByRole('group', { name: 'Strecke 1', exact: true })
    .getByRole('button', { name: 'Form löschen', exact: true })
    .click();
  await page.getByRole('button', { name: 'Änderungen speichern', exact: true }).click();
  await expect(page.getByText('Die Baustelle wurde gespeichert.', { exact: true })).toBeVisible();
  expect(saved?.input.geometry).toBeNull();
  expect(updates).toBe(3);
  await page.reload();
  await page.getByRole('tab', { name: 'Inhalt', exact: true }).click();
  await expect(
    page.getByText(
      'Noch keine Strecke oder Fläche vorhanden. Zeichnen Sie auf der Karte oder erfassen Sie die Koordinaten.',
      { exact: true }
    )
  ).toBeVisible();
  await page.getByRole('link', { name: 'Zur Übersicht', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/content\?.*type=construction-sites/);
  await expect(page.getByRole('heading', { name: 'Baustellen', exact: true })).toBeVisible();
  const tableFrame = page.locator('[data-layout]').filter({ has: page.locator('#cs-search') });
  await expect(tableFrame.getByRole('link', { name: 'Brückenbau', exact: true })).toBeVisible();
  await expect(
    tableFrame.getByRole('link', { name: 'Baustelle anlegen', exact: true })
  ).toBeVisible();
  await expect(tableFrame.getByRole('navigation', { name: 'Baustellenseiten' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bearbeiten', exact: true })).toHaveCount(0);
  await page.screenshot({
    path: test.info().outputPath('construction-site-list-desktop.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(tableFrame).toHaveAttribute('data-layout', 'compact');
  await expect(tableFrame.getByRole('link', { name: 'Brückenbau', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  await page.screenshot({
    path: test.info().outputPath('construction-site-list-mobile.png'),
    fullPage: true,
  });
  const filtered = page.waitForRequest(
    (request) =>
      request.url().includes('/mainserver/construction-sites?') &&
      new URL(request.url()).searchParams.get('search') === 'Brücke'
  );
  await page.getByLabel('Titel suchen').fill('Brücke');
  await filtered;
  await expect(page.getByLabel('Titel suchen')).toHaveValue('Brücke');
  const resized = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.pathname.endsWith('/mainserver/construction-sites') &&
      url.searchParams.get('search') === 'Brücke' &&
      url.searchParams.get('pageSize') === '50'
    );
  });
  await page.getByLabel('Einträge pro Seite').selectOption('50');
  await resized;
  await expect(page.getByLabel('Einträge pro Seite')).toHaveValue('50');
  await expect(tableFrame).toHaveAttribute('data-layout', 'compact');
  await tableFrame.getByRole('link', { name: 'Brückenbau', exact: true }).click();
  await expect(page.locator('#cs-title')).toHaveValue('Brückenbau');
});
