// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfigurationSave } from '@sva/sva-mainserver';
import {
  changeAppConfigurationVariant as changeVariantAction,
  readAppConfiguration as readAction,
  saveAppConfiguration as saveAction,
  saveAppConfigurationPage as savePageAction,
  readAppConfigurationHtmlPages as htmlPagesAction,
} from './app-configuration-sync-api';
import {
  changeAppConfigurationVariant,
  saveAppConfiguration,
  saveAppConfigurationPage,
} from './app-configuration-sync.server';

const state = vi.hoisted(() => ({
  authenticated: true,
  plugin: vi.fn(),
  permissions: vi.fn(),
  request: vi.fn(),
  setResponseHeader: vi.fn(),
  list: vi.fn(),
  read: vi.fn(),
  save: vi.fn(),
  savePage: vi.fn(),
  staticPages: vi.fn(),
  changeVariant: vi.fn(),
  lock: vi.fn(),
}));
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => ({
    validator: (validate: (data: unknown) => Promise<unknown>) => ({
      handler:
        (handle: (input: { data: unknown }) => Promise<unknown>) =>
        async ({ data }: { data: unknown }) =>
          handle({ data: await validate(data) }),
    }),
  }),
}));
vi.mock('@tanstack/react-start/server', () => ({
  getRequest: state.request,
  setResponseHeader: state.setResponseHeader,
}));
vi.mock('@sva/auth-runtime/server', async (importOriginal) => ({
  evaluateTenantPluginAccess: (await importOriginal<typeof import('@sva/auth-runtime/server')>())
    .evaluateTenantPluginAccess,
  withAuthenticatedUser: (_request: Request, next: (ctx: unknown) => Promise<Response>) =>
    state.authenticated
      ? next({ user: { id: 'editor', instanceId: 'sandbox' }, activeOrganizationId: 'org' })
      : Promise.resolve(new Response(null, { status: 401 })),
  readConfiguredPluginTenantAccess: state.plugin,
  resolveEffectivePermissions: state.permissions,
  withExternalContentMutationLock: state.lock,
  validateCsrf: (await importOriginal<typeof import('@sva/auth-runtime/server')>()).validateCsrf,
}));
vi.mock('@sva/sva-mainserver/server', () => ({
  listSvaMainserverAppConfiguration: state.list,
  getSvaMainserverAppConfiguration: state.read,
  saveSvaMainserverAppConfiguration: state.save,
  saveSvaMainserverAppConfigurationPage: state.savePage,
  listSvaMainserverStaticPages: state.staticPages,
  changeSvaMainserverAppConfigurationVariant: state.changeVariant,
}));
const command: AppConfigurationSave = {
  id: '42',
  baselineRevision: 'r1',
  baseline: { tileTitleLines: { state: 'missing' } },
  changes: { tileTitleLines: { set: 4 } },
};
const access = { allFiles: true, documents: ['globalSettings'] };
const request = new Request('https://studio.example/_server/unit', {
  method: 'POST',
  headers: { origin: 'https://studio.example', 'x-tsr-serverfn': 'true' },
});
const permission = (operation: 'read' | 'update') => ({
  action: 'application-workspace.settings.' + operation,
  resourceType: 'application-workspace.settings',
  accessScope: 'all',
});
beforeEach(() => {
  vi.resetAllMocks();
  state.authenticated = true;
  state.request.mockReturnValue(request);
  state.plugin.mockResolvedValue({ allowed: true });
  state.permissions.mockResolvedValue({
    ok: true,
    permissions: [permission('read'), permission('update')],
  });
  state.lock.mockImplementation(({ execute }) => execute());
  state.save.mockResolvedValue({ status: 'unsupported' });
});
describe('App configuration host write authorization', () => {
  it.each(['session', 'module', 'read', 'CSRF'] as const)(
    'rejects writes without %s',
    async (missing) => {
      if (missing === 'session') state.authenticated = false;
      if (missing === 'module') state.plugin.mockResolvedValue({ allowed: false });
      if (missing === 'read')
        state.permissions.mockResolvedValue({ ok: true, permissions: [permission('update')] });

      const input =
        missing === 'CSRF'
          ? new Request(request.url, {
              method: 'POST',
              headers: { origin: 'https://other.example', 'x-tsr-serverfn': 'true' },
            })
          : request;
      expect(await saveAppConfiguration(input, command)).toEqual({ ok: false, error: 'denied' });
      expect(state.save).not.toHaveBeenCalled();
    }
  );

  it('rejects a change without the update right of its field', async () => {
    state.permissions.mockResolvedValue({ ok: true, permissions: [permission('read')] });
    expect(await saveAppConfiguration(request, command)).toEqual({
      ok: true,
      data: { status: 'rejected', reason: 'forbiddenField' },
    });
    expect(state.save).not.toHaveBeenCalled();
  });

  it('binds the write to the authenticated actor, workspace and organization', async () => {
    expect(await saveAction({ data: command })).toEqual({
      ok: true,
      data: { status: 'unsupported' },
    });
    expect(state.permissions).toHaveBeenCalledWith({
      instanceId: 'sandbox',
      keycloakSubject: 'editor',
      organizationId: 'org',
    });
    expect(state.save).toHaveBeenCalledWith(
      {
        instanceId: 'sandbox',
        keycloakSubject: 'editor',
        activeOrganizationId: 'org',
      },
      command,
      access
    );
  });
});

