import type {
  PluginServerExecutionHandler,
  PluginServerHandlerRegistryEntry,
} from '@sva/plugin-sdk';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@sva/server-runtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/server-runtime')>()),
  getWorkspaceContext: () => ({ requestId: 'request-1' }),
  isCanonicalAuthHost: () => false,
}));

import {
  assertPluginServerHandlerCoverage,
  createPluginServerHandlerDispatcher,
} from './dispatcher.js';
import { pluginServerHost } from '../plugin-server-host.js';

const tenantDescriptor = (): PluginServerHandlerRegistryEntry => ({
  id: 'news.list',
  ownerPluginId: 'news',
  path: '/api/v1/plugins/news/items',
  method: 'GET',
  actionId: 'news.read',
  accessRequirement: {
    kind: 'tenant',
    moduleId: 'news',
    resourceContext: 'collection',
    actions: { mode: 'allOf', values: ['news.read'] },
  },
});

const platformDescriptor = (): PluginServerHandlerRegistryEntry => ({
  ...tenantDescriptor(),
  id: 'news.platform',
  path: '/api/v1/plugins/news/platform',
  actionId: 'news.platform-read',
  accessRequirement: {
    kind: 'platform',
    roles: { mode: 'allOf', values: ['instance_registry_admin'] },
  },
});

const itemDescriptor = (): PluginServerHandlerRegistryEntry => ({
  ...tenantDescriptor(),
  id: 'news.update',
  path: '/api/v1/plugins/news/items/article-1',
  method: 'PATCH',
  actionId: 'news.update',
  accessRequirement: {
    kind: 'tenant',
    moduleId: 'news',
    actions: { mode: 'allOf', values: ['news.update'] },
  },
});

const wasteDescriptor = (): PluginServerHandlerRegistryEntry => ({
  id: 'waste-management.get-history',
  ownerPluginId: 'waste-management',
  path: '/api/v1/waste-management/history',
  method: 'GET',
  actionId: 'waste-management.read',
  accessRequirement: {
    kind: 'tenant',
    moduleId: 'waste-management',
    actions: { mode: 'allOf', values: ['waste-management.read'] },
  },
});

const serviceDescriptor = (): PluginServerHandlerRegistryEntry => ({
  id: 'ssf.runtime-configuration',
  ownerPluginId: 'ssf',
  path: '/internal/plugins/ssf/v1/runtime-configuration',
  method: 'GET',
  actionId: 'ssf.runtime-configuration.read',
  accessRequirement: {
    kind: 'service',
    serviceId: 'ssf-runtime',
    tenantBinding: { kind: 'header', headerName: 'X-Studio-Instance-Id' },
  },
});

const authenticateAs = (
  user: { id: string; roles: string[]; instanceId?: string; email?: string; displayName?: string },
  activeOrganizationId?: string
) =>
  vi.fn(async (_request: Request, handler: (context: never) => Promise<Response> | Response) =>
    handler({ sessionId: 'session-1', user, activeOrganizationId } as never)
  );

