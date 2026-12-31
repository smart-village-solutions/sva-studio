import { expect, test } from '@playwright/test';

import {
  authenticatedUser,
  gotoHomeAsAuthenticatedUser,
  mockSharedShellRequests,
  navigateClientSide,
  permissionPayload,
} from './news-plugin.fixtures';

test.use({ storageState: { cookies: [], origins: [] } });

test('manages the tour lifecycle with the selected author', async ({ page }) => {
  test.setTimeout(75_000);
  await mockSharedShellRequests(page);
  await page.route('**/api/v1/mainserver/mutation-capabilities', (route) =>
    route.fulfill({ json: { data: { enabledActions: ['tours.update', 'tours.delete'] } } })
  );
  let personalTour = false;
  await page.route('**/api/v1/iam/contents/42?contentType=tours.tour', (route) =>
    route.fulfill({ json: { data: { credentialSource: personalTour ? 'user' : 'organization' } } })
  );
  await page.route('**/api/v1/iam/contents/44?contentType=tours.tour', (route) =>
    route.fulfill({ status: 404, json: { error: 'not_found' } })
  );
  let activeOrganizationId = 'org-1';
  await page.route('**/api/v1/iam/me/context', (route) => {
    if (route.request().method() === 'PUT') {
      activeOrganizationId = route.request().postDataJSON().organizationId;
    }
    return route.fulfill({
      json: {
        data: {
          activeOrganizationId,
          personalMainserverReadiness: 'ready',
          organizations: ['Stadtredaktion', 'Tourismus'].map((displayName, index) => ({
            organizationId: `org-${index + 1}`,
            organizationKey: displayName.toLowerCase(),
            displayName,
            organizationType: 'municipality',
            contentAuthorPolicy: index === 0 ? 'org_or_personal' : 'org_only',
            isActive: true,
            isDefaultContext: index === 0,
            mainserverReadiness: 'ready',
          })),
        },
      },
    });
  });
  await page.route('**/api/v1/iam/contents/42/history?contentType=tours.tour', (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id: 'tour-history-1',
            contentId: '42',
            action: 'updated',
            actor: 'Stadtredaktion',
            changedFields: ['name'],
            createdAt: '2026-04-13T12:00:00.000Z',
            summary: 'Testeintrag der Tourenhistorie',
          },
        ],
      },
    })
  );
  await page.route('**/api/v1/mainserver/categories?dataType=tour', (route) =>
    route.fulfill({
      json: {
        data: ['Freizeit', 'Natur', 'Kultur', 'Sport', 'Geschichte', 'Wandern'].map(
          (name, index) => ({
            id: String(index + 7),
            name,
          })
        ),
      },
    })
  );
  await page.route('**/api/v1/iam/media?**', (route) =>
    route.fulfill({
      json: {
        data: ['Tourbild', 'Stationsbild', 'Markt', 'Wald', 'Fluss', 'Platz'].map((name) => ({
          id: name,
          fileName: `${name}.jpg`,
          previewUrl: `https://media.example.test/${name}.jpg`,
          visibility: 'public',
          mimeType: 'image/jpeg',
          uploadStatus: 'processed',
          processingStatus: 'ready',
        })),
      },
    })
  );
  await page.route('**/api/v1/mainserver/poi?**', (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('selection') !== 'station') return route.fallback();
    const matchesSearch = url.searchParams.get('search') === 'Hafen';
    const firstSearchPage = matchesSearch && url.searchParams.get('page') === '1';
    return route.fulfill({
      json: {
        data:
          url.searchParams.get('ids') === '501'
            ? [{ id: '501', name: 'Fähranleger' }]
            : matchesSearch && !firstSearchPage
              ? [{ id: '18', name: 'Alter Hafen' }]
              : [],
        pagination: { hasNextPage: firstSearchPage },
      },
    });
  });
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      json: {
        user: {
          ...authenticatedUser.user,
          assignedModules: ['tours'],
          permissionActions: [
            'tours.read',
            'tours.create',
            'tours.update',
            'tours.delete',
            'content.publish',
            'content.changeStatus',
          ],
        },
      },
    })
  );
  await page.route('**/iam/me/permissions?**', (route) =>
    route.fulfill({
      json: {
        ...permissionPayload,
        permissions: [
          { action: 'tours.read', resourceType: 'tours' },
          { action: 'tours.create', resourceType: 'tours' },
          { action: 'tours.update', resourceType: 'tours' },
          { action: 'tours.delete', resourceType: 'tours' },
          { action: 'content.publish', resourceType: 'content' },
          { action: 'content.changeStatus', resourceType: 'content' },
        ],
      },
    })
  );
  const tour = {
    id: '42',
    name: 'Rund um den See',
    active: false,
    visible: true,
    lengthKm: 4,
    categories: [{ id: '7', name: 'Freizeit' }],
    dataProvider: { id: '1', name: 'Stadtredaktion' },
  };
  const harbor = {
    id: '18',
    name: 'Hafen',
    description: 'Am Wasser',
    geoLocation: null,
    pointOfInterestId: '501',
  };
  const viewpoint = { id: '10', name: 'Aussichtspunkt', description: null, geoLocation: null };
  const address = {
    id: '66',
    street: 'Uferweg 1',
    addition: null,
    zip: '14467',
    city: 'Potsdam',
    kind: 'start',
    geoLocation: null,
  };
  let editable = {
    ...tour,
    revision: 'revision-1',
    description: '<p>Bestehende Beschreibung</p>',
    categories: [
      { id: '7', name: 'Freizeit', active: true, editable: true },
      { id: '80', name: 'Historische Kategorie', active: false, editable: false },
    ],
    addresses: [address],
    contact: { firstName: 'Alex', lastName: null, email: null, phone: null, fax: null },
    operatingCompany: { name: 'Stadtredaktion' },
    tourImage: null,
    geometryTourData: [
      { latitude: 52, longitude: 13 },
      { latitude: 52.5, longitude: 13.3 },
    ],
    tourStops: [harbor, viewpoint],
  };
  const updates: unknown[] = [];
  const visibilityChanges: boolean[] = [];
  let detailBinding = 'v1.tour-context';
  let deleted = false;
  let sharingAppearsDuringDelete = false;
  let sharedDeleteRequests = 0;
  const writes: unknown[] = [];
  let releaseSave!: () => void;
  const deferredSave = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  let releaseDelete!: () => void;
  const deferredDelete = new Promise<void>((resolve) => {
    releaseDelete = resolve;
  });
  await page.route('**/api/v1/iam/contents?**', (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('type') !== 'tours.tour') return route.fallback();
    const currentPage = Number(params.get('page') ?? '1');
    const pageSize = Number(params.get('pageSize') ?? '25');
    const entry = currentPage === 1 ? { ...tour, id: '43', name: 'Stadtrundgang' } : tour;
    return route.fulfill({
      json: {
        data: [
          {
            id: entry.id,
            title: entry.name,
            contentType: 'tours.tour',
            instanceId: authenticatedUser.user.instanceId,
            ownerDisplayName: entry.dataProvider.name,
            author: entry.dataProvider.name,
            authorDisplayMode: 'organization',
            createdAt: '2026-04-13T12:00:00Z',
            updatedAt: '2026-04-13T12:00:00Z',
            status: entry.visible ? 'published' : 'draft',
            validationState: 'valid',
            historyRef: `mainserver:tours:${entry.id}`,
            payload: {
              active: entry.active,
              categoryNames: entry.categories.map(({ name }) => name),
            },
          },
        ],
        pagination: { page: currentPage, pageSize, total: pageSize + 1 },
      },
    });
  });
  await page.route('**/api/v1/mainserver/tours**', async (route) => {
    const url = new URL(route.request().url());
    const principal = route.request().headers()['x-sva-acting-principal-type'];
    if (route.request().method() === 'POST') {
      writes.push({
        principal: route.request().headers()['x-sva-acting-principal-type'],
        data: route.request().postDataJSON(),
      });
      if (writes.length === 2) await deferredSave;
      return route.fulfill({ status: 201, json: { data: { id: '44', visible: false } } });
    }
    if (url.pathname.endsWith('/44/editor'))
      return route.fulfill({ status: 403, json: { error: 'forbidden' } });
    if (url.pathname.endsWith('/44/deletion-impact'))
      return route.fulfill({
        json: { data: { otherTours: [], hasSharedStops: false } },
      });
    if (url.pathname.endsWith('/44') && route.request().method() === 'DELETE') {
      expect(route.request().headers()['x-sva-context-binding']).toBe(detailBinding);
      expect(principal).toBe(deleted ? 'organization' : 'user');
      if (deleted) await deferredDelete;
      deleted = true;
      return route.fulfill({ json: { data: { id: '44' } } });
    }
    if (url.pathname.endsWith('/44'))
      return route.fulfill({
        headers: { 'X-SVA-Context-Binding': detailBinding },
        json: {
          data: {
            ...tour,
            id: '44',
            name: 'Neuer Rundweg',
            visible: false,
            geometryTourData: [],
            tourStops: [viewpoint],
          },
        },
      });
    if (url.pathname.endsWith('/42/editor'))
      return route.fulfill({
        headers: { 'X-SVA-Context-Binding': detailBinding },
        json: {
          data:
            activeOrganizationId === 'org-2'
              ? { ...editable, name: 'Tourismus-Rundweg' }
              : editable,
        },
      });
    if (url.pathname.endsWith('/42/deletion-impact')) {
      const shared = !sharingAppearsDuringDelete || sharedDeleteRequests > 0;
      return route.fulfill({
        json: {
          data: {
            otherTours: shared ? [{ id: '43', name: 'Stadtrundgang' }] : [],
            hasSharedStops: shared,
          },
        },
      });
    }
    if (url.pathname.endsWith('/42/visibility')) {
      expect(principal).toBe('user');
      const { visible } = route.request().postDataJSON();
      expect(route.request().headers()['x-sva-context-binding']).toBe(detailBinding);
      visibilityChanges.push(visible);
      editable = { ...editable, visible };
      return route.fulfill({ json: { data: editable } });
    }
    if (url.pathname.endsWith('/42')) {
      if (route.request().method() === 'DELETE') {
        expect(principal).toBe('user');
        expect(route.request().headers()['x-sva-context-binding']).toBe(detailBinding);
        sharedDeleteRequests += 1;
        return route.fulfill({ status: 409, json: { error: 'tour_delete_shared_stops' } });
      }
      if (route.request().method() === 'PATCH') {
        const body = route.request().postDataJSON();
        updates.push({
          principal: route.request().headers()['x-sva-acting-principal-type'],
          binding: route.request().headers()['x-sva-context-binding'],
          body,
        });
        editable = {
          ...editable,
          revision: 'revision-2',
          geometryTourData: body.patch.geometryTourData,
          tourStops: [viewpoint, harbor],
          addresses: [{ ...address, ...body.patch.addresses[0] }],
          contact: { ...editable.contact, ...body.patch.contact },
        };
      }
      return route.fulfill({
        headers: { 'X-SVA-Context-Binding': detailBinding },
        json: { data: editable },
      });
    }
    return route.fallback();
  });

  await gotoHomeAsAuthenticatedUser(page);
  await navigateClientSide(page, '/plugins/tours');
  await expect(page).toHaveURL(/\/admin\/tours(?:\?|$)/);
  await expect(page.getByRole('link', { name: 'Stadtrundgang' })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/tours\?.*page=2/);
  await page.getByRole('link', { name: 'Rund um den See' }).click();
  await expect(page.getByRole('heading', { name: 'Rund um den See' })).toBeVisible();
  const basisTab = page.getByRole('tab', { name: 'Basis', exact: true });
  const routeTab = page.getByRole('tab', { name: 'Route und Ort', exact: true });
  const stopsTab = page.getByRole('tab', { name: 'Stationen', exact: true });
  const mediaTab = page.getByRole('tab', { name: 'Medien', exact: true });
  const tourName = page.getByRole('textbox', { name: 'Name', exact: true });
  await expect(basisTab).toHaveAttribute('aria-selected', 'true');
  await expect(tourName).toHaveValue('Rund um den See');
  await expect(mediaTab).toBeVisible();
  await page.getByRole('tab', { name: 'Historie', exact: true }).click();
  const actingPrincipal = page.getByRole('combobox', { name: 'Handeln als', exact: true });
  await expect(actingPrincipal).toBeVisible();
  await expect(actingPrincipal).toHaveValue('organization');
  await expect(actingPrincipal).toHaveAccessibleDescription(
    'Wählen Sie, in wessen Namen Sie arbeiten.'
  );
  await expect(page.getByRole('table', { name: 'Historie' })).toContainText(
    'Testeintrag der Tourenhistorie'
  );

  const saveChanges = page
    .getByRole('button', { name: 'Änderungen speichern', exact: true })
    .first();
  await stopsTab.click();
  await expect(
    page
      .getByRole('group', { name: 'Station 1' })
      .getByRole('button', { name: 'Verknüpfter Ort', exact: true })
  ).toHaveAccessibleDescription('Fähranleger');
  await expect(saveChanges).toBeDisabled();
  await basisTab.click();
  await expect(page.getByText('Historische Kategorie', { exact: true })).toBeVisible();
  await page.locator('#tour-category').click();
  const categorySearch = page.getByRole('textbox', { name: 'Kategorie suchen …' });
  await categorySearch.fill('Natur');
  await expect(page.getByRole('checkbox', { name: 'Natur', exact: true })).toBeVisible();
  await expect(saveChanges).toBeDisabled();
  await categorySearch.press('Escape');
  const desktopViewport = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: desktopViewport.height });
  const mobileTabs = page.getByRole('combobox', { name: 'Tourenbereiche' });
  await mobileTabs.selectOption('route');
  await expect(page.getByRole('textbox', { name: 'Routenpunkte' })).toBeVisible();
  await expect(saveChanges).toBeDisabled();
  await page.setViewportSize(desktopViewport);
  await expect(page.getByText('Veröffentlicht', { exact: true })).toBeVisible();
  const organizationSelect = page.getByRole('combobox', {
    name: 'Aktive Organisation',
    exact: true,
  });
  const switchOrganization = async (id: string) => {
    if (!(await organizationSelect.isVisible())) {
      await page.getByRole('button', { name: /Editor One|EO/ }).click();
    }
    await organizationSelect.selectOption(id);
  };
  await switchOrganization('org-2');
  await expect(tourName).toHaveValue('Tourismus-Rundweg');
  await expect(page.getByRole('textbox', { name: 'Handeln als', exact: true })).toHaveValue(
    'Tourismus'
  );
  await expect(actingPrincipal).toHaveCount(0);
  await tourName.fill('Ungespeicherter Testname');
  await switchOrganization('org-1');
  const leavePrompt = page.getByRole('alertdialog', { name: 'Ungespeicherte Eingaben verwerfen?' });
  await leavePrompt.getByRole('button', { name: 'Verwerfen und verlassen' }).click();
  await expect(tourName).toHaveValue('Rund um den See');
  expect(updates).toHaveLength(0);

  await page.getByRole('link', { name: 'Zurück zur Liste' }).click();
  await expect(page).toHaveURL(/\/admin\/tours\?.*page=2/);
  await expect(page.getByRole('link', { name: 'Rund um den See' })).toBeVisible();
  await page.getByRole('link', { name: 'Tour anlegen' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Neuer Rundweg');
  await page.getByRole('link', { name: 'Zurück zur Liste' }).click();
  await expect(leavePrompt).toBeVisible();
  await leavePrompt.getByRole('button', { name: 'Weiterbearbeiten' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Neuer Rundweg');
  expect(writes).toHaveLength(0);
  await page.getByLabel('Länge', { exact: true }).fill('4');
  await expect(page.locator('#tour-principal')).toHaveValue('organization');
  await page.locator('#tour-principal').selectOption('user');
  await page.getByRole('button', { name: 'Kategorien', exact: true }).click();
  await page.getByRole('combobox', { name: 'Kategorie suchen …' }).fill('Freizeit');
  await page.getByRole('option', { name: 'Freizeit', exact: true }).click();
  await page.getByRole('button', { name: 'Aus Medienbibliothek wählen', exact: true }).click();
  await page.getByRole('button', { name: 'Bild aus der Mediathek auswählen', exact: true }).click();
  await page.getByRole('combobox', { name: 'Bild suchen …' }).fill('Tourbild');
  await page.getByRole('option', { name: 'Tourbild.jpg', exact: true }).click();
  await page.getByRole('button', { name: 'Station hinzufügen', exact: true }).click();
  const newStation = page.getByRole('group', { name: 'Station 1', exact: true });
  await newStation.getByLabel('Name', { exact: true }).fill('Hafen');
  await newStation
    .getByRole('button', { name: 'Aus Medienbibliothek wählen', exact: true })
    .click();
  await newStation
    .getByRole('button', { name: 'Bild aus der Mediathek auswählen', exact: true })
    .click();
  await page.getByRole('combobox', { name: 'Bild suchen …' }).fill('Stationsbild');
  await page.getByRole('option', { name: 'Stationsbild.jpg', exact: true }).click();
  await newStation.getByRole('button', { name: 'Verknüpfter Ort', exact: true }).click();
  await page.getByRole('combobox', { name: 'Ort suchen …' }).fill('Hafen');
  await page.getByRole('option', { name: 'Weitere Orte laden', exact: true }).click();
  await newStation.getByRole('button', { name: 'Verknüpfter Ort', exact: true }).click();
  await page.getByRole('option', { name: 'Alter Hafen', exact: true }).click();
  await expect(
    newStation.getByRole('button', { name: 'Verknüpfter Ort', exact: true })
  ).toHaveAccessibleDescription('Alter Hafen');
  const routeFile = page.getByLabel('Tourverlauf aus GPX oder KML laden', { exact: true });
  const applyRoute = page.getByRole('button', { name: 'Verlauf übernehmen', exact: true });
  await routeFile.setInputFiles({
    name: 'tour.gpx',
    mimeType: 'application/gpx+xml',
    buffer: Buffer.from(
      '<gpx><rte><rtept lat="52" lon="13"/><rtept lat="53" lon="14"/></rte></gpx>'
    ),
  });
  await expect(page.getByRole('textbox', { name: 'Routenpunkte', exact: true })).toHaveValue('');
  await applyRoute.click();
  const deniedEditor = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.endsWith('/44/editor') && response.status() === 403
  );
  await page.getByRole('button', { name: 'Als Entwurf speichern', exact: true }).first().click();
  await deniedEditor;
  await expect(page).toHaveURL(/\/admin\/tours\/44/);
  await expect(leavePrompt).toHaveCount(0);
  await expect(page.getByText('Unveröffentlicht', { exact: true })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Aussichtspunkt' })).toBeVisible();
  await expect(basisTab).toHaveCount(0);
  expect(writes).toEqual([
    {
      principal: 'user',
      data: {
        name: 'Neuer Rundweg',
        lengthKm: 4,
        visible: false,
        categories: [{ id: '7' }],
        geometryTourData: [
          { latitude: 52, longitude: 13 },
          { latitude: 53, longitude: 14 },
        ],
        mediaContents: [
          { contentType: 'image', sourceUrl: { url: 'https://media.example.test/Tourbild.jpg' } },
        ],
        tourStops: [
          {
            name: 'Hafen',
            pointOfInterestId: '18',
            stopImage: {
              contentType: 'image',
              sourceUrl: { url: 'https://media.example.test/Stationsbild.jpg' },
            },
          },
        ],
      },
    },
  ]);

  await page.getByRole('link', { name: 'Zurück zur Liste' }).click();
  await page.getByRole('link', { name: 'Tour anlegen' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Zweite Tour');
  await page.getByLabel('Länge', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Als Entwurf speichern', exact: true }).first().click();
  await expect.poll(() => writes.length).toBe(2);
  await page.getByRole('link', { name: 'Zurück zur Liste' }).click();
  await leavePrompt.getByRole('button', { name: 'Verwerfen und verlassen' }).click();
  await expect(page).toHaveURL(/\/admin\/tours(?:\?|$)/);
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/v1/mainserver/tours') && response.request().method() === 'POST'
  );
  releaseSave();
  expect(await (await saved).finished()).toBeNull();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  );
  await expect(page).toHaveURL(/\/admin\/tours(?:\?|$)/);
  expect(writes).toHaveLength(2);

  await navigateClientSide(page, '/admin/tours/42');
  const personalRead = (path: string) =>
    page.waitForRequest(
      (request) =>
        new URL(request.url()).pathname === `/api/v1/mainserver/tours/${path}` &&
        request.method() === 'GET' &&
        request.headers()['x-sva-acting-principal-type'] === 'user'
    );
  const reads = Promise.all([personalRead('42'), personalRead('42/editor')]);
  await actingPrincipal.selectOption('user');
  await reads;
  await routeTab.click();
  const routePoints = page.getByRole('textbox', { name: 'Routenpunkte', exact: true });
  await routeFile.setInputFiles({
    name: 'tour.kml',
    mimeType: 'application/vnd.google-earth.kml+xml',
    buffer: Buffer.from(
      '<kml><Placemark><LineString><coordinates>13,52 14,53</coordinates></LineString></Placemark></kml>'
    ),
  });
  await expect(page.getByRole('status').filter({ hasText: 'tour.kml' })).toContainText(
    '2 Routenpunkte'
  );
  await expect(routePoints).toHaveValue('52 13\n52.5 13.3');
  await expect(saveChanges).toBeDisabled();
  await applyRoute.click();
  await expect(routePoints).toBeFocused();
  await expect(routePoints).toHaveValue('52 13\n53 14');
  await expect(actingPrincipal).toBeDisabled();
  await stopsTab.click();
  const firstStop = page.getByRole('group', { name: 'Station 1' });
  await expect(firstStop.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Hafen');
  await firstStop.getByRole('button', { name: 'Station entfernen' }).click();
  const removeConfirmation = page.getByRole('alertdialog', { name: 'Station entfernen?' });
  await expect(removeConfirmation).toBeVisible();
  await removeConfirmation.getByRole('button', { name: 'Abbrechen' }).click();
  await firstStop.getByRole('button', { name: 'Nach unten' }).press('Enter');
  await routeTab.click();
  await page.locator('#address-0-street').fill('Uferweg 2');
  await basisTab.click();
  await page.locator('#tour-email').fill('tour@example.org');
  await tourName.fill('');
  await routeTab.click();
  await saveChanges.click();
  await expect(basisTab).toHaveAttribute('aria-selected', 'true');
  await expect(tourName).toBeFocused();
  expect(updates).toHaveLength(0);
  await tourName.fill('Rund um den See');
  await routeTab.click();
  await expect(routePoints).toHaveValue('52 13\n53 14');
  await saveChanges.click();
  await expect(page.getByRole('status').filter({ hasText: 'Tour gespeichert' })).toBeVisible();
  expect(updates).toEqual([
    {
      principal: 'user',
      binding: 'v1.tour-context',
      body: {
        expectedRevision: 'revision-1',
        patch: {
          geometryTourData: [
            { latitude: 52, longitude: 13 },
            { latitude: 53, longitude: 14 },
          ],
          tourStops: [{ id: '10' }, { id: '18' }],
          addresses: [{ id: '66', street: 'Uferweg 2' }],
          contact: { email: 'tour@example.org' },
        },
      },
    },
  ]);
  personalTour = true;
  await page.reload();
  await expect(actingPrincipal).toHaveValue('user');
  await expect(page.getByText('Veröffentlicht', { exact: true })).toBeVisible();
  await routeTab.click();
  await expect(routePoints).toHaveValue('52 13\n53 14');
  await expect(page.locator('#address-0-street')).toHaveValue('Uferweg 2');
  await stopsTab.click();
  await expect(firstStop.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue(
    'Aussichtspunkt'
  );
  await expect(
    page
      .getByRole('group', { name: 'Station 2' })
      .getByRole('textbox', { name: 'Name', exact: true })
  ).toHaveValue('Hafen');
  await basisTab.click();
  await expect(page.locator('#tour-email')).toHaveValue('tour@example.org');
  await expect(page.locator('#tour-firstName')).toHaveValue('Alex');

  await page.getByRole('button', { name: 'Zurückziehen', exact: true }).first().click();
  await expect(page.getByText('Unveröffentlicht', { exact: true })).toBeVisible();
  detailBinding = 'v1.updated-tour-context';
  await page.getByRole('button', { name: 'Veröffentlichen', exact: true }).first().click();
  await expect(page.getByText('Veröffentlicht', { exact: true })).toBeVisible();
  expect(visibilityChanges).toEqual([false, true]);

  await page.getByRole('button', { name: 'Tour löschen', exact: true }).first().click();
  const deleteConfirmation = page.getByRole('alertdialog', { name: 'Tour endgültig löschen?' });
  await expect(deleteConfirmation).toBeVisible();
  expect(deleted).toBe(false);
  await deleteConfirmation.getByRole('button', { name: 'Tour löschen', exact: true }).click();
  const sharedWarning = page.getByRole('alertdialog', {
    name: 'Gemeinsam genutzte Stationen',
  });
  await expect(sharedWarning.getByRole('link', { name: 'Stadtrundgang' })).toHaveAttribute(
    'href',
    '/admin/tours/43'
  );
  await expect(
    sharedWarning.getByRole('button', { name: 'Tour löschen', exact: true })
  ).toBeDisabled();
  await sharedWarning.getByRole('button', { name: 'Abbrechen' }).click();
  expect(sharedDeleteRequests).toBe(0);
  sharingAppearsDuringDelete = true;
  await page.getByRole('button', { name: 'Tour löschen', exact: true }).first().click();
  await deleteConfirmation.getByRole('button', { name: 'Tour löschen', exact: true }).click();
  await expect(sharedWarning.getByRole('status')).toHaveText('Gemeinsam genutzte Stationen');
  await expect(sharedWarning.getByRole('link', { name: 'Stadtrundgang' })).toBeVisible();
  await expect(
    sharedWarning.getByRole('button', { name: 'Tour löschen', exact: true })
  ).toBeDisabled();
  await sharedWarning.getByRole('button', { name: 'Abbrechen' }).click();
  expect(sharedDeleteRequests).toBe(1);
  await navigateClientSide(page, '/admin/tours/44');
  await actingPrincipal.selectOption('user');
  await page.getByRole('button', { name: 'Tour löschen', exact: true }).first().click();
  await deleteConfirmation.getByRole('button', { name: 'Tour löschen', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/tours(?:\?|$)/);
  expect(deleted).toBe(true);

  await navigateClientSide(page, '/admin/tours/42');
  await navigateClientSide(page, '/admin/tours/44');
  await page.getByRole('button', { name: 'Tour löschen', exact: true }).first().click();
  const isTourDelete = (request: { url(): string; method(): string }) =>
    request.url().endsWith('/api/v1/mainserver/tours/44') && request.method() === 'DELETE';
  const deleteRequest = page.waitForRequest(isTourDelete);
  await deleteConfirmation.getByRole('button', { name: 'Tour löschen', exact: true }).click();
  await deleteRequest;
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Rund um den See' })).toBeVisible();
  const deleteResponse = page.waitForResponse((response) => isTourDelete(response.request()));
  releaseDelete();
  expect(await (await deleteResponse).finished()).toBeNull();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  );
  await expect(page).toHaveURL(/\/admin\/tours\/42(?:\?|$)/);
});
