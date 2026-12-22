import { z } from 'zod';
import {
  appConfigurationIdSchema,
  appConfigurationRecordSchema,
  appConfigurationSaveSchema,
  appConfigurationVariantCommandSchema,
  type AppConfigurationVariantCommand,
  canCopyAppConfigurationName,
  type AppConfigurationDocument,
  type AppConfigurationRecord,
  type AppConfigurationSave,
  type AppConfigurationSyncResult,
} from '../../app-configuration.js';
import { appConfigurationChoiceField } from '../../app-configuration-service-tiles.js';
import { appConfigurationFollowers } from '../../app-configuration-documents.js';
import { appConfigurationDocumentOf, appConfigurationFieldsOf } from '../../app-configuration-register.js';
import { minAppVersionEffect, resolveAppVersionRanges } from '../../app-version-ranges.js';
import {
  svaMainserverStaticJsonByIdDocument,
  svaMainserverStaticJsonOverviewDocument,
  svaMainserverUpdateStaticJsonDocument,
} from '../../generated/static-content.js';
import type {
  SvaMainserverConnectionInput as Connection,
  SvaMainserverInstanceConfig as Config,
} from '../../types.js';
import {
  readAppConfigurationDerived,
  readAppConfigurationFields,
} from '../app-configuration-projection.js';
import {
  changedAppConfigurationFields,
  changedAppConfigurationMinimums,
  reconcileAppConfiguration,
  validateAppConfigurationChanges,
} from '../app-configuration-reconciliation.js';
import { allDerive, rulesFor } from '../app-configuration-rules.js';
import { SvaMainserverError } from '../errors.js';
import { changeAppConfigurationVariant } from './app-configuration-variant-operations.js';
import { saveAppConfigurationPage, type PageSaveArgs, type WriteArgs } from './service-app-configuration-page.js';
import type { createServiceContext } from './service-context.js';

const storedDocument = appConfigurationRecordSchema.extend({
  revision: z.string().min(1),
  content: z.string().nullable(),
});
const listResponse = z.object({ staticContents: z.array(appConfigurationRecordSchema) });
const readResponse = z.object({ staticContent: storedDocument.nullable() });
const updateResponse = z.object({
  createOrUpdateStaticContent: z.object({ id: appConfigurationIdSchema }),
});

type Execute = ReturnType<typeof createServiceContext>['executeGraphqlWithConfig'];
export type Stored = z.infer<typeof storedDocument>;
export type Read = (input: Connection, config: Config, id: string) => Promise<Stored | null>;
export type SaveStep = { input: Connection; config: Config; read: Read; data: AppConfigurationSave };
export type Planned = { entry: Stored; content: string } | { result: AppConfigurationSyncResult };

/**
 * Files the caller may list and open. `allFiles` (the App-Konfiguration right) covers every JSON file
 * of the tenant; otherwise only document types with a readable field, so module rights never reach
 * other files (module contract, decision 3 and implementation decision 12). Saving binds the changed fields to
 * their document type in either case.
 */
export type AppConfigurationAccess = { allFiles: boolean; documents: readonly string[] };
const foreignDocument = { status: 'rejected', reason: 'foreignDocument' } as const;
const isAllowed = (access: AppConfigurationAccess, name: string) => {
  if (access.allFiles) return true;
  const document = appConfigurationDocumentOf(name);
  return document !== undefined && access.documents.includes(document);
};

const project = ({ content, ...record }: Stored): AppConfigurationDocument => {
  const document = appConfigurationDocumentOf(record.name);
  // An unregistered file has no fields here, so the general settings form keeps showing it.
  const readable = content !== null && document !== undefined;
  return {
    ...record,
    canCopy: canCopyAppConfigurationName(record.name),
    fields: readable ? readAppConfigurationFields(content, document) : null,
    derived: readable ? readAppConfigurationDerived(content, document, allDerive()) : {},
  };
};

/** External checks of the changed modules right before the write (weather: water temperature). */
const verified = async (data: AppConfigurationSave, before: string, after: string) => {
  for (const module of rulesFor(changedAppConfigurationFields(data)))
    if (module.verify && !(await module.verify(before, after))) return false;
  return true;
};

