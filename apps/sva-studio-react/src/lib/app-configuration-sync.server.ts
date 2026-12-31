import {
  appConfigurationFieldAccess,
  appConfigurationReadAccess,
  appConfigurationVariantAccess,
} from './app-configuration-access';
import {
  resolveEffectivePermissions,
  evaluateTenantPluginAccess,
  readConfiguredPluginTenantAccess,
  validateCsrf,
  withAuthenticatedUser,
  withExternalContentMutationLock,
} from '@sva/auth-runtime/server';
import {
  appConfigurationDerivedFields,
  appConfigurationFields,
  appConfigurationRegister,
  serviceTiles,
} from '@sva/sva-mainserver/app-configuration';
import type {
  AppConfigurationDocument,
  AppConfigurationField,
  AppConfigurationFields,
  AppConfigurationPageResult,
  AppConfigurationPageSave,
  AppConfigurationRecord,
  AppConfigurationRejectReason,
  AppConfigurationSave,
  AppConfigurationSyncResult,
  AppConfigurationVariantCommand,
  AppConfigurationVariantResult,
} from '@sva/sva-mainserver';

type ReadCommand = { id?: string };
type Result<T> = { ok: true; data: T } | { ok: false; error: 'denied' | 'failed' };
type Connection = Parameters<
  typeof import('@sva/sva-mainserver/server').listSvaMainserverAppConfiguration
>[0];
type Requirement = Parameters<typeof evaluateTenantPluginAccess>[0]['requirement'];
/** What the caller may do, field by field (module contract, decision 2). */
type Grants = {
  read: ReadonlySet<AppConfigurationField>;
  update: ReadonlySet<AppConfigurationField>;
  /** Fields whose plugin is not active for the tenant. */
  inactive: ReadonlySet<AppConfigurationField>;
  /** Document types with at least one readable field. */
  documents: string[];
  /** The App-Konfiguration right: every JSON file of the tenant may be listed and opened. */
  allFiles: boolean;
  variants: boolean;
};
type Operation<T> = {
  writing: boolean;
  allowed: (grants: Grants) => boolean;
  /** An answer that ends the request before the Mainserver is contacted. */
  refuse?: (grants: Grants) => T | undefined;
  execute: (input: Connection, grants: Grants) => Promise<T>;
  // Removes every field the caller may not read, including from conflict documents.
  present: (data: T, readable: Grants['read']) => T;
};

const plugins = [
  ...new Set(appConfigurationFields.map((field) => appConfigurationRegister[field].plugin)),
];

const resolveGrants = async (
  instanceId: string,
  organizationId: string | undefined,
  permissions: Parameters<typeof evaluateTenantPluginAccess>[0]['permissions']
): Promise<Grants> => {
  const decide = (pluginId: string, requirement: Requirement) =>
    evaluateTenantPluginAccess({ requirement, instanceId, organizationId, pluginId, permissions })
      .status === 'allowed';
  const active = new Set<string>();
  for (const plugin of plugins)
    if ((await readConfiguredPluginTenantAccess(instanceId, plugin)).allowed) active.add(plugin);
  const read = new Set<AppConfigurationField>();
  const update = new Set<AppConfigurationField>();
  const inactive = new Set<AppConfigurationField>();
  for (const field of appConfigurationFields) {
    const access = appConfigurationFieldAccess(field);
    if (!active.has(access.pluginId)) {
      inactive.add(field);
      continue;
    }
    if (decide(access.pluginId, access.read)) read.add(field);
    if (decide(access.pluginId, access.update)) update.add(field);
  }
  return {
    read,
    update,
    inactive,
    documents: [...new Set([...read].map((field) => appConfigurationRegister[field].document))],
    allFiles:
      active.has('application-workspace') &&
      decide('application-workspace', appConfigurationReadAccess),
    variants:
      active.has('application-workspace') &&
      decide('application-workspace', appConfigurationVariantAccess),
  };
};