describe('plugin server handler dispatcher', () => {
  it('rejects incomplete and unknown executable registrations', () => {
    const descriptor = tenantDescriptor();
    expect(() =>
      assertPluginServerHandlerCoverage({
        descriptors: new Map([[descriptor.id, descriptor]]),
        handlers: {},
      })
    ).toThrow('missing_plugin_server_handlers:news.list');
    expect(() =>
      assertPluginServerHandlerCoverage({
        descriptors: new Map(),
        handlers: { 'news.unknown': vi.fn() },
      })
    ).toThrow('unknown_plugin_server_handlers:news.unknown');

    const duplicateEndpoint = { ...descriptor, id: 'news.list-duplicate' };
    expect(() =>
      assertPluginServerHandlerCoverage({
        descriptors: new Map([
          [descriptor.id, descriptor],
          [duplicateEndpoint.id, duplicateEndpoint],
        ]),
        handlers: {
          [descriptor.id]: vi.fn(),
          [duplicateEndpoint.id]: vi.fn(),
        },
      })
    ).toThrow(
      'duplicate_plugin_server_endpoint:GET /api/v1/plugins/news/items:news.list:news.list-duplicate'
    );
  });

  it('matches exact paths and returns method information without authenticating', async () => {
    const descriptor = tenantDescriptor();
    const authenticate = authenticateAs({ id: 'user-1', roles: [], instanceId: 'tenant-a' });
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: vi.fn() },
      dependencies: { authenticate },
    });

    await expect(
      dispatch(new Request('https://tenant.test/api/v1/plugins/news/other'))
    ).resolves.toBeNull();
    const response = await dispatch(
      new Request('https://tenant.test/api/v1/plugins/news/items', { method: 'POST' })
    );
    expect(response?.status).toBe(405);
    expect(response?.headers.get('Allow')).toBe('GET');
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('sorts allowed methods for a shared plugin path', async () => {
    const get = tenantDescriptor();
    const patch = { ...get, id: 'news.patch', method: 'PATCH' as const };
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([
        [patch.id, patch],
        [get.id, get],
      ]),
      handlers: { [patch.id]: vi.fn(), [get.id]: vi.fn() },
    });

    const response = await dispatch(
      new Request('https://tenant.test/api/v1/plugins/news/items', { method: 'POST' })
    );
    expect(response?.status).toBe(405);
    expect(response?.headers.get('Allow')).toBe('GET, PATCH');
  });

  it('binds path parameters, prefers static paths, and rejects ambiguous templates', async () => {
    const dynamic = {
      ...tenantDescriptor(),
      id: 'news.detail',
      path: '/api/v1/news/items/$itemId',
    };
    const fixed = { ...tenantDescriptor(), id: 'news.special', path: '/api/v1/news/items/special' };
    const dynamicHandler = vi.fn<PluginServerExecutionHandler>(() => new Response('detail'));
    const fixedHandler = vi.fn<PluginServerExecutionHandler>(() => new Response('special'));
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([
        [dynamic.id, dynamic],
        [fixed.id, fixed],
      ]),
      handlers: { [dynamic.id]: dynamicHandler, [fixed.id]: fixedHandler },
      dependencies: {
        authenticate: authenticateAs({ id: 'user-1', roles: [], instanceId: 'tenant-a' }, 'org-a'),
        readTenantAccess: vi.fn().mockResolvedValue({ allowed: true }),
        resolvePermissions: vi.fn().mockResolvedValue({
          ok: true,
          permissions: [{ action: 'news.read', resourceType: 'news' }],
        }),
      },
    });

    expect(
      (await dispatch(new Request('https://tenant.test/api/v1/news/items/article-1')))?.status
    ).toBe(200);
    expect(dynamicHandler).toHaveBeenCalledWith(
      expect.objectContaining({ pathParams: { itemId: 'article-1' } })
    );
    expect(await dispatch(new Request('https://tenant.test/api/v1/news/items/%ZZ'))).toBeNull();
    expect(
      (await dispatch(new Request('https://tenant.test/api/v1/news/items/special')))?.status
    ).toBe(200);
    expect(fixedHandler).toHaveBeenCalledTimes(1);
    expect(dynamicHandler).toHaveBeenCalledTimes(1);
    expect(() =>
      assertPluginServerHandlerCoverage({
        descriptors: new Map([
          [dynamic.id, dynamic],
          ['news.other', { ...dynamic, id: 'news.other', path: '/api/v1/news/items/$otherId' }],
        ]),
        handlers: { [dynamic.id]: dynamicHandler, 'news.other': fixedHandler },
      })
    ).toThrow('duplicate_plugin_server_endpoint');
    expect(() =>
      assertPluginServerHandlerCoverage({
        descriptors: new Map([
          [dynamic.id, { ...dynamic, path: '/api/v1/news/$collection/special' }],
          ['news.other', { ...dynamic, id: 'news.other', path: '/api/v1/news/items/$itemId' }],
        ]),
        handlers: { [dynamic.id]: dynamicHandler, 'news.other': fixedHandler },
      })
    ).toThrow('ambiguous_plugin_server_endpoint');
  });

  it('keeps a static path selected when only a dynamic route has the requested method', async () => {
    const fixed = { ...tenantDescriptor(), id: 'news.fixed', path: '/api/v1/news/items/special' };
    const dynamic = {
      ...fixed,
      id: 'news.dynamic',
      path: '/api/v1/news/items/$itemId',
      method: 'POST' as const,
    };
    const authenticate = authenticateAs({ id: 'user-1', roles: [], instanceId: 'tenant-a' });
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([
        [dynamic.id, dynamic],
        [fixed.id, fixed],
      ]),
      handlers: { [dynamic.id]: vi.fn(), [fixed.id]: vi.fn() },
      dependencies: { authenticate },
    });

    const response = await dispatch(
      new Request('https://tenant.test/api/v1/news/items/special', { method: 'POST' })
    );
    expect(response?.status).toBe(405);
    expect(response?.headers.get('Allow')).toBe('GET');
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('rejects a plugin endpoint that overlaps a fixed host path', () => {
    const descriptor = wasteDescriptor();
    expect(() =>
      assertPluginServerHandlerCoverage({
        descriptors: new Map([[descriptor.id, descriptor]]),
        handlers: { [descriptor.id]: () => new Response('ok') },
        reservedPaths: ['/api/v1/waste-management/$section'],
      })
    ).toThrow('plugin_server_endpoint_conflicts_with_host');
  });

  it('keeps domain authorization and tenant readiness ahead of the Waste handler', async () => {
    const descriptor = wasteDescriptor();
    const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('ok'));
    const readTenantAccess = vi.fn().mockResolvedValue({ allowed: false, reason: 'pending' });
    const resolvePermissions = vi.fn().mockResolvedValue({
      ok: true,
      permissions: [{ action: 'waste-management.read', resourceType: 'waste-management' }],
    });
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: authenticateAs({ id: 'user-1', roles: [], instanceId: 'tenant-a' }),
        readTenantAccess,
        resolvePermissions,
      },
    });
    const request = new Request('https://tenant.test/api/v1/waste-management/history');
    const blocked = await dispatch(request);
    expect(blocked?.status).toBe(409);
    expect(await blocked?.json()).toMatchObject({
      error: { code: 'plugin_tenant_access_blocked', details: { reason_code: 'pending' } },
    });
    expect(resolvePermissions).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();

    readTenantAccess.mockResolvedValue({ allowed: true, reason: 'ready' });
    expect((await dispatch(request))?.status).toBe(200);
    expect(resolvePermissions).toHaveBeenCalledWith({
      instanceId: 'tenant-a',
      keycloakSubject: 'user-1',
    });
    expect(handler).toHaveBeenCalledTimes(1);
    resolvePermissions.mockResolvedValue({ ok: true, permissions: [] });
    const denied = await dispatch(request);
    expect(denied?.status).toBe(403);
    expect(await denied?.json()).toMatchObject({
      error: { code: 'forbidden', details: { action: 'waste-management.read' } },
    });
    expect(handler).toHaveBeenCalledTimes(1);
    resolvePermissions.mockResolvedValue({ ok: false, error: 'unavailable' });
    expect((await dispatch(request))?.status).toBe(503);
    expect(handler).toHaveBeenCalledTimes(1);
    const methodDenied = await dispatch(new Request(request.url, { method: 'POST' }));
    expect(methodDenied?.status).toBe(405);
    expect(methodDenied?.headers.get('Allow')).toBe('GET');
    expect(await methodDenied?.json()).toMatchObject({ error: 'method_not_allowed' });
  });

  it('resolves a successful Waste request once and clears its authorization after dispatch', async () => {
    const descriptor = wasteDescriptor();
    const readTenantAccess = vi.fn().mockResolvedValue({ allowed: true, reason: 'ready' });
    const resolvePermissions = vi.fn().mockResolvedValue({
      ok: true,
      permissions: [{ action: 'waste-management.read', resourceType: 'waste-management' }],
    });
    const handler = vi.fn<PluginServerExecutionHandler>(async ({ request, handlerId }) => {
      expect(
        pluginServerHost.isAuthorizedPluginRequest({
          request,
          handlerId,
          pluginId: 'waste-management',
          instanceId: 'tenant-a',
          keycloakSubject: 'user-1',
        })
      ).toBe(true);
      expect(
        await pluginServerHost.authorizePluginAction({
          request,
          handlerId,
          instanceId: 'tenant-a',
          keycloakSubject: 'user-1',
          action: 'waste-management.read',
          resourceType: 'waste-management',
        })
      ).toMatchObject({ ok: true, allowed: true });
      return new Response('ok');
    });
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: authenticateAs({ id: 'user-1', roles: [], instanceId: 'tenant-a' }),
        readTenantAccess,
        resolvePermissions,
      },
    });
    const request = new Request('https://tenant.test/api/v1/waste-management/history');

    expect((await dispatch(request))?.status).toBe(200);
    expect(readTenantAccess).toHaveBeenCalledOnce();
    expect(resolvePermissions).toHaveBeenCalledOnce();
    expect(handler).toHaveBeenCalledOnce();
    expect(
      pluginServerHost.isAuthorizedPluginRequest({
        request,
        handlerId: descriptor.id,
        pluginId: 'waste-management',
        instanceId: 'tenant-a',
        keycloakSubject: 'user-1',
      })
    ).toBe(false);
  });

  it('clears Waste authorization when the handler fails', async () => {
    const descriptor = wasteDescriptor();
    const handler = vi.fn<PluginServerExecutionHandler>(() => {
      throw new Error('handler failed');
    });
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: authenticateAs({ id: 'user-1', roles: [], instanceId: 'tenant-a' }),
        readTenantAccess: vi.fn().mockResolvedValue({ allowed: true, reason: 'ready' }),
        resolvePermissions: vi.fn().mockResolvedValue({
          ok: true,
          permissions: [{ action: 'waste-management.read', resourceType: 'waste-management' }],
        }),
      },
    });
    const request = new Request('https://tenant.test/api/v1/waste-management/history');

    await expect(dispatch(request)).rejects.toThrow('handler failed');
    expect(
      pluginServerHost.isAuthorizedPluginRequest({
        request,
        handlerId: descriptor.id,
        pluginId: 'waste-management',
        instanceId: 'tenant-a',
        keycloakSubject: 'user-1',
      })
    ).toBe(false);
  });

  it('accepts any one granted domain action', async () => {
    const descriptor = {
      ...wasteDescriptor(),
      accessRequirement: {
        kind: 'tenant' as const,
        moduleId: 'waste-management',
        actions: {
          mode: 'anyOf' as const,
          values: ['waste-management.write', 'waste-management.read'],
        },
      },
    };
    const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('ok'));
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: authenticateAs({ id: 'user-1', roles: [], instanceId: 'tenant-a' }),
        readTenantAccess: vi.fn().mockResolvedValue({ allowed: true, reason: 'ready' }),
        resolvePermissions: vi.fn().mockResolvedValue({
          ok: true,
          permissions: [{ action: 'waste-management.read', resourceType: 'waste-management' }],
        }),
      },
    });

    expect(
      (await dispatch(new Request('https://tenant.test/api/v1/waste-management/history')))?.status
    ).toBe(200);
    expect(handler).toHaveBeenCalledOnce();
  });

  it('preserves domain errors for missing tenant context and permission lookup failure', async () => {
    const descriptor = wasteDescriptor();
    const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('ok'));
    const readTenantAccess = vi.fn().mockResolvedValue({ allowed: true, reason: 'ready' });
    const resolvePermissions = vi.fn().mockRejectedValue(new Error('database unavailable'));
    const createDispatch = (instanceId?: string) =>
      createPluginServerHandlerDispatcher({
        descriptors: new Map([[descriptor.id, descriptor]]),
        handlers: { [descriptor.id]: handler },
        dependencies: {
          authenticate: authenticateAs({
            id: 'user-1',
            roles: [],
            ...(instanceId ? { instanceId } : {}),
          }),
          readTenantAccess,
          resolvePermissions,
        },
      });
    const request = new Request('https://tenant.test/api/v1/waste-management/history');

    const missing = await createDispatch()(request);
    expect(missing?.status).toBe(400);
    expect(await missing?.json()).toMatchObject({ error: { code: 'invalid_instance_id' } });
    expect(readTenantAccess).not.toHaveBeenCalled();

    const unavailable = await createDispatch('tenant-a')(request);
    expect(unavailable?.status).toBe(503);
    expect(await unavailable?.json()).toMatchObject({ error: { code: 'database_unavailable' } });
    expect(handler).not.toHaveBeenCalled();
  });

  it('authenticates a technical service before binding tenant context and invoking the handler', async () => {
    const descriptor = serviceDescriptor();
    const calls: string[] = [];
    const handler = vi.fn<PluginServerExecutionHandler>(() => {
      calls.push('handler');
      return new Response('ok');
    });
    const authenticate = vi.fn(async () => {
      calls.push('authenticate');
      return { kind: 'authenticated' as const, subject: 'service-account-subject' };
    });
    const bindServiceTenant = vi.fn(async () => {
      calls.push('bind');
      return {
        kind: 'bound' as const,
        tenant: {
          instanceId: 'tenant-a',
          displayName: 'Tenant A',
          timeZone: 'Europe/Berlin',
          authorizationRevision: `sha256:${'a'.repeat(64)}`,
        },
      };
    });
    const observeServiceResponse = vi.fn(async () => {
      calls.push('observe');
    });
    const userAuthenticate = authenticateAs({ id: 'user-1', roles: [] });
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: userAuthenticate,
        authenticateService: authenticate,
        bindServiceTenant,
        observeServiceResponse,
      },
    });
    const request = new Request(
      'https://studio.test/internal/plugins/ssf/v1/runtime-configuration'
    );

    expect((await dispatch(request))?.status).toBe(200);
    expect(calls).toEqual(['authenticate', 'bind', 'handler', 'observe']);
    expect(userAuthenticate).not.toHaveBeenCalled();
    expect(bindServiceTenant).toHaveBeenCalledWith({
      request,
      descriptor,
      serviceId: 'ssf-runtime',
      serviceSubject: 'service-account-subject',
      tenantHeaderName: 'X-Studio-Instance-Id',
    });
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: 'service',
        service: {
          id: 'ssf-runtime',
          subject: 'service-account-subject',
          actionId: 'ssf.runtime-configuration.read',
        },
        tenant: expect.objectContaining({ instanceId: 'tenant-a' }),
      })
    );
    expect(observeServiceResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        request,
        descriptor,
        tenant: expect.objectContaining({ instanceId: 'tenant-a' }),
        response: expect.objectContaining({ status: 200 }),
        durationMs: expect.any(Number),
      })
    );
  });

  it('never binds or invokes service handlers after failed service authentication', async () => {
    const descriptor = serviceDescriptor();
    const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('unexpected'));
    const bindServiceTenant = vi.fn();
    const rejection = new Response('unauthorized', { status: 401 });
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticateService: vi.fn().mockResolvedValue({ kind: 'rejected', response: rejection }),
        bindServiceTenant,
      },
    });

    expect(
      await dispatch(
        new Request('https://studio.test/internal/plugins/ssf/v1/runtime-configuration')
      )
    ).toBe(rejection);
    expect(bindServiceTenant).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });

  it('authorizes tenant activation and permissions before invoking the handler', async () => {
    const descriptor = tenantDescriptor();
    const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('ok'));
    const resolvePermissions = vi.fn().mockResolvedValue({
      ok: true,
      permissions: [{ action: 'news.read', resourceType: 'news' }],
    });
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: authenticateAs(
          {
            id: 'user-1',
            roles: [],
            instanceId: 'tenant-a',
            email: 'person@example.test',
            displayName: 'Person',
          },
          'organization-a'
        ),
        readTenantAccess: vi.fn().mockResolvedValue({ allowed: true, reason: 'ready' }),
        resolvePermissions,
      },
    });

    const response = await dispatch(new Request('https://tenant.test/api/v1/plugins/news/items'));
    expect(response?.status).toBe(200);
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        pluginId: 'news',
        handlerId: 'news.list',
        scope: 'tenant',
        sessionId: 'session-1',
        activeOrganizationId: 'organization-a',
        collectionScope: 'all',
        actor: expect.objectContaining({
          id: 'user-1',
          instanceId: 'tenant-a',
          email: 'person@example.test',
          displayName: 'Person',
        }),
      })
    );
    expect(resolvePermissions).toHaveBeenCalledWith({
      instanceId: 'tenant-a',
      keycloakSubject: 'user-1',
      organizationId: 'organization-a',
    });
  });

  it.each([
    ['global', undefined, { accessScope: 'all' }, 'all'],
    ['legacy unrestricted', undefined, {}, 'all'],
    ['mixed allOf', 'a', { accessScope: 'organization', organizationId: 'a' }, 'organization'],
    ['bound all', 'a', { accessScope: 'all', organizationId: 'a' }, 'organization'],
    ['missing context', undefined, { organizationId: 'a' }, null],
    ['foreign organization', 'a', { organizationId: 'b' }, null],
    ['unbound organization', 'a', { accessScope: 'organization' }, null],
    ['own', undefined, { accessScope: 'own' }, null],
    ['missing second action', 'a', null, null],
  ] as const)(
    'checks the entire collection requirement for %s grants',
    async (_name, org, grant, expected) => {
      const descriptor: PluginServerHandlerRegistryEntry = {
        ...tenantDescriptor(),
        accessRequirement: {
          kind: 'tenant',
          moduleId: 'news',
          resourceContext: 'collection',
          actions: { mode: 'allOf', values: ['news.read', 'news.update'] },
        },
      };
      const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('ok'));
      const dispatch = createPluginServerHandlerDispatcher({
        descriptors: new Map([[descriptor.id, descriptor]]),
        handlers: { [descriptor.id]: handler },
        dependencies: {
          authenticate: authenticateAs(
            { id: 'user-1', roles: ['system_admin'], instanceId: 'tenant-a' },
            org
          ),
          readTenantAccess: vi.fn().mockResolvedValue({ allowed: true, reason: 'ready' }),
          resolvePermissions: vi.fn().mockResolvedValue({
            ok: true,
            permissions: [
              { action: 'news.read', resourceType: 'news', accessScope: 'all' },
              ...(grant ? [{ action: 'news.update', resourceType: 'news', ...grant }] : []),
            ],
          }),
        },
      });
      const response = await dispatch(new Request('https://tenant.test/api/v1/plugins/news/items'));
      if (expected) {
        expect(response?.status).toBe(200);
        expect(handler).toHaveBeenCalledWith(
          expect.objectContaining({ collectionScope: expected })
        );
      } else {
        expect(response?.status).toBe(403);
        expect(handler).not.toHaveBeenCalled();
      }
    }
  );

  it.each([
    ['own-scoped', { accessScope: 'own' as const }],
    ['resource-scoped', { resourceId: 'article-1' }],
    ['geo-scoped', { geoScope: 'region-a' }],
    ['custom-scoped', { scope: { region: 'region-a' } }],
  ])('denies tenant collection access backed only by a %s grant', async (_name, scope) => {
    const descriptor = tenantDescriptor();
    const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('unexpected'));
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: authenticateAs(
          { id: 'user-1', roles: [], instanceId: 'tenant-a' },
          'organization-a'
        ),
        readTenantAccess: vi.fn().mockResolvedValue({ allowed: true, reason: 'ready' }),
        resolvePermissions: vi.fn().mockResolvedValue({
          ok: true,
          permissions: [{ action: 'news.read', resourceType: 'news.article', ...scope }],
        }),
      },
    });

    const response = await dispatch(new Request('https://tenant.test/api/v1/plugins/news/items'));

    expect(response?.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each([
    ['missing host evidence', undefined],
    [
      'foreign instance',
      {
        action: 'news.update',
        allowed: true,
        instanceId: 'tenant-b',
        organizationId: 'organization-a',
        resourceType: 'news.article',
        resourceId: 'article-1',
      },
    ],
    [
      'foreign organization',
      {
        action: 'news.update',
        allowed: true,
        instanceId: 'tenant-a',
        organizationId: 'organization-b',
        resourceType: 'news.article',
        resourceId: 'article-1',
      },
    ],
    [
      'wrong action',
      {
        action: 'news.delete',
        allowed: true,
        instanceId: 'tenant-a',
        organizationId: 'organization-a',
        resourceType: 'news.article',
        resourceId: 'article-1',
      },
    ],
    [
      'wrong resource type',
      {
        action: 'news.update',
        allowed: true,
        instanceId: 'tenant-a',
        organizationId: 'organization-a',
        resourceType: 'news.category',
        resourceId: 'article-1',
      },
    ],
    [
      'wrong resource id',
      {
        action: 'news.update',
        allowed: true,
        instanceId: 'tenant-a',
        organizationId: 'organization-a',
        resourceType: 'news.article',
        resourceId: 'article-2',
      },
    ],
  ] as const)('denies scoped handlers with %s before invocation', async (_name, evidence) => {
    const descriptor = itemDescriptor();
    const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('unexpected'));
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: authenticateAs(
          { id: 'user-1', roles: [], instanceId: 'tenant-a' },
          'organization-a'
        ),
        readTenantAccess: vi.fn().mockResolvedValue({ allowed: true, reason: 'ready' }),
        resolvePermissions: vi.fn().mockResolvedValue({
          ok: true,
          permissions: [
            {
              action: 'news.update',
              resourceType: 'news.article',
              accessScope: 'organization',
              organizationId: 'organization-a',
              resourceId: 'article-1',
            },
          ],
        }),
        resolveResourceCapability: evidence ? vi.fn().mockResolvedValue(evidence) : undefined,
        validateCsrf: vi.fn(() => null),
      },
    });

    const response = await dispatch(
      new Request('https://tenant.test/api/v1/plugins/news/items/article-1', {
        method: 'PATCH',
      })
    );

    expect(response?.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each(['own', 'organization'] as const)(
    'passes only host-derived resource evidence for %s scope into the central evaluator',
    async (accessScope) => {
      const descriptor = itemDescriptor();
      const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('ok'));
      const resolveResourceCapability = vi.fn().mockResolvedValue({
        action: 'news.update',
        allowed: true,
        instanceId: 'tenant-a',
        organizationId: 'organization-a',
        resourceType: 'news.article',
        resourceId: 'article-1',
      });
      const dispatch = createPluginServerHandlerDispatcher({
        descriptors: new Map([[descriptor.id, descriptor]]),
        handlers: { [descriptor.id]: handler },
        dependencies: {
          authenticate: authenticateAs(
            { id: 'user-1', roles: [], instanceId: 'tenant-a' },
            'organization-a'
          ),
          readTenantAccess: vi.fn().mockResolvedValue({ allowed: true, reason: 'ready' }),
          resolvePermissions: vi.fn().mockResolvedValue({
            ok: true,
            permissions: [
              {
                action: 'news.update',
                resourceType: 'news.article',
                accessScope,
                resourceId: 'article-1',
                ...(accessScope === 'organization' ? { organizationId: 'organization-a' } : {}),
              },
            ],
          }),
          resolveResourceCapability,
          validateCsrf: vi.fn(() => null),
        },
      });
      const request = new Request('https://tenant.test/api/v1/plugins/news/items/article-1', {
        method: 'PATCH',
      });

      expect((await dispatch(request))?.status).toBe(200);
      expect(resolveResourceCapability).toHaveBeenCalledWith({
        request,
        descriptor,
        instanceId: 'tenant-a',
        organizationId: 'organization-a',
        actorAccountId: 'user-1',
      });
      expect(handler).toHaveBeenCalledOnce();
      expect(handler.mock.calls[0]?.[0]).not.toHaveProperty('collectionScope');
    }
  );

  it('rejects mutating handlers when central CSRF validation fails', async () => {
    const descriptor = { ...tenantDescriptor(), id: 'news.create', method: 'POST' as const };
    const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('unexpected'));
    const validateCsrf = vi.fn(() => new Response(null, { status: 403 }));
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: authenticateAs({ id: 'user-1', roles: [], instanceId: 'tenant-a' }),
        validateCsrf,
      },
    });

    const request = new Request('https://tenant.test/api/v1/plugins/news/items', {
      method: 'POST',
    });
    const response = await dispatch(request);

    expect(response?.status).toBe(403);
    expect(validateCsrf).toHaveBeenCalledWith(request, 'request-1');
    expect(handler).not.toHaveBeenCalled();
  });

  it('denies inactive tenant and non-root platform requests before execution', async () => {
    const tenant = tenantDescriptor();
    const platform = platformDescriptor();
    const handler = vi.fn(() => new Response('unexpected'));
    const tenantDispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[tenant.id, tenant]]),
      handlers: { [tenant.id]: handler },
      dependencies: {
        authenticate: authenticateAs({ id: 'user-1', roles: [], instanceId: 'tenant-a' }),
        readTenantAccess: vi.fn().mockResolvedValue({ allowed: false, reason: 'inactive' }),
      },
    });
    const platformDispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[platform.id, platform]]),
      handlers: { [platform.id]: handler },
      dependencies: {
        authenticate: authenticateAs({ id: 'admin-1', roles: ['instance_registry_admin'] }),
        isPlatformHost: () => false,
      },
    });

    expect(
      (await tenantDispatch(new Request('https://tenant.test/api/v1/plugins/news/items')))?.status
    ).toBe(403);
    expect(
      (await platformDispatch(new Request('https://tenant.test/api/v1/plugins/news/platform')))
        ?.status
    ).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it('uses the canonical host check for platform routes by default', async () => {
    const descriptor = platformDescriptor();
    const handler = vi.fn<PluginServerExecutionHandler>(() => new Response('unexpected'));
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: authenticateAs({ id: 'admin-1', roles: ['instance_registry_admin'] }),
      },
    });

    expect(
      (await dispatch(new Request('https://tenant.test/api/v1/plugins/news/platform')))?.status
    ).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it('localizes dispatcher errors from the request language', async () => {
    const platform = platformDescriptor();
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[platform.id, platform]]),
      handlers: { [platform.id]: vi.fn() },
      dependencies: {
        authenticate: authenticateAs({ id: 'user-1', roles: [] }),
        isPlatformHost: () => true,
      },
    });

    const response = await dispatch(
      new Request('https://platform.test/api/v1/plugins/news/platform', {
        headers: { 'Accept-Language': 'en-US,en;q=0.9' },
      })
    );

    await expect(response?.json()).resolves.toMatchObject({
      error: {
        message: 'You do not have platform permission for this plugin endpoint.',
      },
    });
  });
});