/**
 * A change to a field that the selected variant's apps do not evaluate yet is rejected (module
 * contract, decision 7). Unreadable version numbers make every range unknown, so they reject too.
 */
const isBelowMinAppVersion = async (
  records: () => Promise<readonly AppConfigurationRecord[]>,
  entry: AppConfigurationRecord,
  data: AppConfigurationSave
) => {
  const minimums = changedAppConfigurationMinimums(data);
  if (!minimums.length) return false;
  const ranges = resolveAppVersionRanges(await records(), entry.name);
  const range = ranges.status === 'ok' && ranges.ranges.find(({ id }) => id === entry.id);
  return !range || minimums.some((minimum) => minAppVersionEffect(range, minimum) === 'none');
};

const compareAfterRevisionConflict = (
  fresh: Stored | null,
  data: AppConfigurationSave
): AppConfigurationSyncResult => {
  if (!fresh) return { status: 'missing' };
  const document = project(fresh);
  if (!document.fields || fresh.content === null) return { status: 'unsupported' };
  const comparison = reconcileAppConfiguration(fresh.content, document.fields, fresh.revision, {
    ...data,
    reviewedRevision: undefined,
    choices: undefined,
  });
  if (comparison.status === 'unsupported' || comparison.status === 'invalid') return comparison;
  return {
    status: 'review',
    document,
    conflicts: comparison.status === 'review' ? comparison.conflicts : [],
  };
};

const listConfigurations = async (
  execute: Execute,
  input: Connection,
  config: Config
) => {
  const response = await execute<unknown>(
    {
      ...input,
      document: svaMainserverStaticJsonOverviewDocument,
      operationName: 'SvaMainserverStaticJsonOverview',
    },
    config
  );
  return listResponse.parse(response).staticContents;
};

/** Checks binding, fields and minimum app version, then reconciles; no write yet. */
export const planSave = async (
  { input, config, read, data }: SaveStep,
  list: () => Promise<readonly AppConfigurationRecord[]>,
  access: AppConfigurationAccess,
  /** Follow documents are only saved with their lead (contract, decision 11). */
  asPage = false
): Promise<Planned> => {
  const entry = await read(input, config, data.id);
  if (!entry) return { result: { status: 'missing' } };
  const type = appConfigurationDocumentOf(entry.name);
  if (!isAllowed(access, entry.name) || type === undefined) return { result: foreignDocument };
  if (!asPage && appConfigurationFollowers[type]) return { result: foreignDocument };
  // Fields of another document type are refused before the file is read (contract, decision 3).
  const own = new Set<string>(appConfigurationFieldsOf(type));
  const named = [
    ...Object.keys(data.changes),
    ...Object.keys(data.choices ?? {}).map(appConfigurationChoiceField),
  ];
  if (named.some((field) => !own.has(field))) return { result: foreignDocument };
  const document = project(entry);
  if (!document.fields || entry.content === null) return { result: { status: 'unsupported' } };
  const fields = document.fields;
  if (await isBelowMinAppVersion(list, entry, data))
    return { result: { status: 'rejected', reason: 'belowMinAppVersion' } };
  const result = reconcileAppConfiguration(entry.content, fields, entry.revision, data);
  if (result.status === 'unsupported' || result.status === 'invalid' || result.status === 'rejected')
    return { result };
  if (result.status === 'review') return { result: { ...result, document } };
  if (result.content === entry.content) return { result: { status: 'saved', document } };
  if (!(await verified(data, entry.content, result.content)))
    return { result: { status: 'rejected', reason: 'checkFailed' } };
  return { entry, content: result.content };
};

/** Reads the variant again and confirms name, version and the exact written content. */
const confirmWrite = async (
  { input, config, read }: SaveStep,
  entry: Stored,
  content: string
): Promise<AppConfigurationSyncResult> => {
  try {
    const after = await read(input, config, entry.id);
    if (after?.name === entry.name && after.version === entry.version && after.content === content)
      return { status: 'saved', document: project(after) };
  } catch {
    return { status: 'unconfirmed' };
  }
  return { status: 'unconfirmed' };
};