const pick = (fields: AppConfigurationFields, readable: Grants['read']): AppConfigurationFields =>
  Object.fromEntries(
    Object.entries(fields).filter(([field]) => readable.has(field as AppConfigurationField))
  );

/**
 * A derived read field is shown with the right to read any field of its plugin; unknown names are
 * dropped (module contract, decision 1).
 */
const pickDerived = (
  derived: NonNullable<AppConfigurationDocument['derived']>,
  readable: Grants['read']
) => {
  const plugins = new Set([...readable].map((field) => appConfigurationRegister[field].plugin));
  const owners: Partial<Record<string, { plugin: string }>> = appConfigurationDerivedFields;
  return Object.fromEntries(
    Object.entries(derived).filter(([name]) => {
      const owner = owners[name];
      return owner !== undefined && plugins.has(owner.plugin);
    })
  );
};

const visible = (document: AppConfigurationDocument, readable: Grants['read']) => ({
  ...document,
  fields: document.fields && pick(document.fields, readable),
  derived: document.derived && pickDerived(document.derived, readable),
});

const presentResult = <T extends AppConfigurationSyncResult | AppConfigurationVariantResult>(
  result: T,
  readable: Grants['read']
): T =>
  'document' in result ? { ...result, document: visible(result.document, readable) } : result;

const json = (data: unknown) =>
  Response.json({ ok: true, data }, { headers: { 'Cache-Control': 'no-store' } });

const run = async <T>(request: Request, operation: Operation<T>): Promise<Result<T>> => {
  const response = await withAuthenticatedUser(request, async (ctx) => {
    const instanceId = ctx.user.instanceId;
    if (!instanceId) return new Response(null, { status: 403 });
    const resolved = await resolveEffectivePermissions({
      instanceId,
      keycloakSubject: ctx.user.id,
      organizationId: ctx.activeOrganizationId,
    });
    if (!resolved.ok) return new Response(null, { status: 503 });
    const grants = await resolveGrants(instanceId, ctx.activeOrganizationId, resolved.permissions);
    if (!operation.allowed(grants)) return new Response(null, { status: 403 });
    if (operation.writing) {
      const csrf = validateCsrf(request, undefined, { allowServerFnHeader: true });
      if (csrf) return csrf;
    }
    const refused = operation.refuse?.(grants);
    if (refused !== undefined) return json(refused);
    try {
      const executeInContext = () =>
        operation.execute(
          {
            instanceId,
            keycloakSubject: ctx.user.id,
            activeOrganizationId: ctx.activeOrganizationId,
          },
          grants
        );
      const data = operation.writing
        ? await withExternalContentMutationLock({
            instanceId,
            referenceId: 'app-configuration',
            execute: executeInContext,
          })
        : await executeInContext();
      return json(operation.present(data, grants.read));
    } catch {
      const { createSdkLogger } = await import('@sva/server-runtime');
      createSdkLogger({ component: 'app-configuration' }).warn(
        'App configuration operation failed',
        { writing: operation.writing }
      );
      return new Response(null, { status: 502 });
    }
  });
  return response.ok
    ? ((await response.json()) as Result<T>)
    : { ok: false, error: response.status < 500 ? 'denied' : 'failed' };
};

const access = (grants: Grants) => ({ allFiles: grants.allFiles, documents: grants.documents });

export const readAppConfiguration = (request: Request, command: ReadCommand) =>
  run<
    | AppConfigurationDocument
    | AppConfigurationRecord[]
    | { status: 'rejected'; reason: 'foreignDocument' }
    | null
  >(request, {
    writing: false,
    allowed: (grants) => grants.read.size > 0,
    execute: async (input, grants) => {
      const { getSvaMainserverAppConfiguration, listSvaMainserverAppConfiguration } =
        await import('@sva/sva-mainserver/server');
      return command.id
        ? getSvaMainserverAppConfiguration(input, command.id, access(grants))
        : listSvaMainserverAppConfiguration(input, access(grants));
    },
    present: (data, readable) =>
      data && !Array.isArray(data) && 'fields' in data ? visible(data, readable) : data,
  });

