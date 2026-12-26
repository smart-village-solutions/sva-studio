import { expect, test } from '@playwright/test';
import {
  gotoHomeAsAuthenticatedUser,
  mockSharedShellRequests,
  navigateClientSide,
  projectedListItem,
} from './news-plugin.fixtures';

test.use({ storageState: { cookies: [], origins: [] } });

for (const { resource, contentType, dataType, filterLabel, errorText } of [
  {
    resource: 'jobs',
    contentType: 'jobs.job',
    dataType: 'generic_item_job',
    filterLabel: 'Anstellungsart',
    errorText: /Anstellungsarten konnten nicht geladen werden/,
  },
  {
    resource: 'construction-sites',
    contentType: 'construction-sites.construction-site',
    dataType: 'generic_item_construction_site',
    filterLabel: 'Kategorien',
    errorText: /Kategorieauswahl ist derzeit nicht verfügbar/,
  },
] as const) {
  test(`reports a failed ${resource} category lookup at the filter and keeps the list usable`, async ({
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
    await page.route('**/api/v1/mainserver/mutation-capabilities', (route) =>
      route.fulfill({ json: { enabledActions: [] } })
    );
    let categoryReads = 0;
    await page.route(`**/api/v1/mainserver/categories?dataType=${dataType}`, (route) => {
      categoryReads += 1;
      return route.fulfill({ status: 503, json: { error: 'unavailable' } });
    });
    const listQueries: string[] = [];
    await page.route('**/api/v1/iam/contents?**', (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get('type') !== contentType) return route.fallback();
      listQueries.push(url.search);
      return route.fulfill({
        json: {
          data: [projectedListItem(contentType, 'Brückenbau')],
          pagination: { page: 1, pageSize: 25, hasNextPage: false, total: 1 },
        },
      });
    });

    await gotoHomeAsAuthenticatedUser(page);
    await navigateClientSide(page, `/admin/content?type=${contentType}&page=1`);

    await expect(page.getByRole('row', { name: /Brückenbau/ })).toBeVisible();
    await expect.poll(() => categoryReads).toBeGreaterThan(0);
    const categoryFilter = page.getByLabel(filterLabel, { exact: true });
    await expect(categoryFilter).toBeEnabled();
    await expect(categoryFilter).toHaveAccessibleDescription(errorText);

    await page.getByLabel('Titel suchen').fill('Brücke');
    await expect
      .poll(() =>
        listQueries.some((query) => new URLSearchParams(query).get('q') === 'Brücke')
      )
      .toBe(true);
    await expect(page.getByRole('row', { name: /Brückenbau/ })).toBeVisible();
  });
}
