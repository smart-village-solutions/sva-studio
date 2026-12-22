import {
  appConfigurationPageSaveSchema,
  type AppConfigurationPageResult,
  type AppConfigurationPageSave,
} from '../../app-configuration-page.js';
import type { AppConfigurationRecord, AppConfigurationSave } from '../../app-configuration.js';
import { appConfigurationFollowers } from '../../app-configuration-documents.js';
import { appConfigurationDocumentOf } from '../../app-configuration-register.js';
import { resolveFollowerVariant } from '../../app-version-ranges.js';
import type {
  SvaMainserverConnectionInput as Connection,
  SvaMainserverInstanceConfig as Config,
} from '../../types.js';
import { validateAppConfigurationChanges } from '../app-configuration-reconciliation.js';
import type {
  AppConfigurationAccess,
  Planned,
  Read,
  SaveStep,
  Stored,
  planSave as PlanSave,
  writeAndConfirm as WriteAndConfirm,
} from './service-app-configuration.js';

/**
 * Several documents with one save (contract, decision 11): checks and plans every document before
 * the first write, then writes the lead first and the follow documents after it, each with its
 * revision and a readback. The first write that fails or stays unconfirmed ends the sequence.
 */

type PageResult = AppConfigurationPageResult['documents'][number]['result'];
export type WriteArgs = [SaveStep, Stored, string];
export type PageSaveArgs = [Connection, AppConfigurationPageSave, AppConfigurationAccess];
type Refusal = { index: number; result: PageResult };
type PageDeps = {
  read: Read;
  list: (input: Connection, config: Config) => Promise<readonly AppConfigurationRecord[]>;
  loadConfig: (input: Connection) => Promise<Config>;
  /** Whether the caller may open a file of this name (contract, decision 3). */
  allowed: (access: AppConfigurationAccess, name: string) => boolean;
  /** Planning and writing of one document, shared with the single save. */
  plan: typeof PlanSave;
  write: (...args: WriteArgs) => ReturnType<typeof WriteAndConfirm>;
};
const foreignDocument = { status: 'rejected', reason: 'foreignDocument' } as const;
const documentRangeMismatch = { status: 'rejected', reason: 'documentRangeMismatch' } as const;

/**
 * The variant of one follow document: exactly the one the server picks for the lead variant
 * (contract, decisions 3 and 11).
 */
const bindFollower = (
  records: readonly AppConfigurationRecord[],
  lead: { id: string; name: string; type: string },
  save: AppConfigurationSave,
  type: string
): PageResult | undefined => {
  if (appConfigurationFollowers[type] !== lead.type) return foreignDocument;
  const follower = resolveFollowerVariant(records, lead.name, lead.id, type);
  if (follower.status === 'mismatch') return documentRangeMismatch;
  if (follower.status !== 'matched' && follower.status !== 'allVersions') return foreignDocument;
  return follower.range.id === save.id ? undefined : foreignDocument;
};

/** One save per document type, the lead no follow document, each follower bound to the lead. */
const bindPage = (
  records: readonly AppConfigurationRecord[],
  leadId: string,
  saves: readonly AppConfigurationSave[],
  readable: (name: string) => boolean
): Refusal | undefined => {
  const lead = records.find((record) => record.id === leadId);
  const leadType = lead && appConfigurationDocumentOf(lead.name);
  if (!lead || !leadType || appConfigurationFollowers[leadType] || !readable(lead.name))
    return { index: 0, result: foreignDocument };
  const seen = new Set<string>();
  for (const [index, save] of saves.entries()) {
    const record = records.find(({ id }) => id === save.id);
    const type = record && appConfigurationDocumentOf(record.name);
    if (!type || seen.has(type)) return { index, result: foreignDocument };
    seen.add(type);
    if (save.id === leadId) continue;
    const refused = bindFollower(
      records,
      { id: leadId, name: lead.name, type: leadType },
      save,
      type
    );
    if (refused) return { index, result: refused };
  }
  return undefined;
};

const validateAll = (saves: readonly AppConfigurationSave[]) => {
  const validated: AppConfigurationSave[] = [];
  for (const [index, save] of saves.entries()) {
    const validation = validateAppConfigurationChanges(save);
    if (validation.status === 'invalid') return { refusal: { index, result: validation } };
    validated.push(validation.input);
  }
  return { validated };
};

/** Plans every document; the first answer other than a write or „unchanged“ stops the page. */
const planAll = async (
  deps: PageDeps,
  step: { input: Connection; config: Config },
  records: readonly AppConfigurationRecord[],
  saves: readonly AppConfigurationSave[],
  access: AppConfigurationAccess
) => {
  const planned: Planned[] = [];
  for (const [index, save] of saves.entries()) {
    const plan = await deps.plan(
      { ...step, read: deps.read, data: save },
      async () => records,
      access,
      true
    );
    if ('result' in plan && plan.result.status !== 'saved')
      return { refusal: { index, result: plan.result } };
    planned.push(plan);
  }
  return { planned };
};

/** Writes in order; a failed or unconfirmed write ends the sequence, confirmed writes stay. */
const writeAll = async (
  deps: PageDeps,
  step: { input: Connection; config: Config },
  planned: readonly Planned[],
  saves: readonly AppConfigurationSave[]
) => {
  const results: PageResult[] = [];
  for (const [index, plan] of planned.entries()) {
    if ('result' in plan) {
      results.push(plan.result);
      continue;
    }
    const data = saves[index] as AppConfigurationSave;
    const result = await deps.write({ ...step, read: deps.read, data }, plan.entry, plan.content);
    results.push(result);
    if (result.status !== 'saved') break;
  }
  return results;
};

export const saveAppConfigurationPage = async (
  deps: PageDeps,
  input: Connection,
  data: AppConfigurationPageSave,
  access: AppConfigurationAccess
): Promise<AppConfigurationPageResult> => {
  const parsed = appConfigurationPageSaveSchema.parse(data);
  const ordered = [...parsed.saves].sort(
    (left, right) => Number(right.id === parsed.leadId) - Number(left.id === parsed.leadId)
  );
  const answer = (results: readonly (PageResult | undefined)[]) => ({
    documents: ordered.map(({ id }, index) => ({
      id,
      result: results[index] ?? ({ status: 'unprocessed' } as const),
    })),
  });
  const stopAt = ({ index, result }: Refusal) => {
    const results: PageResult[] = [];
    results[index] = result;
    return answer(results);
  };
  const { validated, refusal } = validateAll(ordered);
  if (refusal) return stopAt(refusal);
  const config = await deps.loadConfig(input);
  const records = await deps.list(input, config);
  const refused = bindPage(records, parsed.leadId, validated, (name) =>
    deps.allowed(access, name)
  );
  if (refused) return stopAt(refused);
  const step = { input, config };
  const plans = await planAll(deps, step, records, validated, access);
  if (plans.refusal) return stopAt(plans.refusal);
  return answer(await writeAll(deps, step, plans.planned, validated));
};