/**
 * Baseline fields must be readable, changed fields and conflict decisions updatable. A single
 * other field rejects the whole request (module contract, decision 2).
 */
const refusal = (
  command: AppConfigurationSave,
  grants: Grants
): AppConfigurationRejectReason | undefined => {
  const named = (keys: object) => Object.keys(keys) as AppConfigurationField[];
  const read = named(command.baseline);
  // A decision for one tile key belongs to its tile list (`voucherTiles[2].title`).
  const update = [
    ...named(command.changes),
    ...(Object.keys(command.choices ?? {}).map(
      serviceTiles.fieldOfChoice
    ) as AppConfigurationField[]),
  ];
  if ([...read, ...update].some((field) => grants.inactive.has(field))) return 'pluginInactive';
  if (read.some((field) => !grants.read.has(field))) return 'forbiddenField';
  if (update.some((field) => !grants.update.has(field))) return 'forbiddenField';
  return undefined;
};

export const saveAppConfiguration = (request: Request, command: AppConfigurationSave) =>
  run<AppConfigurationSyncResult>(request, {
    writing: true,
    allowed: (grants) => grants.read.size > 0,
    refuse: (grants) => {
      const reason = refusal(command, grants);
      return reason && { status: 'rejected', reason };
    },
    execute: async (input, grants) => {
      const { saveSvaMainserverAppConfiguration } = await import('@sva/sva-mainserver/server');
      return saveSvaMainserverAppConfiguration(input, command, access(grants));
    },
    present: presentResult,
  });

/**
 * Names of the Mainserver HTML pages for the privacy file of an intro slide (general, decision 12):
 * only for readers of the slides, names only, never IDs or contents. The pages themselves stay
 * behind the rights of the content type `static-pages`.
 */
export const readAppConfigurationHtmlPages = (request: Request) =>
  run<string[]>(request, {
    writing: false,
    allowed: (grants) => grants.read.has('introSlides'),
    execute: async (input) => {
      const { listSvaMainserverStaticPages } = await import('@sva/sva-mainserver/server');
      const pages = await listSvaMainserverStaticPages(input);
      return [...new Set(pages.map(({ name }) => name))].sort((left, right) =>
        left.localeCompare(right)
      );
    },
    present: (names) => names,
  });

/**
 * Several documents with one save (contract, decision 11): every save is checked like a single
 * one, and a single refused field rejects the whole page before the Mainserver is contacted.
 */
export const saveAppConfigurationPage = (request: Request, command: AppConfigurationPageSave) =>
  run<AppConfigurationPageResult>(request, {
    writing: true,
    allowed: (grants) => grants.read.size > 0,
    refuse: (grants) => {
      const refused = command.saves.findIndex((save) => refusal(save, grants));
      if (refused < 0) return undefined;
      const reason = refusal(command.saves[refused] as AppConfigurationSave, grants);
      // Every document is named, like the service does (contract, decision 11).
      return {
        documents: command.saves.map(({ id }, index) => ({
          id,
          result:
            index === refused && reason
              ? { status: 'rejected' as const, reason }
              : { status: 'unprocessed' as const },
        })),
      };
    },
    execute: async (input, grants) => {
      const { saveSvaMainserverAppConfigurationPage } = await import('@sva/sva-mainserver/server');
      return saveSvaMainserverAppConfigurationPage(input, command, access(grants));
    },
    present: (data, readable) => ({
      documents: data.documents.map(({ id, result }) => ({
        id,
        result: result.status === 'unprocessed' ? result : presentResult(result, readable),
      })),
    }),
  });

export const changeAppConfigurationVariant = (
  request: Request,
  command: AppConfigurationVariantCommand
) =>
  run<AppConfigurationVariantResult>(request, {
    writing: true,
    allowed: (grants) => grants.variants,
    execute: async (input, grants) => {
      const { changeSvaMainserverAppConfigurationVariant } =
        await import('@sva/sva-mainserver/server');
      return changeSvaMainserverAppConfigurationVariant(input, command, access(grants));
    },
    present: presentResult,
  });
