import { expect, test } from '@playwright/test';
import {
  compileEmailVerificationTemplate,
  DEFAULT_ACCOUNT_INVITATION_TEMPLATE,
  DEFAULT_EMAIL_VERIFICATION_TEMPLATE,
  type InstanceAuditRun,
  type MailTemplateView,
} from '@sva/core';

import {
  adminAuthPayload,
  configureRootAccountAdminTest,
  gotoHomeAsAuthenticatedUser,
  navigateClientSide,
  registerAccountAdminAuthRoute,
  registerInstanceListRoutes,
} from './account-admin-ui.helpers';

configureRootAccountAdminTest(test);

test('tenant admin mutations fail closed in the browser when the admin client contract is missing', async ({ page }) => {
  const registryAdminAuthPayload = { user: { ...adminAuthPayload.user, roles: ['system_admin', 'instance_registry_admin'] } };
  await registerAccountAdminAuthRoute(page, registryAdminAuthPayload);
  await registerInstanceListRoutes(page, []);
  await page.route('**/api/v1/iam/instances/demo/plugin-readiness', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { data: [] } }) : route.fallback()
  );
  const audit: InstanceAuditRun = {
    generatedAt: '2026-04-12T10:00:00.000Z',
    includeOnlyActive: false,
    targetInstanceIds: ['demo'],
    overallStatus: 'pass',
    summary: { totalInstances: 1, passCount: 1, failCount: 0, warnCount: 0, skipCount: 0 },
    checks: [],
    instances: [
      {
        instanceId: 'demo',
        displayName: 'Demo',
        status: 'requested',
        primaryHostname: 'demo.studio.example.org',
        overallStatus: 'pass',
        checks: [],
      },
    ],
  };
  await page.route('**/api/v1/iam/instances/demo/audit', (route) =>
    route.fulfill({ json: { data: audit } })
  );
  await page.route('**/api/v1/iam/instances/demo/bus-api-keys', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { data: [] } }) : route.fallback()
  );
  const verificationTemplate: MailTemplateView = {
    stored: {
      instanceId: 'demo',
      kind: 'verification',
      revision: 0,
      template: null,
      syncStatus: 'unreviewed',
      confirmedRealm: null,
      confirmedTexts: null,
    },
    source: 'sva_default',
    template: DEFAULT_EMAIL_VERIFICATION_TEMPLATE,
    studioTexts: compileEmailVerificationTemplate(DEFAULT_EMAIL_VERIFICATION_TEMPLATE),
    keycloakTexts: null,
    status: 'unreviewed',
    realm: 'demo',
    tenantName: 'Demo',
    tenantHomepageUrl: 'https://demo.studio.example.org',
    canAdopt: false,
  };
  await page.route('**/api/v1/iam/instances/demo/keycloak/mail-templates/verification', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { data: verificationTemplate } })
      : route.fallback()
  );
  await page.route('**/api/v1/iam/organizations?**', (route) =>
    route.fulfill({ json: { data: [], pagination: { page: 1, pageSize: 100, total: 0 } } })
  );
  await page.route('**/api/v1/iam/users/account-2/keycloak-roles', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { data: { userRef: 'account-2', mappingStatus: 'mapped', roles: [] } } })
      : route.fallback()
  );
  await page.route('**/api/v1/iam/instances/demo', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { instanceId: 'demo', displayName: 'Demo', status: 'requested', parentDomain: 'studio.example.org', primaryHostname: 'demo.studio.example.org', realmMode: 'existing', authRealm: 'demo', authClientId: 'sva-studio', authClientSecretConfigured: true, tenantAdminClient: { clientId: 'sva-studio-admin', secretConfigured: true }, hostnames: [], effectiveAccountInvitationTemplate: { ...DEFAULT_ACCOUNT_INVITATION_TEMPLATE, revision: 0 }, accountInvitationTemplateSource: 'sva_default', serverAccountInvitationTemplateRevision: 0, provisioningRuns: [], auditEvents: [], tenantAdminBootstrap: { username: 'demo-admin', email: 'demo@example.org' }, keycloakPreflight: { overallStatus: 'ready', checkedAt: '2026-04-12T10:00:00.000Z', generatedAt: '2026-04-12T10:00:00.000Z', checks: [] }, keycloakPlan: { mode: 'existing', overallStatus: 'ready', generatedAt: '2026-04-12T10:00:00.000Z', driftSummary: 'Kein Drift.', steps: [] }, keycloakProvisioningRuns: [], keycloakStatus: { realmExists: true, clientExists: true, tenantAdminClientExists: true, tenantAdminExists: true, tenantAdminHasSystemAdmin: true, tenantAdminHasInstanceRegistryAdmin: false, redirectUrisMatch: true, logoutUrisMatch: true, webOriginsMatch: true, clientSecretConfigured: true, tenantClientSecretReadable: true, clientSecretAligned: true, tenantAdminClientSecretConfigured: true, tenantAdminClientSecretReadable: true, tenantAdminClientSecretAligned: true, runtimeSecretSource: 'tenant' }, latestKeycloakProvisioningRun: null } }) });
  });
  await page.route('**/api/v1/iam/instances/demo/keycloak/preflight', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { overallStatus: 'ready', checkedAt: '2026-04-12T10:00:00.000Z', generatedAt: '2026-04-12T10:00:00.000Z', checks: [] } }) });
  });
  await page.route('**/api/v1/iam/instances/demo/keycloak/status', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { realmExists: true, clientExists: true, tenantAdminClientExists: true, tenantAdminExists: true, tenantAdminHasSystemAdmin: true, tenantAdminHasInstanceRegistryAdmin: false, redirectUrisMatch: true, logoutUrisMatch: true, webOriginsMatch: true, clientSecretConfigured: true, tenantClientSecretReadable: true, clientSecretAligned: true, tenantAdminClientSecretConfigured: true, tenantAdminClientSecretReadable: true, tenantAdminClientSecretAligned: true, runtimeSecretSource: 'tenant' } }) });
  });
  await page.route('**/api/v1/iam/roles', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ id: 'role-2', roleName: 'editor', isSystemRole: false, roleLevel: 10, memberCount: 2, permissions: [] }], pagination: { page: 1, pageSize: 1, total: 1 } }) });
  });
  await page.route('**/api/v1/iam/groups', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], pagination: { page: 1, pageSize: 0, total: 0 } }) });
  });
  await page.route('**/api/v1/iam/users/account-2', async (route) => {
    if (route.request().method() === 'PATCH') {
      await route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: { code: 'tenant_admin_client_not_configured', message: 'Für diese Instanz ist noch kein Tenant-Admin-Client hinterlegt.' } }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { id: 'account-2', keycloakSubject: 'kc-user-2', displayName: 'User Two', email: 'user2@example.com', status: 'active', roles: [{ roleId: 'role-2', roleName: 'editor', roleLevel: 10 }], groups: [], permissions: ['content.read'], permissionTrace: [], mainserverUserApplicationSecretSet: false } }) });
  });

  await gotoHomeAsAuthenticatedUser(page);
  await navigateClientSide(page, '/admin/instances/demo');
  await expect(page.getByRole('heading', { name: 'Demo' })).toBeVisible({ timeout: 10000 });
  await page.getByRole('tab', { name: 'Einstellungen' }).click();
  await navigateClientSide(page, '/admin/users/account-2');
  await page.getByRole('tab', { name: 'Verwaltung' }).click();
  await page.getByLabel('Mainserver Application-ID').fill('updated-app-id');
  const [rejectedUpdate] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/v1/iam/users/account-2' &&
        response.request().method() === 'PATCH'
    ),
    page.getByRole('button', { name: 'Änderungen speichern' }).last().click(),
  ]);
  expect(rejectedUpdate.status()).toBe(409);
  expect(rejectedUpdate.request().postDataJSON()).toMatchObject({
    mainserverUserApplicationId: 'updated-app-id',
  });
  await expect(page.getByText('Der technische Zugang zum Anmeldedienst fehlt für diese Instanz. Bitte lassen Sie die Einrichtung der Instanz prüfen.')).toBeVisible();
});
