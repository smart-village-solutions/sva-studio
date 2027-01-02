import { describe, expect, it } from 'vitest';

import {
  createStandardContentAdminResource,
  createStandardContentModuleIamContract,
  createStandardContentPluginActions,
  createStandardContentPluginContribution,
  createStandardContentPluginPermissions,
  createStandardContentPluginSystemRoles,
  createStandardContentPluginActionIds,
  hasContentLifecycleAccess,
  resolveContentLifecycleAction,
  resolveContentVisibilityAction,
  resolveStandardContentAccessCapabilities,
} from './index.js';

describe('standard content plugin helpers', () => {
  it('resolves mutation capabilities only from a resolved snapshot with the assigned module', () => {
    expect(
      resolveStandardContentAccessCapabilities('news', {
        isResolved: true,
        assignedModules: ['news'],
        permissionActions: ['news.read', 'news.update'],
        unscopedPermissionActions: ['news.read', 'news.update'],
        roles: [],
      })
    ).toEqual({
      isResolved: true,
      canRead: true,
      canCreate: false,
      canUpdate: true,
      canDelete: false,
    });

    expect(
      resolveStandardContentAccessCapabilities('news', {
        isResolved: true,
        assignedModules: [],
        permissionActions: ['news.read', 'news.create', 'news.update', 'news.delete'],
        unscopedPermissionActions: ['news.read', 'news.create', 'news.update', 'news.delete'],
        roles: [],
      })
    ).toEqual({
      isResolved: true,
      canRead: false,
      canCreate: false,
      canUpdate: false,
      canDelete: false,
    });
  });

  it('does not promote scoped update or delete grants to global detail capabilities', () => {
    expect(
      resolveStandardContentAccessCapabilities('news', {
        isResolved: true,
        assignedModules: ['news'],
        permissionActions: ['news.read', 'news.update', 'news.delete'],
        unscopedPermissionActions: ['news.read'],
        roles: [],
      })
    ).toEqual({
      isResolved: true,
      canRead: true,
      canCreate: false,
      canUpdate: false,
      canDelete: false,
    });
  });

  it('honors explicit detail denials even when the session still grants global mutations', () => {
    const actions = ['poi.read', 'poi.update', 'poi.delete'];
    const snapshot = {
      isResolved: true,
      assignedModules: ['poi'],
      permissionActions: actions,
      unscopedPermissionActions: actions,
      roles: [],
    };
    expect(
      resolveStandardContentAccessCapabilities('poi', snapshot, { 'poi.update': false })
    ).toMatchObject({ canUpdate: false, canDelete: true });
    expect(
      resolveStandardContentAccessCapabilities('poi', snapshot, { 'poi.delete': false })
    ).toMatchObject({ canUpdate: true, canDelete: false });
  });

  it('uses server-authoritative resource access for scoped detail mutations', () => {
    expect(
      resolveStandardContentAccessCapabilities(
        'news',
        {
          isResolved: true,
          assignedModules: ['news'],
          permissionActions: ['news.read', 'news.update', 'news.delete'],
          unscopedPermissionActions: ['news.read'],
          roles: [],
        },
        {
          'news.update': true,
          'news.delete': false,
        }
      )
    ).toEqual({
      isResolved: true,
      canRead: true,
      canCreate: false,
      canUpdate: true,
      canDelete: false,
    });
  });

  it('requires the matching lifecycle grant only when lifecycle state changes', () => {
    expect(resolveContentLifecycleAction('draft', 'published')).toBe('content.publish');
    expect(resolveContentLifecycleAction('published', 'archived')).toBe('content.archive');
    expect(resolveContentLifecycleAction('archived', 'draft')).toBe('content.restore');
    expect(resolveContentVisibilityAction(true, false)).toBe('content.changeStatus');
    expect(hasContentLifecycleAccess(undefined, {})).toBe(true);
    expect(hasContentLifecycleAccess('content.publish', { 'content.publish': true })).toBe(true);
    expect(hasContentLifecycleAccess('content.publish', { 'content.publish': false })).toBe(false);
  });

  it('builds canonical action ids, actions, permissions and module iam contracts', () => {
    const actionIds = createStandardContentPluginActionIds('news');
    const actions = createStandardContentPluginActions('news', {
      legacyAliases: {
        create: ['create'],
        update: ['save', 'update'],
      },
    });
    const permissions = createStandardContentPluginPermissions('news');
    const moduleIam = createStandardContentModuleIamContract('news');

    expect(actionIds).toEqual({
      create: 'news.create',
      edit: 'news.edit',
      update: 'news.update',
      delete: 'news.delete',
    });
    expect(actions).toEqual([
      {
        id: 'news.create',
        titleKey: 'news.actions.create',
        requiredAction: 'news.create',
        accessRequirement: {
          kind: 'tenant',
          moduleId: 'news',
          actions: { mode: 'allOf', values: ['news.create'] },
        },
        legacyAliases: ['create'],
      },
      {
        id: 'news.edit',
        titleKey: 'news.actions.edit',
        requiredAction: 'news.read',
        accessRequirement: {
          kind: 'tenant',
          moduleId: 'news',
          actions: { mode: 'allOf', values: ['news.read'] },
        },
      },
      {
        id: 'news.update',
        titleKey: 'news.actions.update',
        requiredAction: 'news.update',
        accessRequirement: {
          kind: 'tenant',
          moduleId: 'news',
          actions: { mode: 'allOf', values: ['news.update'] },
        },
        legacyAliases: ['save', 'update'],
      },
      {
        id: 'news.delete',
        titleKey: 'news.actions.delete',
        requiredAction: 'news.delete',
        accessRequirement: {
          kind: 'tenant',
          moduleId: 'news',
          actions: { mode: 'allOf', values: ['news.delete'] },
        },
      },
    ]);
    expect(permissions).toEqual([
      { id: 'news.read', titleKey: 'news.permissions.read' },
      { id: 'news.create', titleKey: 'news.permissions.create' },
      { id: 'news.update', titleKey: 'news.permissions.update' },
      { id: 'news.delete', titleKey: 'news.permissions.delete' },
    ]);
    expect(moduleIam).toEqual({
      moduleId: 'news',
      permissionIds: ['news.read', 'news.create', 'news.update', 'news.delete'],
      systemRoles: [
        {
          roleName: 'system_admin',
          permissionIds: ['news.read', 'news.create', 'news.update', 'news.delete'],
        },
      ],
    });
    expect(createStandardContentPluginSystemRoles('news')).toEqual(moduleIam.systemRoles);
  });

  it('builds the canonical host-owned admin resource wiring for standard content plugins', () => {
    expect(
      createStandardContentAdminResource({
        pluginId: 'events',
        titleKey: 'events.navigation.title',
        contentType: 'events.event-record',
        listBindingKey: 'eventsList',
        detailBindingKey: 'eventsDetail',
        editorBindingKey: 'eventsEditor',
      })
    ).toEqual({
      resourceId: 'events.content',
      basePath: 'events',
      titleKey: 'events.navigation.title',
      guard: 'content',
      moduleId: 'events',
      views: {
        list: { bindingKey: 'content' },
        create: { bindingKey: 'contentCreate' },
        detail: { bindingKey: 'contentDetail' },
      },
      permissions: {
        list: ['events.read'],
        create: ['events.create'],
        detail: ['events.read'],
      },
      accessRequirements: {
        list: {
          kind: 'tenant',
          moduleId: 'events',
          actions: { mode: 'allOf', values: ['events.read'] },
          resourceContext: 'collection',
        },
        create: {
          kind: 'tenant',
          moduleId: 'events',
          actions: { mode: 'allOf', values: ['events.create'] },
        },
        detail: {
          kind: 'tenant',
          moduleId: 'events',
          actions: { mode: 'allOf', values: ['events.read'] },
        },
      },
      capabilities: {
        list: {
          pagination: {
            pageParam: 'page',
            pageSizeParam: 'pageSize',
            defaultPageSize: 25,
            pageSizeOptions: [25, 50, 100],
          },
        },
      },
      contentUi: {
        contentType: 'events.event-record',
        bindings: {
          list: { bindingKey: 'eventsList' },
          detail: { bindingKey: 'eventsDetail' },
          editor: { bindingKey: 'eventsEditor' },
        },
      },
    });
  });

  it('builds a complete standard plugin contribution without plugin-to-plugin coupling', () => {
    expect(
      createStandardContentPluginContribution({
        pluginId: 'poi',
        displayName: 'POI',
        contentType: 'poi.point-of-interest',
        mainserverGenericType: 'POI_GENERIC',
        titleKey: 'poi.navigation.title',
        listBindingKey: 'poiList',
        detailBindingKey: 'poiDetail',
        editorBindingKey: 'poiEditor',
      })
    ).toMatchObject({
      navigation: [
        {
          id: 'poi.navigation',
          to: '/admin/poi',
          titleKey: 'poi.navigation.title',
          section: 'dataManagement',
          requiredAction: 'poi.read',
          accessRequirement: {
            kind: 'tenant',
            moduleId: 'poi',
            actions: { mode: 'allOf', values: ['poi.read'] },
            resourceContext: 'collection',
          },
        },
      ],
      actions: [
        { id: 'poi.create' },
        { id: 'poi.edit' },
        { id: 'poi.update' },
        { id: 'poi.delete' },
      ],
      permissions: [
        { id: 'poi.read' },
        { id: 'poi.create' },
        { id: 'poi.update' },
        { id: 'poi.delete' },
      ],
      contentTypes: [
        {
          contentType: 'poi.point-of-interest',
          displayName: 'POI',
          mainserverGenericType: 'POI_GENERIC',
          titleKey: 'poi.navigation.title',
          studioContentType: {
            requiredReadAction: 'poi.read',
            requiredUpdateAction: 'poi.update',
            requiredDeleteAction: 'poi.delete',
            requiredCreateAction: 'poi.create',
            createPath: '/admin/poi/new',
            detailPath: '/admin/poi/$id',
          },
        },
      ],
      adminResources: [{ resourceId: 'poi.content', basePath: 'poi' }],
    });
  });

  it('rejects an explicitly empty Mainserver generic type', () => {
    expect(() =>
      createStandardContentPluginContribution({
        pluginId: 'poi',
        displayName: 'POI',
        contentType: 'poi.point-of-interest',
        mainserverGenericType: '',
        titleKey: 'poi.navigation.title',
        listBindingKey: 'poiList',
        detailBindingKey: 'poiDetail',
        editorBindingKey: 'poiEditor',
      })
    ).toThrow('invalid_mainserver_generic_type:poi.point-of-interest');
  });
});
