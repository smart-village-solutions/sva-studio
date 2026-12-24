import { expect, test } from '@playwright/test';

import {
  establishServerReadableAuthSession,
  expectAppShellReady,
  registerSharedIamRoutes,
} from './studio-shell.helpers';

if (process.env.SVA_MOCK_AUTH === 'true') test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page, context }) => {
  await page.goto('/');
  await establishServerReadableAuthSession(context, page);
  const isDevSession = (await context.cookies()).some(({ name }) => name === 'sva_dev_auth');
  if (!isDevSession) return;

  await registerSharedIamRoutes(page);
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      json: {
        user: {
          id: 'patterns-editor',
          name: 'Pattern Editor',
          instanceId: 'de-musterhausen',
          assignedModules: ['news'],
          roles: ['editor'],
        },
      },
    })
  );
  await page.route('**/iam/me/permissions?**', (route) =>
    route.fulfill({
      json: { instanceId: 'de-musterhausen', permissions: [] },
    })
  );
});

test('opens Studio patterns from the sidebar, searches and navigates on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expectAppShellReady(page);
  const sidebar = page.getByRole('complementary', { name: 'Seitenleiste' }).getByRole('navigation');
  await sidebar.getByRole('link', { name: 'Studio-Muster', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Studio-Muster', exact: true })).toBeVisible();
  const catalog = page.getByRole('region', { name: 'Komponenten und Muster' });
  await expect(catalog.getByRole('searchbox')).toBeEnabled({ timeout: 20_000 });

  await page.getByRole('link', { name: 'Plugin-Inventur', exact: true }).click();
  await expect(page).toHaveURL(/#plugin-inventur$/);
  const inventory = page.getByRole('region', { name: 'Plugin-Inventur' });
  await expect(inventory.getByRole('heading', { name: 'Wiederholbare Formulargruppen' })).toBeVisible();
  await expect(inventory.getByRole('link', { name: 'Umfragen', exact: true })).toHaveAttribute(
    'href',
    'https://github.com/smart-village-solutions/sva-studio/blob/main/packages/plugin-surveys/src/surveys.question-option-item.parts.tsx'
  );
  await expect(inventory.getByRole('link', { name: 'Inhaltsverlauf' })).toHaveAttribute(
    'href',
    '/ui-patterns?example=history'
  );
  const repeatableFields = inventory.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: 'Wiederholbare Formulargruppen' }),
  });
  await repeatableFields.getByRole('link', { name: 'Beispiel ausprobieren' }).click();
  await expect(page).toHaveURL(/example=repeatable-fields/);
  await expect(page.getByRole('group', { name: 'Link 1', exact: true })).toBeVisible();
  await expect(
    sidebar.getByRole('link', { name: 'Wiederholbare Formulargruppen', exact: true })
  ).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Link 1 nach unten verschieben' }).press('Enter');
  const movedAddress = page
    .getByRole('group', { name: 'Link 2', exact: true })
    .getByRole('textbox', { name: 'Webadresse' });
  await expect(movedAddress).toHaveValue('https://example.org/program');
  await expect(movedAddress).toBeFocused();
  await sidebar.getByRole('link', { name: 'Studio-Muster', exact: true }).click();

  await catalog.getByRole('searchbox').fill('Button');
  await catalog.getByRole('link', { name: 'Buttons und Icons', exact: true }).click();
  await page.getByRole('link', { name: 'Deaktiviert', exact: true }).press('Enter');
  await expect(page).toHaveURL(/example=button&state=disabled/);
  await expect(sidebar.getByRole('link', { name: 'Buttons und Icons', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  );
  const preview = page
    .locator('[aria-label="Vorschau"]')
    .filter({ has: page.getByRole('button', { name: 'Speichern' }) });
  await expect(preview.getByRole('button', { name: 'Speichern' })).toBeDisabled();

  await page.evaluate(() => localStorage.setItem('sva-studio.theme-mode', 'dark'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(preview.getByRole('button', { name: 'Speichern' })).toBeDisabled();
  await page.getByRole('button', { name: 'Navigation öffnen', exact: true }).click();
  await sidebar.getByRole('button', { name: 'Formulare und Auswahl' }).click();
  await sidebar.getByRole('link', { name: 'Einfachauswahl mit Suche' }).click();
  await expect(
    page.getByRole('heading', { name: 'Einfachauswahl mit Suche', exact: true })
  ).toBeVisible();
  await expect(sidebar).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto('/ui-patterns?example=unknown');
  await expect(
    page.getByText('Dieses Beispiel ist nicht verfügbar.', { exact: true })
  ).toBeVisible();
});

test('keeps unsaved input, saves locally and restores the list context and focus', async ({
  page,
}) => {
  await page.goto('/ui-patterns?example=news-draft');
  await expectAppShellReady(page);

  const businessRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (
      /^\/(?:api|admin|plugins)\//.test(path) &&
      !['GET', 'HEAD', 'OPTIONS'].includes(request.method())
    ) {
      businessRequests.push(path);
    }
  });

  const list = page.locator('#ui-patterns-news-list');
  await list.getByRole('searchbox', { name: 'Suchen' }).fill('e');
  await list.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect(list.getByRole('navigation', { name: 'Seitennavigation' })).toContainText('Seite 2');
  const record = list.locator('a[data-pattern-record]:visible').first();
  const changedTitle = `${await record.innerText()} – geändert`;
  await record.click();

  const editor = page.locator('#ui-patterns-news-detail');
  await editor.getByRole('textbox', { name: /^Titel/ }).fill(changedTitle);
  await editor.getByRole('checkbox', { name: 'Speicherfehler simulieren' }).check();
  await editor.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(editor.getByRole('alert')).toContainText('Die Aktion ist fehlgeschlagen.');
  await editor.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(editor.getByRole('heading', { name: changedTitle, exact: true })).toBeVisible();

  await editor.getByRole('link', { name: 'Zurück zur Liste' }).click();
  await expect(list.getByRole('searchbox')).toHaveValue('e');
  await expect(list.getByRole('navigation', { name: 'Seitennavigation' })).toContainText('Seite 2');
  await expect(list.getByRole('link', { name: changedTitle })).toBeFocused();
  expect(businessRequests).toEqual([]);

  await page
    .getByRole('region', { name: 'Einsatz' })
    .getByRole('link', { name: 'Verwaltungstabelle' })
    .click();
  await expect(page.getByRole('heading', { name: 'Verwaltungstabelle' })).toBeVisible();
  await expect(page.locator('[aria-label="Vorschau"] a[data-pattern-record]')).toHaveCount(0);
  await expect(
    page
      .getByRole('region', { name: 'Einsatz' })
      .getByRole('link', { name: 'Einfachauswahl mit Suche' })
  ).toHaveAttribute('href', '/ui-patterns?example=select');
});

