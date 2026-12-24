import { expect, test } from '@playwright/test';

import { registerAccountAdminAuthRoute } from './account-admin-ui.helpers';
import {
  gotoHomeAsAuthenticatedUser,
  navigateClientSide,
  registerSharedIamRoutes,
} from './studio-shell.helpers';

test.beforeEach(async ({ page }) => {
  await registerSharedIamRoutes(page);
});

test('role create page opens and submits successfully', async ({ page }) => {
  test.slow();

  let createdPayload: Record<string, unknown> | undefined;
  const roles = [
    {
      id: 'role-1',
      roleKey: 'editor',
      roleName: 'editor',
      externalRoleName: 'editor',
      managedBy: 'studio',
      description: 'Editorial role',
      isSystemRole: false,
      roleLevel: 20,
      memberCount: 3,
      syncState: 'synced',
      permissions: [{ id: 'perm-1', permissionKey: 'content.updatePayload', description: null }],
    },
  ];

  await registerAccountAdminAuthRoute(page);
  await page.route('**/api/v1/iam/keycloak-roles', (route) =>
    route.fulfill({ json: { data: [] } })
  );
  await page.route('**/api/v1/iam/permissions', (route) =>
    route.fulfill({ json: { data: [] } })
  );
  await page.route('**/api/v1/iam/users?**', (route) =>
    route.fulfill({ json: { data: [], pagination: { page: 1, pageSize: 100, total: 0 } } })
  );

  await page.route('**/api/v1/iam/roles', async (route) => {
    const method = route.request().method();

    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: roles,
        }),
      });
      return;
    }

    createdPayload = route.request().postDataJSON() as Record<string, unknown>;

    roles.push({
      id: 'role-new',
      roleKey: 'team_lead',
      roleName: 'team_lead',
      externalRoleName: 'team_lead',
      managedBy: 'studio',
      description: 'Team lead',
      isSystemRole: false,
      roleLevel: 0,
      memberCount: 0,
      syncState: 'pending',
      permissions: [],
    });

    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id: 'role-new',
          roleKey: 'team_lead',
          roleName: 'team_lead',
          externalRoleName: 'team_lead',
          managedBy: 'studio',
          description: 'Team lead',
          isSystemRole: false,
          roleLevel: 0,
          memberCount: 0,
          syncState: 'pending',
          permissions: [],
        },
      }),
    });
  });

  await gotoHomeAsAuthenticatedUser(page, 'Admin One');
  await navigateClientSide(page, '/admin/roles');

  await expect(page.getByRole('heading', { name: 'Rollenverwaltung' })).toBeVisible({
    timeout: 10000,
  });

  await page.getByRole('link', { name: 'Rolle anlegen' }).click();

  await expect(page).toHaveURL(/\/admin\/roles\/new$/);
  await expect(page.getByRole('heading', { name: 'Neue Rolle erstellen' })).toBeVisible();

  await page.getByLabel('Anzeigename').fill('Team Lead');
  await page.getByLabel('Beschreibung').fill('Verantwortlich für Teamkoordination');
  await expect(page.getByLabel('Technischer Rollenschlüssel')).toHaveCount(0);
  await expect(page.getByLabel('Rollenlevel')).toHaveCount(0);
  await page.getByRole('button', { name: 'Rolle anlegen' }).click();

  const result = page.getByRole('status').filter({ hasText: 'Gespeichert' });
  await expect(result).toBeFocused();
  await expect(page).toHaveURL(/\/admin\/roles\/new$/);
  await result.getByRole('link', { name: 'Details öffnen' }).click();
  await expect(page).toHaveURL(/\/admin\/roles\/role-new\?tab=general$/);
  expect(createdPayload).toMatchObject({
    displayName: 'Team Lead',
    description: 'Verantwortlich für Teamkoordination',
    permissionIds: [],
  });
  expect(createdPayload).not.toHaveProperty('roleName');
  expect(createdPayload).not.toHaveProperty('roleLevel');
  await expect(page.getByText('Technischer Rollenschlüssel')).toHaveCount(0);
  await page.getByRole('button', { name: 'Technische Details anzeigen' }).click();
  await expect(page.getByText('Technischer Rollenschlüssel')).toBeVisible();
});

test('tenant role list hides the root-only instance_registry_admin role', async ({ page }) => {
  await registerAccountAdminAuthRoute(page);

  await page.route('**/api/v1/iam/roles', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: 'role-root',
            roleKey: 'instance_registry_admin',
            roleName: 'instance_registry_admin',
            externalRoleName: 'instance_registry_admin',
            managedBy: 'studio',
            description: 'Legacy root role in tenant',
            isSystemRole: true,
            roleLevel: 90,
            memberCount: 1,
            syncState: 'synced',
            permissions: [],
          },
          {
            id: 'role-editor',
            roleKey: 'editor',
            roleName: 'editor',
            externalRoleName: 'editor',
            managedBy: 'studio',
            description: 'Editorial role',
            isSystemRole: false,
            roleLevel: 20,
            memberCount: 3,
            syncState: 'synced',
            permissions: [],
          },
        ],
      }),
    });
  });

  await gotoHomeAsAuthenticatedUser(page, 'Admin One');
  await navigateClientSide(page, '/admin/roles');

  await expect(page.getByRole('heading', { name: 'Rollenverwaltung' })).toBeVisible({
    timeout: 10000,
  });
  await expect(page.getByRole('table')).toContainText('editor');
  await expect(page.getByRole('table')).not.toContainText('instance_registry_admin');
});