describe('authenticated module reads', () => {
  it.each([true, false])(
    'checks current activation without requiring a role: %s',
    async (allowed) => {
      const descriptor: PluginServerHandlerRegistryEntry = {
        ...tenantDescriptor(),
        accessRequirement: { kind: 'authenticated' },
      };
      const handler = vi.fn<PluginServerExecutionHandler>(() => Response.json({ data: [] }));
      const resolvePermissions = vi.fn();
      const dispatch = createPluginServerHandlerDispatcher({
        descriptors: new Map([[descriptor.id, descriptor]]),
        handlers: { [descriptor.id]: handler },
        dependencies: {
          authenticate: authenticateAs({ id: 'user-1', roles: [], instanceId: 'tenant-a' }),
          readTenantAccess: vi
            .fn()
            .mockResolvedValue({ allowed, reason: allowed ? 'allowed' : 'module_not_assigned' }),
          resolvePermissions,
        },
      });
      const response = await dispatch(new Request('https://tenant.test/api/v1/plugins/news/items'));
      expect(response?.status).toBe(allowed ? 200 : 403);
      expect(handler).toHaveBeenCalledTimes(allowed ? 1 : 0);
      expect(resolvePermissions).not.toHaveBeenCalled();
    }
  );
  it('rejects a platform session without a bound tenant', async () => {
    const descriptor: PluginServerHandlerRegistryEntry = {
      ...tenantDescriptor(),
      accessRequirement: { kind: 'authenticated' },
    };
    const handler = vi.fn();
    const readTenantAccess = vi.fn();
    const dispatch = createPluginServerHandlerDispatcher({
      descriptors: new Map([[descriptor.id, descriptor]]),
      handlers: { [descriptor.id]: handler },
      dependencies: {
        authenticate: authenticateAs({ id: 'user-1', roles: ['instance_registry_admin'] }),
        readTenantAccess,
      },
    });
    expect(
      (await dispatch(new Request('https://tenant.test/api/v1/plugins/news/items')))?.status
    ).toBe(403);
    expect(handler).not.toHaveBeenCalled();
    expect(readTenantAccess).not.toHaveBeenCalled();
  });
});