describe('App configuration variant authorization', () => {
  const selection = { id: '42', revision: 'r1' };
  const deletion = { ...selection, operation: 'delete' } as const;

  it('requires broader permissions than editing settings', async () => {
    expect(await changeAppConfigurationVariant(request, deletion)).toEqual({
      ok: false,
      error: 'denied',
    });
    expect(state.lock).not.toHaveBeenCalled();
    expect(state.changeVariant).not.toHaveBeenCalled();
  });

  it('runs under the same tenant lock as a settings update', async () => {
    state.permissions.mockResolvedValue({
      ok: true,
      permissions: [
        permission('read'),
        permission('update'),
        { action: 'integration.manage', resourceType: 'integration', accessScope: 'all' },
      ],
    });
    state.changeVariant.mockResolvedValue({ status: 'deleted' });
    expect(await changeVariantAction({ data: deletion })).toEqual({
      ok: true,
      data: { status: 'deleted' },
    });
    expect(state.lock).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'sandbox',
        referenceId: 'app-configuration',
      })
    );
    expect(state.changeVariant).toHaveBeenCalledWith(
      { instanceId: 'sandbox', keycloakSubject: 'editor', activeOrganizationId: 'org' },
      deletion,
      access
    );
  });
});

describe('App configuration read endpoints', () => {
  const session = {
    instanceId: 'sandbox',
    keycloakSubject: 'editor',
    activeOrganizationId: 'org',
  };

  it('returns the authorized list without caching the response', async () => {
    state.list.mockResolvedValue([]);
    state.permissions.mockResolvedValue({ ok: true, permissions: [permission('read')] });

    expect(await readAction({ data: {} })).toEqual({ ok: true, data: [] });
    expect(state.list).toHaveBeenCalledWith(session, access);
    expect(state.setResponseHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(state.lock).not.toHaveBeenCalled();
  });

  it('reads the exact ID and rejects an invalid selection before contacting the Mainserver', async () => {
    state.read.mockResolvedValue(null);

    await expect(readAction({ data: { id: 'invalid' } })).rejects.toThrow();
    expect(state.read).not.toHaveBeenCalled();
    expect(await readAction({ data: { id: '42' } })).toEqual({ ok: true, data: null });
    expect(state.read).toHaveBeenCalledWith(session, '42', access);
  });

  it('reports an unavailable permission check without calling the Mainserver', async () => {
    state.permissions.mockResolvedValue({ ok: false });

    expect(await readAction({ data: {} })).toEqual({ ok: false, error: 'failed' });
    expect(state.list).not.toHaveBeenCalled();
  });
});

describe('App configuration field scopes', () => {
  const weather = (operation: 'read' | 'update') => ({
    action: 'weather.appConfiguration.' + operation,
    resourceType: 'weather.appConfiguration',
    accessScope: 'all',
  });
  const grant = (...permissions: ReturnType<typeof weather>[]) =>
    state.permissions.mockResolvedValue({ ok: true, permissions });
  const document = {
    id: '42',
    name: 'globalSettings',
    version: null,
    updatedAt: '2026-12-01',
    revision: 'r1',
    canCopy: false,
    fields: {
      alternativeLocation: { state: 'missing' },
      tileTitleLines: { state: 'value', value: 2 },
      weatherAlerts: { state: 'value', value: true },
      waterTemperatureUrl: { state: 'missing' },
      waterTemperatureSecret: { state: 'set' },
    },
  } as const;
  const weatherCommand: AppConfigurationSave = {
    id: '42',
    baselineRevision: 'r1',
    baseline: { weatherAlerts: { state: 'missing' } },
    changes: { weatherAlerts: { set: true } },
  };
  const rejected = (reason: string) => ({ ok: true, data: { status: 'rejected', reason } });

  it('hides weather fields from general settings rights', async () => {
    state.read.mockResolvedValue(document);
    expect(await readAction({ data: { id: '42' } })).toEqual({
      ok: true,
      data: {
        ...document,
        // „Alternative Standortwahl“ belongs to Allgemein (contract, decision 1).
        fields: { tileTitleLines: document.fields.tileTitleLines },
      },
    });
    expect(await saveAppConfiguration(request, weatherCommand)).toEqual(
      rejected('forbiddenField')
    );
    expect(state.save).not.toHaveBeenCalled();
  });

  it('shows only weather fields with the weather read right and refuses saving', async () => {
    grant(weather('read'));
    state.read.mockResolvedValue(document);
    const result = await readAction({ data: { id: '42' } });
    expect(
      result.ok && result.data && !Array.isArray(result.data) && 'fields' in result.data
        ? result.data.fields
        : undefined
    ).toEqual({
      weatherAlerts: document.fields.weatherAlerts,
      waterTemperatureUrl: document.fields.waterTemperatureUrl,
      waterTemperatureSecret: document.fields.waterTemperatureSecret,
    });
    expect(await saveAppConfiguration(request, weatherCommand)).toEqual(
      rejected('forbiddenField')
    );
  });

  it('lets weather rights change only weather fields and strips other fields from results', async () => {
    grant(weather('read'), weather('update'));
    state.save.mockResolvedValue({ status: 'review', document, conflicts: ['weatherAlerts'] });
    const result = await saveAppConfiguration(request, weatherCommand);
    expect(
      result.ok && result.data.status === 'review' && Object.keys(result.data.document.fields ?? {})
    ).toEqual(['weatherAlerts', 'waterTemperatureUrl', 'waterTemperatureSecret']);
  });

  it.each([
    [
      'a field outside the scope',
      { ...weatherCommand, changes: { weatherAlerts: { set: true }, tileTitleLines: { set: 3 } } },
    ],
    [
      'a conflict decision outside the scope',
      { ...weatherCommand, choices: { tileTitleLines: 'studio' } } as AppConfigurationSave,
    ],
    [
      'a baseline field outside the scope',
      {
        ...weatherCommand,
        baseline: { ...weatherCommand.baseline, tileTitleLines: { state: 'missing' } },
      } as AppConfigurationSave,
    ],
  ])('rejects a mixed request with %s completely', async (_case, mixed) => {
    grant(weather('read'), weather('update'));
    expect(await saveAppConfiguration(request, mixed)).toEqual(rejected('forbiddenField'));
    expect(state.save).not.toHaveBeenCalled();
  });

  it('lists and opens only files of document types with a readable field', async () => {
    grant(weather('read'));
    state.list.mockResolvedValue([]);
    await readAction({ data: {} });
    expect(state.list).toHaveBeenCalledWith(expect.anything(), { ...access, allFiles: false });
    await readAction({ data: { id: '42' } });
    expect(state.read).toHaveBeenCalledWith(expect.anything(), '42', { ...access, allFiles: false });
    state.plugin.mockResolvedValue({ allowed: false });
    await expect(readAction({ data: {} })).resolves.toEqual({ ok: false, error: 'denied' });
  });

  it('checks weather rights only when the weather module is active for the tenant', async () => {
    grant(weather('read'), weather('update'));
    state.plugin.mockImplementation(async (_instance: string, pluginId: string) => ({
      allowed: pluginId !== 'weather',
    }));
    state.permissions.mockResolvedValue({
      ok: true,
      permissions: [permission('read'), weather('read'), weather('update')],
    });
    expect(await saveAppConfiguration(request, weatherCommand)).toEqual(
      rejected('pluginInactive')
    );
    expect(state.save).not.toHaveBeenCalled();
    expect(state.plugin).toHaveBeenCalledWith('sandbox', 'weather');
  });
});

describe('App configuration places scope (#2190)', () => {
  const poi = (operation: string) => ({
    action: 'poi.' + operation,
    resourceType: 'poi.' + operation.split('.')[0],
    accessScope: 'all',
  });
  const grant = (...permissions: { action: string }[]) =>
    state.permissions.mockResolvedValue({ ok: true, permissions });
  const document = {
    id: '42',
    name: 'globalSettings',
    version: null,
    updatedAt: '2026-12-01',
    revision: 'r1',
    canCopy: false,
    fields: {
      alternativeLocation: { state: 'missing' },
      tileTitleLines: { state: 'value', value: 2 },
      weatherAlerts: { state: 'value', value: true },
      placesOpenStatus: { state: 'missing' },
      placesGroupOpeningTimes: { state: 'null' },
    },
  } as const;
  const placesCommand: AppConfigurationSave = {
    id: '42',
    baselineRevision: 'r1',
    baseline: { placesOpenStatus: { state: 'missing' } },
    changes: { placesOpenStatus: { set: false } },
  };
  const rejected = (reason: string) => ({ ok: true, data: { status: 'rejected', reason } });
  const fieldsOf = (result: Awaited<ReturnType<typeof readAction>>) =>
    result.ok && result.data && !Array.isArray(result.data) && 'fields' in result.data
      ? result.data.fields
      : undefined;

  it('shows only the places fields with the places read right and refuses saving', async () => {
    grant(poi('appConfiguration.read'));
    state.read.mockResolvedValue(document);
    expect(fieldsOf(await readAction({ data: { id: '42' } }))).toEqual({
      placesOpenStatus: document.fields.placesOpenStatus,
      placesGroupOpeningTimes: document.fields.placesGroupOpeningTimes,
    });
    expect(await saveAppConfiguration(request, placesCommand)).toEqual(rejected('forbiddenField'));
    expect(state.save).not.toHaveBeenCalled();
  });

  it('saves the places fields with read and update and strips other fields from results and conflicts', async () => {
    grant(poi('appConfiguration.read'), poi('appConfiguration.update'));
    state.save.mockResolvedValue({ status: 'saved', document });
    const result = await saveAppConfiguration(request, placesCommand);
    expect(result.ok && result.data.status === 'saved' && result.data.document.fields).toEqual({
      placesOpenStatus: document.fields.placesOpenStatus,
      placesGroupOpeningTimes: document.fields.placesGroupOpeningTimes,
    });
    expect(state.save).toHaveBeenCalledOnce();
    state.save.mockResolvedValue({ status: 'review', document, conflicts: ['placesOpenStatus'] });
    const review = await saveAppConfiguration(request, placesCommand);
    expect(
      review.ok && review.data.status === 'review' && Object.keys(review.data.document.fields ?? {})
    ).toEqual(['placesOpenStatus', 'placesGroupOpeningTimes']);
  });

  it('opens the places fields neither to App-Konfiguration nor to content rights', async () => {
    expect(await saveAppConfiguration(request, placesCommand)).toEqual(rejected('forbiddenField'));
    // Content rights alone open no field of the app configuration at all.
    grant(poi('read'), poi('update'));
    state.read.mockResolvedValue(document);
    const denied = { ok: false, error: 'denied' };
    await expect(readAction({ data: { id: '42' } })).resolves.toEqual(denied);
    expect(await saveAppConfiguration(request, placesCommand)).toEqual(denied);
    expect(state.save).not.toHaveBeenCalled();
  });

  it('rejects a mixed request with a general setting completely', async () => {
    grant(poi('appConfiguration.read'), poi('appConfiguration.update'));
    const mixed = {
      ...placesCommand,
      baseline: { ...placesCommand.baseline, tileTitleLines: { state: 'missing' } },
      changes: { placesOpenStatus: { set: false }, tileTitleLines: { set: 3 } },
    } as AppConfigurationSave;
    expect(await saveAppConfiguration(request, mixed)).toEqual(rejected('forbiddenField'));
    expect(state.save).not.toHaveBeenCalled();
  });

  it('refuses the places fields while the poi plugin is inactive for the tenant', async () => {
    state.plugin.mockImplementation(async (_instance: string, pluginId: string) => ({
      allowed: pluginId !== 'poi',
    }));
    grant(permission('read'), poi('appConfiguration.read'), poi('appConfiguration.update'));
    expect(await saveAppConfiguration(request, placesCommand)).toEqual(rejected('pluginInactive'));
    expect(state.save).not.toHaveBeenCalled();
    expect(state.plugin).toHaveBeenCalledWith('sandbox', 'poi');
  });
});

describe('Events field scopes (events, tasks 1.5)', () => {
  const events = (operation: 'read' | 'update') => ({
    action: 'events.appConfiguration.' + operation,
    resourceType: 'events.appConfiguration',
    accessScope: 'all',
  });
  const content = (operation: 'read' | 'update') => ({
    action: 'events.' + operation,
    resourceType: 'events',
    accessScope: 'all',
  });
  const grant = (...permissions: ReturnType<typeof events>[]) =>
    state.permissions.mockResolvedValue({ ok: true, permissions });
  const document = {
    id: '42',
    name: 'globalSettings',
    version: null,
    updatedAt: '2026-12-01',
    revision: 'r1',
    canCopy: false,
    fields: {
      tileTitleLines: { state: 'value', value: 2 },
      weatherAlerts: { state: 'missing' },
      eventsLimit: { state: 'value', value: 15 },
    },
    derived: { eventsHomeSectionHidden: true },
  } as const;
  const eventsCommand: AppConfigurationSave = {
    id: '42',
    baselineRevision: 'r1',
    baseline: { eventsLimit: { state: 'value', value: 15 } },
    changes: { eventsLimit: { set: 20 } },
  };
  const rejected = (reason: string) => ({ ok: true, data: { status: 'rejected', reason } });
  const derivedOf = (result: Awaited<ReturnType<typeof readAction>>) =>
    result.ok && result.data && !Array.isArray(result.data) && 'fields' in result.data
      ? result.data.derived
      : 'none';

  it('denies events fields to content rights and general settings rights', async () => {
    grant(content('read'), content('update'), permission('read'), permission('update'));
    expect(await saveAppConfiguration(request, eventsCommand)).toEqual(rejected('forbiddenField'));
    expect(state.save).not.toHaveBeenCalled();
  });

  it('returns only events fields and their derived value with the events read right', async () => {
    grant(events('read'));
    state.read.mockResolvedValue(document);
    expect(await readAction({ data: { id: '42' } })).toEqual({
      ok: true,
      data: { ...document, fields: { eventsLimit: document.fields.eventsLimit } },
    });
    expect(await saveAppConfiguration(request, eventsCommand)).toEqual(rejected('forbiddenField'));
  });

  it('hides the derived value without an events read right', async () => {
    grant(permission('read'));
    state.read.mockResolvedValue(document);
    expect(derivedOf(await readAction({ data: { id: '42' } }))).toEqual({});
  });

  it('drops an unknown derived name instead of failing', async () => {
    grant(events('read'));
    state.read.mockResolvedValue({ ...document, derived: { somethingElse: true } });
    expect(derivedOf(await readAction({ data: { id: '42' } }))).toEqual({});
  });

  it('filters the derived value in conflict results too', async () => {
    grant(permission('read'), permission('update'));
    state.save.mockResolvedValue({ status: 'review', document, conflicts: ['tileTitleLines'] });
    const result = await saveAppConfiguration(request, command);
    expect(result.ok && result.data.status === 'review' && result.data.document.derived).toEqual({});
  });

  it('lets events rights change only events fields', async () => {
    grant(events('read'), events('update'));
    state.save.mockResolvedValue({ status: 'saved', document });
    const result = await saveAppConfiguration(request, eventsCommand);
    expect(result.ok && result.data.status === 'saved' && result.data.document).toEqual({
      ...document,
      fields: { eventsLimit: document.fields.eventsLimit },
    });
    // Module rights alone reach only their document type (contract, decision 12).
    expect(state.save).toHaveBeenCalledWith(expect.anything(), eventsCommand, {
      ...access,
      allFiles: false,
    });
  });

  it('rejects a mixed request with a foreign field or a foreign choice', async () => {
    grant(events('read'), events('update'));
    expect(
      await saveAppConfiguration(request, {
        ...eventsCommand,
        changes: { ...eventsCommand.changes, tileTitleLines: { set: 3 } },
      })
    ).toEqual(rejected('forbiddenField'));
    expect(
      await saveAppConfiguration(request, { ...eventsCommand, choices: { weatherAlerts: 'studio' } })
    ).toEqual(rejected('forbiddenField'));
    expect(state.save).not.toHaveBeenCalled();
  });

  it('rejects events changes when the events plugin is inactive', async () => {
    // The workspace right keeps the request readable, so the inactive plugin is the reason.
    state.permissions.mockResolvedValue({
      ok: true,
      permissions: [permission('read'), events('read'), events('update')],
    });
    state.plugin.mockImplementation(async (_instance: string, plugin: string) => ({
      allowed: plugin !== 'events',
    }));
    expect(await saveAppConfiguration(request, eventsCommand)).toEqual(rejected('pluginInactive'));
    expect(state.save).not.toHaveBeenCalled();
  });

  it('keeps the shared settings page working when the file also holds events fields', async () => {
    state.save.mockResolvedValue({ status: 'saved', document });
    const result = await saveAppConfiguration(request, command);
    expect(result.ok && result.data.status === 'saved' && result.data.document.fields).toEqual({
      tileTitleLines: document.fields.tileTitleLines,
    });
  });
});

describe('Voucher field scopes (vouchers, task 2.3)', () => {
  const vouchers = (operation: string) => ({
    action: 'vouchers.' + operation,
    resourceType: 'vouchers.' + operation.split('.')[0],
    accessScope: 'all',
  });
  const weather = (operation: string) => ({
    action: 'weather.' + operation,
    resourceType: 'weather.' + operation.split('.')[0],
    accessScope: 'all',
  });
  const grant = (...permissions: { action: string }[]) =>
    state.permissions.mockResolvedValue({ ok: true, permissions });
  const tiles = { state: 'value', value: [] } as const;
  const voucherCommand = {
    id: '9',
    baselineRevision: 'r1',
    baseline: { voucherTiles: tiles },
    changes: { voucherTiles: { tiles: [{ origin: 0, changes: { title: { set: 'Neu' } } }] } },
  } as unknown as AppConfigurationSave;
  const rejected = (reason: string) => ({ ok: true, data: { status: 'rejected', reason } });

  it('saves with the voucher rights, also with a decision for one tile key, and passes only voucherHome', async () => {
    grant(vouchers('appConfiguration.read'), vouchers('appConfiguration.update'));
    state.save.mockResolvedValue({ status: 'saved', document: { id: '9', fields: { voucherTiles: tiles } } });
    const decided = { ...voucherCommand, choices: { 'voucherTiles[0].title': 'studio' as const } };
    expect(await saveAppConfiguration(request, decided)).toMatchObject({ ok: true, data: { status: 'saved' } });
    expect(state.save.mock.calls[0]?.[2]).toEqual({ allFiles: false, documents: ['voucherHome'] });
  });

  it('allows only reading with the voucher read right', async () => {
    grant(vouchers('appConfiguration.read'));
    expect(await saveAppConfiguration(request, voucherCommand)).toEqual(rejected('forbiddenField'));
    expect(
      await saveAppConfiguration(request, {
        ...voucherCommand,
        changes: {},
        choices: { 'voucherTiles[0].title': 'mainserver' },
      })
    ).toEqual(rejected('forbiddenField'));
    expect(state.save).not.toHaveBeenCalled();
  });

  it('opens voucherHome neither to weather nor to App-Konfiguration rights, and globalSettings not to voucher rights', async () => {
    grant(weather('appConfiguration.read'), weather('appConfiguration.update'));
    expect(await saveAppConfiguration(request, voucherCommand)).toEqual(rejected('forbiddenField'));
    grant(permission('read'), permission('update'));
    expect(await saveAppConfiguration(request, voucherCommand)).toEqual(rejected('forbiddenField'));
    grant(vouchers('appConfiguration.read'), vouchers('appConfiguration.update'));
    expect(await saveAppConfiguration(request, command)).toEqual(rejected('forbiddenField'));
    expect(state.save).not.toHaveBeenCalled();
  });

  it('refuses the voucher fields while the vouchers plugin is inactive', async () => {
    state.plugin.mockImplementation(async (_instance: string, pluginId: string) => ({
      allowed: pluginId !== 'vouchers',
    }));
    // Without any other readable field the request is refused as a whole.
    grant(vouchers('appConfiguration.read'), vouchers('appConfiguration.update'));
    expect(await saveAppConfiguration(request, voucherCommand)).toEqual({ ok: false, error: 'denied' });
    grant(permission('read'), vouchers('appConfiguration.read'), vouchers('appConfiguration.update'));
    expect(await saveAppConfiguration(request, voucherCommand)).toEqual(rejected('pluginInactive'));
    expect(state.save).not.toHaveBeenCalled();
    expect(state.plugin).toHaveBeenCalledWith('sandbox', 'vouchers');
  });
});

describe('News field scopes (news, task 0.10)', () => {
  const right = (plugin: string, operation: string) => ({
    action: `${plugin}.appConfiguration.${operation}`,
    resourceType: `${plugin}.appConfiguration`,
    accessScope: 'all',
  });
  const grant = (...permissions: { action: string }[]) =>
    state.permissions.mockResolvedValue({ ok: true, permissions });
  const fields = {
    newsLimit: { state: 'value', value: 15 },
    newsSections: { state: 'missing' },
    tileTitleLines: { state: 'value', value: 2 },
    waterTemperatureUrl: { state: 'missing' },
  };
  const newsCommand = {
    id: '2',
    baselineRevision: 'r1',
    baseline: { newsLimit: fields.newsLimit, newsSections: fields.newsSections },
    changes: {
      newsLimit: { set: 20 },
      newsSections: { set: [{ origin: null, title: 'A', titleDetail: 'B' }] },
    },
  } as unknown as AppConfigurationSave;
  const rejected = (reason: string) => ({ ok: true, data: { status: 'rejected', reason } });

  it('answers a reader with only the news fields and the home screen hint', async () => {
    grant(right('news', 'read'));
    const derived = { newsHomeOverride: true, eventsHomeSectionHidden: true };
    state.read.mockResolvedValue({ id: '2', fields, derived });
    expect(await readAction({ data: { id: '2' } })).toEqual({
      ok: true,
      data: {
        id: '2',
        fields: { newsLimit: fields.newsLimit, newsSections: fields.newsSections },
        derived: { newsHomeOverride: true },
      },
    });
  });

  it('saves with both rights, but not with the read right alone', async () => {
    grant(right('news', 'read'), right('news', 'update'));
    state.save.mockResolvedValue({ status: 'saved', document: { id: '2', fields } });
    expect(await saveAppConfiguration(request, newsCommand)).toMatchObject({
      ok: true,
      data: { status: 'saved' },
    });
    grant(right('news', 'read'));
    state.save.mockClear();
    expect(await saveAppConfiguration(request, newsCommand)).toEqual(rejected('forbiddenField'));
    expect(state.save).not.toHaveBeenCalled();
  });

  it('refuses a mixed request, other module rights and content rights', async () => {
    grant(right('news', 'read'), right('news', 'update'));
    const mixed = {
      ...newsCommand,
      changes: { newsLimit: { set: 20 }, tileTitleLines: { set: 4 } },
    } as AppConfigurationSave;
    expect(await saveAppConfiguration(request, mixed)).toEqual(rejected('forbiddenField'));
    grant(right('weather', 'read'), right('weather', 'update'));
    expect(await saveAppConfiguration(request, newsCommand)).toEqual(rejected('forbiddenField'));
    grant({ action: 'news.read' }, { action: 'news.update' });
    expect(await saveAppConfiguration(request, newsCommand)).toEqual({ ok: false, error: 'denied' });
    expect(state.save).not.toHaveBeenCalled();
  });

  it('refuses the news fields while the news plugin is inactive', async () => {
    state.plugin.mockImplementation(async (_instance: string, pluginId: string) => ({
      allowed: pluginId !== 'news',
    }));
    grant(right('weather', 'read'), right('news', 'read'), right('news', 'update'));
    expect(await saveAppConfiguration(request, newsCommand)).toEqual(rejected('pluginInactive'));
    expect(state.save).not.toHaveBeenCalled();
  });
});

describe('Allgemein: page save over two documents (general, task 2.5)', () => {
  const right = (plugin: string, operation: string) => ({
    action: `${plugin}.appConfiguration.${operation}`,
    resourceType: `${plugin}.appConfiguration`,
    accessScope: 'all',
  });
  const grant = (...permissions: { action: string }[]) =>
    state.permissions.mockResolvedValue({ ok: true, permissions });
  const page = {
    leadId: '1',
    saves: [
      {
        id: '1',
        baselineRevision: 'g1',
        baseline: { onboarding: { state: 'missing' } },
        changes: { onboarding: { set: true } },
      },
      {
        id: '2',
        baselineRevision: 'i1',
        baseline: { introSlides: { state: 'value', value: [] } },
        changes: { introSlides: { set: [] } },
      },
    ],
  } as unknown as Parameters<typeof saveAppConfigurationPage>[1];
  // Every save is named; the refused one first, the others unprocessed (contract, decision 11).
  const rejectedPage = (reason: string, ids = ['1', '2']) => ({
    ok: true,
    data: {
      documents: ids.map((id, index) => ({
        id,
        result: index === 0 ? { status: 'rejected', reason } : { status: 'unprocessed' },
      })),
    },
  });

  it('saves both documents with the Allgemein rights and passes their document types', async () => {
    grant(right('app-general', 'read'), right('app-general', 'update'));
    state.savePage.mockResolvedValue({
      documents: [
        { id: '1', result: { status: 'saved', document: { id: '1', fields: { onboarding: { state: 'value', value: true }, tileTitleLines: { state: 'missing' } } } } },
        { id: '2', result: { status: 'unprocessed' } },
      ],
    });
    expect(await savePageAction({ data: page })).toEqual({
      ok: true,
      data: {
        documents: [
          { id: '1', result: { status: 'saved', document: { id: '1', fields: { onboarding: { state: 'value', value: true } } } } },
          { id: '2', result: { status: 'unprocessed' } },
        ],
      },
    });
    expect(state.savePage).toHaveBeenCalledWith(
      { instanceId: 'sandbox', keycloakSubject: 'editor', activeOrganizationId: 'org' },
      page,
      { allFiles: false, documents: ['globalSettings', 'appIntroSlides'] }
    );
  });

  it('refuses the read right alone, workspace rights and other module rights', async () => {
    for (const permissions of [
      [right('app-general', 'read')],
      [permission('read'), permission('update')],
      [right('weather', 'read'), right('weather', 'update')],
    ]) {
      grant(...permissions);
      expect(await saveAppConfigurationPage(request, page)).toEqual(rejectedPage('forbiddenField'));
    }
    expect(state.savePage).not.toHaveBeenCalled();
  });

  it('refuses a request with a field of another plugin as a whole', async () => {
    grant(right('app-general', 'read'), right('app-general', 'update'));
    const mixed = {
      ...page,
      saves: [{ ...page.saves[0], changes: { onboarding: { set: true }, tileTitleLines: { set: 3 } } }],
    } as typeof page;
    expect(await saveAppConfigurationPage(request, mixed)).toEqual(
      rejectedPage('forbiddenField', ['1'])
    );
    expect(state.savePage).not.toHaveBeenCalled();
  });

  it('refuses the Allgemein fields while the plugin is inactive', async () => {
    state.plugin.mockImplementation(async (_instance: string, plugin: string) => ({
      allowed: plugin !== 'app-general',
    }));
    grant(permission('read'), right('app-general', 'read'), right('app-general', 'update'));
    expect(await saveAppConfigurationPage(request, page)).toEqual(rejectedPage('pluginInactive'));
    expect(state.savePage).not.toHaveBeenCalled();
  });
});

describe('Allgemein: names of the HTML pages for the privacy file (general, decision 12)', () => {
  const right = (action: string) => ({ action, resourceType: action, accessScope: 'all' });
  const grant = (...actions: string[]) =>
    state.permissions.mockResolvedValue({ ok: true, permissions: actions.map(right) });

  it('lists each name once, sorted, without IDs or contents, for the Allgemein read right', async () => {
    grant('app-general.appConfiguration.read');
    state.staticPages.mockResolvedValue([
      { id: '9', name: 'impressum', version: null, updatedAt: null, createdAt: null },
      { id: '3', name: 'datenschutz', version: '5.0.0', updatedAt: null, createdAt: null },
      { id: '4', name: 'datenschutz', version: null, updatedAt: null, createdAt: null },
    ]);
    expect(await htmlPagesAction({ data: {} })).toEqual({
      ok: true,
      data: ['datenschutz', 'impressum'],
    });
  });

  it('refuses callers without the Allgemein read right, also with static page or workspace rights', async () => {
    for (const actions of [
      ['static-pages.read'],
      ['application-workspace.settings.read'],
      ['weather.appConfiguration.read'],
    ]) {
      grant(...actions);
      expect(await htmlPagesAction({ data: {} })).toEqual({ ok: false, error: 'denied' });
    }
    expect(state.staticPages).not.toHaveBeenCalled();
  });
});
