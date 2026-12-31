import { redirect } from '@tanstack/react-router';
import { describe, expect, it, vi } from 'vitest';

import {
  accountUiRouteGuards,
  createAccountUiRouteGuard,
  createAccountUiRouteGuards,
} from './account-ui.routes';
import { buildInsufficientRoleHref } from './protected-route-redirects';
import type { RouteGuardUser } from './protected.routes';

type Guard = (typeof accountUiRouteGuards)[keyof typeof accountUiRouteGuards];

const invoke = async (guard: Guard, user: RouteGuardUser | null, href: string) => {
  return guard({
    context: {
      auth: {
        getUser: async () => user,
      },
    },
    location: { href },
  });
};

describe('accountUiRouteGuards', () => {
  it('protects changelog access by authentication without role requirements', async () => {
    await expect(invoke(accountUiRouteGuards.changelog, null, '/changelog')).rejects.toMatchObject(
      redirect({ href: '/?auth=login&returnTo=%2Fchangelog' })
    );
    await expect(
      invoke(accountUiRouteGuards.changelog, { roles: [], permissionActions: [] }, '/changelog')
    ).resolves.toBeUndefined();
  });
  it('redirects account route to login when unauthenticated', async () => {
    await expect(invoke(accountUiRouteGuards.account, null, '/account')).rejects.toMatchObject(
      redirect({ href: '/?auth=login&returnTo=%2Faccount' })
    );
  });

  it('allows account route for authenticated users', async () => {
    await expect(
      invoke(accountUiRouteGuards.account, { roles: ['custom_role'] }, '/account')
    ).resolves.toBeUndefined();
  });

  it('allows account privacy route for authenticated users', async () => {
    await expect(
      invoke(accountUiRouteGuards.accountPrivacy, { roles: ['custom_role'] }, '/account/privacy')
    ).resolves.toBeUndefined();
  });

  it('allows account privacy detail route for authenticated users', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.accountPrivacyDetail,
        { roles: ['custom_role'] },
        '/account/privacy/case-1'
      )
    ).resolves.toBeUndefined();
  });

  it('allows account rules route for authenticated users', async () => {
    await expect(
      invoke(accountUiRouteGuards.accountRules, { roles: ['custom_role'] }, '/account/rules')
    ).resolves.toBeUndefined();
  });

  it('allows modules route with modules.read without admin roles', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.modules,
        { roles: ['viewer'], permissionActions: ['modules.read'] },
        '/modules'
      )
    ).resolves.toBeUndefined();
  });

  it('denies modules route without modules.read', async () => {
    await expect(
      invoke(accountUiRouteGuards.modules, { roles: ['viewer'], permissionActions: [] }, '/modules')
    ).rejects.toMatchObject(redirect({ href: '/?error=auth.insufficientRole' }));
  });

  it('redirects unauthenticated package detail requests to login', async () => {
    const href = '/modules/search?tab=settings';
    const login = redirect({ href: '/?auth=login&returnTo=%2Fmodules%2Fsearch%3Ftab%3Dsettings' });
    await expect(invoke(accountUiRouteGuards.modules, null, href)).rejects.toMatchObject(login);
    await expect(
      accountUiRouteGuards.modules({ context: {}, location: { href } })
    ).rejects.toMatchObject(login);
  });

  it('allows assigned search-reference readers into Packages without other catalog permissions', async () => {
    const user = {
      roles: [],
      instanceId: 'tenant',
      assignedModules: ['search'],
      permissionActions: ['search.references.read'],
    };
    await expect(invoke(accountUiRouteGuards.modules, user, '/modules')).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.modules, { ...user, assignedModules: [] }, '/modules/search')
    ).rejects.toMatchObject(redirect({ href: '/?error=auth.insufficientRole' }));
    await expect(
      invoke(
        accountUiRouteGuards.modules,
        { ...user, permissionStatus: 'degraded' },
        '/modules/search'
      )
    ).rejects.toMatchObject({ status: 307 });
  });

  it('allows modules route for technical platform admins', async () => {
    await expect(
      invoke(accountUiRouteGuards.modules, { roles: ['instance_registry_admin'] }, '/modules')
    ).resolves.toBeUndefined();
  });

  it('allows modules route for technical platform admins with degraded tenant permissions', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.modules,
        { roles: ['instance_registry_admin'], permissionStatus: 'degraded' },
        '/modules'
      )
    ).resolves.toBeUndefined();
  });

  it('allows content routes for authenticated users without legacy role coupling', async () => {
    await expect(
      invoke(accountUiRouteGuards.content, { roles: ['custom_role'] }, '/admin/content')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.contentCreate, { roles: ['custom_role'] }, '/admin/content/new')
    ).resolves.toBeUndefined();
    await expect(
      invoke(
        accountUiRouteGuards.contentDetail,
        { roles: ['custom_role'] },
        '/admin/content/content-1'
      )
    ).resolves.toBeUndefined();
  });

  it('allows content routes for any authenticated user', async () => {
    await expect(
      invoke(accountUiRouteGuards.content, { roles: ['viewer'] }, '/admin/content')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.contentCreate, { roles: ['viewer'] }, '/admin/content/new')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.contentDetail, { roles: ['viewer'] }, '/admin/content/content-1')
    ).resolves.toBeUndefined();
  });

  it('allows admin users route for custom permission grants without legacy roles', async () => {
    const user = { roles: ['custom_role'], permissionActions: ['iam.user.read', 'iam.user.write'] };
    await expect(
      invoke(accountUiRouteGuards.adminUsers, user, '/admin/users')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.adminUserCreate, user, '/admin/users/new')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.adminUserDetail, user, '/admin/users/user-1')
    ).resolves.toBeUndefined();
  });

  it('allows admin organizations route for custom permission grants without legacy roles', async () => {
    const user = { roles: ['custom_role'], permissionActions: ['iam.org.read', 'iam.org.write'] };
    await expect(
      invoke(accountUiRouteGuards.adminOrganizations, user, '/admin/organizations')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.adminOrganizationCreate, user, '/admin/organizations/new')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.adminOrganizationDetail, user, '/admin/organizations/org-1')
    ).resolves.toBeUndefined();
  });

  it('keeps root-only platform admins out of tenant admin mutations while preserving platform list routes', async () => {
    const rootOnlyUser = { roles: ['instance_registry_admin'], permissionActions: [] };

    await expect(
      invoke(accountUiRouteGuards.adminInstances, rootOnlyUser, '/admin/instances')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.adminUsers, rootOnlyUser, '/admin/users')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.adminUserCreate, rootOnlyUser, '/admin/users/new')
    ).rejects.toMatchObject(
      redirect({
        href: buildInsufficientRoleHref('/', 'auth.insufficientRole', {
          required_permissions: ['iam.user.write'],
          requirement_mode: 'allOf',
          denial_reason: 'permission_missing',
        }),
      })
    );
    await expect(
      invoke(accountUiRouteGuards.adminUserDetail, rootOnlyUser, '/admin/users/user-1')
    ).rejects.toMatchObject(
      redirect({
        href: buildInsufficientRoleHref('/', 'auth.insufficientRole', {
          required_permissions: ['iam.user.read'],
          requirement_mode: 'allOf',
          denial_reason: 'permission_missing',
        }),
      })
    );
    await expect(
      invoke(accountUiRouteGuards.adminOrganizations, rootOnlyUser, '/admin/organizations')
    ).rejects.toMatchObject(
      redirect({
        href: buildInsufficientRoleHref('/', 'auth.insufficientRole', {
          required_permissions: ['iam.org.read'],
          requirement_mode: 'allOf',
          denial_reason: 'permission_missing',
        }),
      })
    );
    await expect(
      invoke(accountUiRouteGuards.adminGroups, rootOnlyUser, '/admin/groups')
    ).rejects.toMatchObject(
      redirect({
        href: buildInsufficientRoleHref('/', 'auth.insufficientRole', {
          required_permissions: ['iam.role.read'],
          requirement_mode: 'allOf',
          denial_reason: 'permission_missing',
        }),
      })
    );
    await expect(
      invoke(accountUiRouteGuards.adminIam, rootOnlyUser, '/admin/iam')
    ).rejects.toMatchObject(
      redirect({
        href: buildInsufficientRoleHref('/', 'auth.insufficientRole', {
          required_permissions: [
            'iam.user.read',
            'iam.governance.read',
            'iam.dsr.read',
            'iam.deletionRules.read',
          ],
          requirement_mode: 'anyOf',
          denial_reason: 'permission_missing',
        }),
      })
    );
  });

  it('redirects admin users route when IAM user permissions are missing', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.adminUsers,
        { roles: ['custom_role'], permissionActions: ['news.read'] },
        '/admin/users'
      )
    ).rejects.toMatchObject(redirect({ href: '/?error=auth.insufficientRole' }));
  });

  it('allows admin roles route for custom permission grants without legacy roles', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.adminRoles,
        { roles: ['custom_role'], permissionActions: ['iam.role.read'] },
        '/admin/roles'
      )
    ).resolves.toBeUndefined();
  });

  it('allows admin roles route for platform admins without tenant permission actions', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.adminRoles,
        { roles: ['instance_registry_admin'], permissionActions: [] },
        '/admin/roles'
      )
    ).resolves.toBeUndefined();
  });

  it('protects server templates with the existing platform permission or root role', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.adminTemplates,
        { roles: ['custom_role'], permissionActions: ['instance.registry.manage'] },
        '/admin/templates'
      )
    ).resolves.toBeUndefined();
    await expect(
      invoke(
        accountUiRouteGuards.adminTemplates,
        { roles: ['instance_registry_admin'], permissionActions: [] },
        '/admin/templates'
      )
    ).resolves.toBeUndefined();
    await expect(
      invoke(
        accountUiRouteGuards.adminTemplates,
        { roles: ['custom_role'], permissionActions: [] },
        '/admin/templates'
      )
    ).rejects.toMatchObject(redirect({ href: '/?error=auth.insufficientRole' }));
  });

  it('allows tenant invitation templates only with the dedicated permission', async () => {
    const guard = accountUiRouteGuards.adminUserInvitationTemplate;
    await expect(
      invoke(
        guard,
        { roles: ['editor'], permissionActions: ['iam.invitationTemplate.manage'] },
        '/admin/users/invitation-template'
      )
    ).resolves.toBeUndefined();
    await expect(
      invoke(
        guard,
        { roles: ['system_admin'], permissionActions: ['iam.user.write'] },
        '/admin/users/invitation-template'
      )
    ).rejects.toMatchObject(
      redirect({
        href: buildInsufficientRoleHref('/', 'auth.insufficientRole', {
          required_permissions: ['iam.invitationTemplate.manage'],
          requirement_mode: 'allOf',
          denial_reason: 'permission_missing',
        }),
      })
    );
  });

  it('requires write access for the role creation route', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.adminRoleCreate,
        { roles: ['custom_role'], permissionActions: ['iam.role.read'] },
        '/admin/roles/new'
      )
    ).rejects.toMatchObject(
      redirect({
        href: buildInsufficientRoleHref('/', 'auth.insufficientRole', {
          required_permissions: ['iam.role.write'],
          requirement_mode: 'allOf',
          denial_reason: 'permission_missing',
        }),
      })
    );

    await expect(
      invoke(
        accountUiRouteGuards.adminRoleCreate,
        { roles: ['custom_role'], permissionActions: ['iam.role.write'] },
        '/admin/roles/new'
      )
    ).resolves.toBeUndefined();
  });

  it('allows admin groups route for custom permission grants without legacy roles', async () => {
    const user = { roles: ['custom_role'], permissionActions: ['iam.role.read', 'iam.role.write'] };
    await expect(
      invoke(accountUiRouteGuards.adminGroups, user, '/admin/groups')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.adminGroupCreate, user, '/admin/groups/new')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.adminGroupDetail, user, '/admin/groups/group-1')
    ).resolves.toBeUndefined();
  });

  it('requires read access for the group detail route', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.adminGroupDetail,
        { roles: ['custom_role'], permissionActions: ['iam.role.write'] },
        '/admin/groups/group-1'
      )
    ).rejects.toMatchObject(
      redirect({
        href: buildInsufficientRoleHref('/', 'auth.insufficientRole', {
          required_permissions: ['iam.role.read'],
          requirement_mode: 'allOf',
          denial_reason: 'permission_missing',
        }),
      })
    );

    await expect(
      invoke(
        accountUiRouteGuards.adminGroupDetail,
        { roles: ['custom_role'], permissionActions: ['iam.role.read'] },
        '/admin/groups/group-1'
      )
    ).resolves.toBeUndefined();
  });

  it('allows legal text routes for custom permission grants without legacy roles', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.adminLegalTexts,
        { roles: ['custom_role'], permissionActions: ['iam.legalText.read'] },
        '/admin/legal-texts'
      )
    ).resolves.toBeUndefined();
    await expect(
      invoke(
        accountUiRouteGuards.adminLegalTextCreate,
        { roles: ['custom_role'], permissionActions: ['iam.legalText.write'] },
        '/admin/legal-texts/new'
      )
    ).resolves.toBeUndefined();
    await expect(
      invoke(
        accountUiRouteGuards.adminLegalTextDetail,
        { roles: ['custom_role'], permissionActions: ['iam.legalText.read'] },
        '/admin/legal-texts/legal-text-1'
      )
    ).resolves.toBeUndefined();
  });

  it('allows admin iam route for cockpit permissions without legacy roles', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.adminIam,
        { roles: ['custom_role'], permissionActions: ['iam.governance.read'] },
        '/admin/iam'
      )
    ).resolves.toBeUndefined();
  });

  it('allows monitoring routes for custom permission grants without legacy roles', async () => {
    const user = { roles: ['custom_role'], permissionActions: ['iam.monitoring.read'] };
    await expect(
      invoke(accountUiRouteGuards.monitoring, user, '/monitoring')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.monitoringJobs, user, '/monitoring/jobs')
    ).resolves.toBeUndefined();
    await expect(
      invoke(accountUiRouteGuards.monitoringJobDetail, user, '/monitoring/jobs/job-1')
    ).resolves.toBeUndefined();
  });

  it('protects interfaces with the fully qualified integration action', async () => {
    await expect(
      invoke(
        accountUiRouteGuards.interfaces,
        { roles: ['custom_role'], permissionActions: ['integration.manage'] },
        '/interfaces'
      )
    ).resolves.toBeUndefined();
    await expect(
      invoke(
        accountUiRouteGuards.interfaces,
        { roles: ['custom_role'], permissionActions: [] },
        '/interfaces'
      )
    ).rejects.toMatchObject(
      redirect({
        href: buildInsufficientRoleHref('/', 'auth.insufficientRole', {
          required_permissions: ['integration.manage'],
          requirement_mode: 'allOf',
          denial_reason: 'permission_missing',
        }),
      })
    );
  });

  it('creates a fresh guard set when diagnostics are injected', () => {
    const diagnostics = () => undefined;
    const guards = createAccountUiRouteGuards(diagnostics);

    expect(guards.account).not.toBe(accountUiRouteGuards.account);
    expect(typeof guards.adminIam).toBe('function');
  });

  it('can override the diagnostics route for reused guards', async () => {
    const diagnostics = vi.fn();
    const guard = createAccountUiRouteGuard('account', diagnostics, '/media');

    await expect(invoke(guard, null, '/media')).rejects.toMatchObject(
      redirect({ href: '/?auth=login&returnTo=%2Fmedia' })
    );

    expect(diagnostics).toHaveBeenCalledWith({
      level: 'info',
      event: 'routing.guard.access_denied',
      route: '/media',
      reason: 'unauthenticated',
      redirect_target: '/',
    });
  });

  it('supports plugin-specific route diagnostics when content guards are reused', async () => {
    const diagnostics = vi.fn();
    const guard = createAccountUiRouteGuard('content', diagnostics, '/plugins/news');

    await expect(invoke(guard, null, '/plugins/news')).rejects.toMatchObject(
      redirect({ href: '/?auth=login&returnTo=%2Fplugins%2Fnews' })
    );

    expect(diagnostics).toHaveBeenCalledWith({
      level: 'info',
      event: 'routing.guard.access_denied',
      route: '/plugins/news',
      reason: 'unauthenticated',
      redirect_target: '/',
    });
  });
});