/** Writes with the read revision; a revision conflict turns into a fresh comparison. */
export const writeAndConfirm = async (
  execute: Execute,
  step: SaveStep,
  entry: Stored,
  content: string
): Promise<AppConfigurationSyncResult> => {
  const { input, config, read, data } = step;
  try {
    const response = await execute<unknown>(
      {
        ...input,
        allowRetry: false,
        document: svaMainserverUpdateStaticJsonDocument,
        operationName: 'SvaMainserverUpdateStaticJson',
        variables: { id: entry.id, revision: entry.revision, content },
        mapErrorCode: (code) =>
          code === 'REVISION_CONFLICT'
            ? new SvaMainserverError({
                code: 'graphql_error',
                message: 'REVISION_CONFLICT',
                statusCode: 409,
              })
            : undefined,
      },
      config
    );
    if (updateResponse.parse(response).createOrUpdateStaticContent.id !== entry.id)
      return { status: 'unconfirmed' };
  } catch (error) {
    if (error instanceof SvaMainserverError && error.message === 'REVISION_CONFLICT')
      return compareAfterRevisionConflict(await read(input, config, entry.id), data);
    return { status: 'unconfirmed' };
  }
  return confirmWrite(step, entry, content);
};

export const createAppConfigurationService = (
  context: Pick<
    ReturnType<typeof createServiceContext>,
    'executeGraphqlWithConfig' | 'loadValidatedInstanceConfig'
  >
) => {
  const loadConfig = (input: Connection) =>
    context.loadValidatedInstanceConfig(input, 'load_instance_config');
  const read: Read = async (input, config, id) => {
    const response = await context.executeGraphqlWithConfig<unknown>(
      {
        ...input,
        document: svaMainserverStaticJsonByIdDocument,
        operationName: 'SvaMainserverStaticJsonById',
        variables: { id },
      },
      config
    );
    const entry = readResponse.parse(response).staticContent;
    if (entry && entry.id !== id) throw new Error('app_configuration_identity_mismatch');
    return entry;
  };

  const save = async (
    input: Connection,
    data: AppConfigurationSave,
    access: AppConfigurationAccess
  ): Promise<AppConfigurationSyncResult> => {
    const validation = validateAppConfigurationChanges(appConfigurationSaveSchema.parse(data));
    if (validation.status === 'invalid') return validation;
    const config = await loadConfig(input);
    const step = { input, config, read, data: validation.input };
    const planned = await planSave(step, () => list(input, config), access);
    if ('result' in planned) return planned.result;
    return writeAndConfirm(context.executeGraphqlWithConfig, step, planned.entry, planned.content);
  };

  function list(input: Connection, config: Config) {
    return listConfigurations(context.executeGraphqlWithConfig, input, config);
  }
  const pageDeps = {
    read,
    list,
    loadConfig,
    allowed: isAllowed,
    plan: planSave,
    write: (...args: WriteArgs) => writeAndConfirm(context.executeGraphqlWithConfig, ...args),
  };

  return {
    listAppConfiguration: async (input: Connection, access: AppConfigurationAccess) =>
      (await list(input, await loadConfig(input))).filter((record) =>
        isAllowed(access, record.name)
      ),
    changeAppConfigurationVariant: async (
      input: Connection,
      command: AppConfigurationVariantCommand,
      access: AppConfigurationAccess
    ) => {
      const validated = appConfigurationVariantCommandSchema.parse(command);
      const config = await loadConfig(input);
      return changeAppConfigurationVariant(
        {
          read: (id) => read(input, config, id),
          list: () => list(input, config),
          mutate: (operationName, document, variables) =>
            context.executeGraphqlWithConfig<unknown>(
              { ...input, allowRetry: false, operationName, document, variables },
              config
            ),
          project,
          allowed: (name) => isAllowed(access, name),
        },
        validated
      );
    },
    getAppConfiguration: async (input: Connection, id: string, access: AppConfigurationAccess) => {
      const config = await loadConfig(input);
      const entry = await read(input, config, appConfigurationIdSchema.parse(id));
      if (!entry) return null;
      return isAllowed(access, entry.name) ? project(entry) : foreignDocument;
    },
    saveAppConfiguration: save,
    saveAppConfigurationPage: (...args: PageSaveArgs) => saveAppConfigurationPage(pageDeps, ...args),
  };
};