test('opens the history preset directly and recovers using its retry action', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/ui-patterns?example=history&state=error');
  await expectAppShellReady(page);
  const presets = page.getByRole('navigation', { name: 'Zustand' });
  const current = presets.locator('[aria-current="page"]');
  await expect(current).toHaveCount(1);
  await expect(current).toHaveText('Fehler');

  const preview = page.locator('[aria-label="Vorschau"]');
  await expect(preview.getByRole('alert')).toBeVisible();
  await preview.getByRole('button', { name: 'Erneut versuchen' }).click();
  const historyRegion = preview.getByRole('region', { name: 'Verlauf' });
  await expect(historyRegion.getByRole('table')).toContainText('Titel aktualisiert');
  await historyRegion.focus();
  await expect(historyRegion).toBeFocused();
  await historyRegion.press('ArrowRight');
  await expect.poll(() => historyRegion.evaluate((region) => region.scrollLeft)).toBeGreaterThan(0);
  await historyRegion.press('ArrowLeft');
  await expect.poll(() => historyRegion.evaluate((region) => region.scrollLeft)).toBe(0);
  await expect(preview.getByRole('alert')).toHaveCount(0);

  await presets.getByRole('link', { name: 'Leer' }).click();
  await expect(current).toHaveCount(1);
  await expect(current).toHaveText('Leer');
  await expect(preview.getByRole('table')).toHaveCount(0);
  await presets.getByRole('link', { name: 'Standard' }).click();
  await expect(preview.getByRole('table')).toContainText('Titel aktualisiert');
});

test('clears field errors on valid input and reports a successful save', async ({ page }) => {
  await page.goto('/ui-patterns?example=input&state=error');
  const preview = page.locator('[aria-label="Vorschau"]');
  const title = preview.getByRole('textbox', { name: 'Titel' });
  await expect(title).toHaveAttribute('aria-invalid', 'true');
  await expect(title).toHaveAccessibleDescription(/Bitte einen Titel eingeben/);
  await title.fill('Sommerprogramm');
  await preview.getByRole('button', { name: 'Speichern' }).click();
  await expect(preview.getByRole('status')).toContainText('Änderungen gespeichert.');
  await expect(preview.getByText('Bitte einen Titel eingeben.')).toHaveCount(0);

  await page.goto('/ui-patterns?example=select&state=error');
  const searchable = preview.getByRole('button', { name: 'Rubrik' });
  await expect(searchable).toHaveAccessibleDescription('Bitte eine Rubrik auswählen.');
  const native = preview.getByRole('combobox', { name: 'Einfachauswahl mit Suche' });
  await expect(native).toHaveAccessibleDescription('Bitte eine Rubrik auswählen.');
  await native.selectOption('1');
  await expect(preview.getByText('Bitte eine Rubrik auswählen.')).toHaveCount(0);
});
