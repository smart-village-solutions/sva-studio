import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  enqueueStudioJobWithClient,
  readConfiguredPluginTenantAccess,
  resolveMutationPrincipalContext,
  withInstanceScopedDb,
  type StudioJobExecutionRegistration,
} from '@sva/auth-runtime/server';
import type { SvaMainserverNewsItem, SvaMainserverWebUrl } from '../types.js';
import { errorJson, isResponse, json } from './content-route-core.js';
import {
  authorizeMainserverExistingContent,
  finalizeMainserverMutation,
  finalizeMainserverMutationFailure,
  type MainserverMutationActor,
} from './mutation-principal.js';
import type { ParsedNewsInput } from './news-route-input.js';
import { getSvaMainserverNews, updateSvaMainserverNews } from './service.js';

const jobTypeId = 'news.pushNotification';
const queueName = 'news-push';
type Client = Parameters<Parameters<typeof withInstanceScopedDb>[1]>[0];
type Row = {
  id: string;
  correlation_id: string;
  status: string;
  input_payload: { publication: boolean; stopped?: boolean };
  scheduled_at: Date;
  result_payload?: { plugin?: { sentAt?: string } };
};

const statusOf = (row?: Row): Record<string, string | boolean> => {
  if (!row) return {};
  if (row.status === 'cancelled') return row.input_payload.stopped ? { pushStopped: true } : {};
  if (row.status === 'succeeded')
    return {
      pushNotificationsSentAt:
        row.result_payload?.plugin?.sentAt ?? new Date(row.scheduled_at).toISOString(),
    };
  if (row.status === 'failed') return { pushFailed: true };
  return { pushScheduledAt: new Date(row.scheduled_at).toISOString() };
};

const columns = 'id, correlation_id, status, scheduled_at, input_payload, result_payload';
export const readNewsPushStates = async (
  client: Client,
  instanceId: string,
  ids: readonly string[]
) => {
  if (!ids.length) return new Map<string, ReturnType<typeof statusOf>>();

  const { rows } = await client.query<Row>(
    `SELECT DISTINCT ON (correlation_id) ${columns} FROM iam.studio_jobs
      WHERE instance_id=$1 AND source='host' AND job_type_id=$2 AND correlation_id=ANY($3::text[])
      ORDER BY correlation_id, created_at DESC`,
    [instanceId, jobTypeId, ids]
  );
  return new Map(rows.map((row) => [row.correlation_id, statusOf(row)]));
};

const enqueue = async (
  client: Client,
  actor: MainserverMutationActor,
  newsId: string,
  publishedAt: string,
  schedule: string
) => {
  const publication = schedule === 'publication';
  const runAt = new Date(publication ? Date.parse(publishedAt) + 60000 : schedule);
  if (!(runAt.getTime() > Date.parse(publishedAt))) throw new Error('news_push_invalid_schedule');
  const jobId = randomUUID();
  const { keycloakSubject, activeOrganizationId, actingPrincipalType, credentialFingerprint } =
    actor.mutationPrincipalContext;
  const payload = {
    keycloakSubject,
    activeOrganizationId,
    actingPrincipalType,
    credentialFingerprint,
    publishedAt,
    publication,
  };
  await client.query(
    `INSERT INTO iam.studio_jobs
    (id, instance_id, source, job_type_id, queue_name, status, input_payload, idempotency_key, actor_account_id, scheduled_at, correlation_id)
    VALUES ($1,$2,'host',$3,$4,'queued',$5,$6,$7,$8,$9)`,
    [
      jobId,
      actor.instanceId,
      jobTypeId,
      queueName,
      JSON.stringify(payload),
      jobId,
      actor.actorAccountId,
      runAt,
      newsId,
    ]
  );
  await enqueueStudioJobWithClient(client, {
    instanceId: actor.instanceId,
    jobId,
    queueName,
    maxAttempts: 1,
    runAt,
  });
  return { pushScheduledAt: runAt.toISOString() };
};

const lockPush = async (client: Client, instanceId: string, newsId: string) => {
  // Serialize even the first schedule, when there is no job row to lock yet.
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
    JSON.stringify([jobTypeId, instanceId, newsId]),
  ]);
  const {
    rows: [row],
  } = await client.query<Row>(
    `SELECT ${columns} FROM iam.studio_jobs
    WHERE instance_id=$1 AND source='host' AND job_type_id=$2 AND correlation_id=$3 ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
    [instanceId, jobTypeId, newsId]
  );
  return row;
};

export const scheduleCreatedNews = (
  actor: MainserverMutationActor,
  newsId: string,
  publishedAt: string,
  schedule: string
) =>
  withInstanceScopedDb(actor.instanceId, async (client) => {
    const current = await lockPush(client, actor.instanceId, newsId);
    if (current && !['failed', 'cancelled'].includes(current.status)) return statusOf(current);
    return enqueue(client, actor, newsId, publishedAt, schedule);
  });

export const withNewsPushChange = async (
  actor: MainserverMutationActor,
  newsId: string,
  existing: SvaMainserverNewsItem,
  change: Pick<ParsedNewsInput, 'visible' | 'pushSchedule'> & {
    news?: ParsedNewsInput['news'];
    deleted?: boolean;
  },
  write: () => Promise<Response>
) =>
  withInstanceScopedDb(actor.instanceId, async (client) => {
    const row = await lockPush(client, actor.instanceId, newsId);
    const send = change.news?.pushNotification === true;
    const requested = send || Boolean(change.pushSchedule);
    const conflict = async () => {
      await finalizeMainserverMutation({
        actor,
        providerOutcome: 'failed',
        reconciliationStatus: 'complete',
        completedSteps: ['provider_write_not_started'],
        contentId: newsId,
        lastErrorCode: 'news_push_conflict',
      });
      return errorJson(
        409,
        'invalid_request',
        'Der Push-Auftrag ist nicht mehr verfügbar. Bitte laden Sie die Nachricht erneut.'
      );
    };
    if (row?.status === 'running') return conflict();
    if (
      requested &&
      (existing.pushNotificationsSentAt ||
        row?.status === 'succeeded' ||
        (await getSvaMainserverNews({ ...actor, newsId })).pushNotificationsSentAt)
    )
      return conflict();
    const pending = row?.status === 'queued' || row?.status === 'retrying';
    const stopped =
      pending &&
      (change.visible === false ||
        Boolean(
          change.news && Date.parse(change.news.publishedAt) !== Date.parse(existing.publishedAt)
        ));
    if (stopped && requested) return conflict();
    const response = await write();
    if (!response.ok) return response;
    let state = statusOf(row);
    if (pending && (stopped || change.deleted || send || change.pushSchedule !== undefined)) {
      await client.query(
        `UPDATE iam.studio_jobs SET status='cancelled',finished_at=now(),updated_at=now(),
      input_payload=input_payload || $3::jsonb WHERE instance_id=$1 AND id=$2`,
        [actor.instanceId, row.id, JSON.stringify({ stopped })]
      );
      state = stopped ? { pushStopped: true } : {};
    }
    if (change.pushSchedule && change.news) {
      const saved = await response.clone().json();
      if (saved.data.pushNotificationsSentAt) return response;
      state = await enqueue(
        client,
        actor,
        newsId,
        saved.data.publishedAt ?? change.news.publishedAt,
        change.pushSchedule
      );
    }
    if (!change.news || send || !Object.keys(state).length) return response;
    const body = await response.json();
    return json({ ...body, data: { ...state, ...body.data } });
  });

const jobInput = z.object({
  keycloakSubject: z.string().min(1),
  activeOrganizationId: z.string().optional(),
  actingPrincipalType: z.enum(['user', 'organization']),
  credentialFingerprint: z.string().min(1),
  publishedAt: z.string(),
  publication: z.boolean(),
});
const urlInput = (url?: SvaMainserverWebUrl) =>
  url && { url: url.url, description: url.description };
const newsForPush = (item: SvaMainserverNewsItem) => {
  const address = item.address;
  const stripId = <T extends { readonly id?: string }>(source: T): Omit<T, 'id'> => {
    const { id, ...copy } = source;
    void id;
    return copy;
  };
  return {
    title: item.title,
    publishedAt: item.publishedAt,
    publicationDate: item.publicationDate,
    pushNotification: true,
    payload: item.payload,
    sourceUrl: urlInput(item.sourceUrl),
    address: address ? stripId(address) : undefined,
    categories: item.categories.map(({ name }) => ({ name })),
    contentBlocks: item.contentBlocks.map(({ title, intro, body, mediaContents }) => ({
      title,
      intro,
      body,
      mediaContents: mediaContents.map((media) => ({
        ...stripId(media),
        sourceUrl: urlInput(media.sourceUrl),
      })),
    })),
  };
};

export const newsPushRegistration: StudioJobExecutionRegistration = {
  source: 'host',
  jobTypeId,
  queueName,
  startPolicy: 'dedicated',
  handler: async ({ job }) => {
    const { instanceId, actorAccountId, correlationId: newsId } = job;
    const input = jobInput.parse(job.inputPayload);
    if (
      !newsId ||
      !actorAccountId ||
      job.cancelRequestedAt ||
      !(Date.parse(job.scheduledAt) <= Date.now())
    )
      throw new Error('news_push_not_due');
    if (!(await readConfiguredPluginTenantAccess(instanceId, 'news')).allowed)
      throw new Error('news_push_disabled');
    const resolved = await resolveMutationPrincipalContext({
      instanceId,
      actorAccountId,
      keycloakSubject: input.keycloakSubject,
      actingPrincipalType: input.actingPrincipalType,
      activeOrganizationId: input.activeOrganizationId,
      existingContent: true,
    });
    if (!resolved.ok || resolved.context.credentialFingerprint !== input.credentialFingerprint)
      throw new Error('news_push_principal_changed');
    const actor: MainserverMutationActor = {
      instanceId,
      actorAccountId,
      keycloakSubject: input.keycloakSubject,
      actingPrincipalType: input.actingPrincipalType,
      activeOrganizationId: input.activeOrganizationId,
      credentialFingerprint: input.credentialFingerprint,
      existingContent: true,
      operationExternalId: job.id,
      mutationPrincipalContext: resolved.context,
    };
    const item = await getSvaMainserverNews({ ...actor, newsId });
    if (item.id !== newsId) throw new Error('news_push_item_mismatch');
    if (item.pushNotificationsSentAt)
      return { resultPayload: { plugin: { sentAt: item.pushNotificationsSentAt } } };
    if (
      !item.visible ||
      Date.parse(item.publishedAt) !== Date.parse(input.publishedAt) ||
      Date.parse(item.publishedAt) >= Date.parse(job.scheduledAt)
    )
      throw new Error('news_push_publication_changed');
    const access = await authorizeMainserverExistingContent({
      actor,
      contentType: 'news.article',
      action: 'news.update',
      additionalActions: [jobTypeId],
      contentId: newsId,
      item,
      forceExactScopeAuthorization: true,
    });
    if (isResponse(access)) throw new Error('news_push_forbidden');
    try {
      const updated = await updateSvaMainserverNews({ ...actor, newsId, news: newsForPush(item) });
      const sentAt =
        updated.pushNotificationsSentAt ??
        (await getSvaMainserverNews({ ...actor, newsId })).pushNotificationsSentAt;
      if (!sentAt) throw new Error('news_push_unconfirmed');
      await finalizeMainserverMutation({
        actor,
        providerOutcome: 'succeeded',
        reconciliationStatus: 'complete',
        completedSteps: ['provider_write'],
        contentId: newsId,
        observedDataProviderId: item.dataProvider?.id,
      });
      return { resultPayload: { plugin: { sentAt } } };
    } catch (error) {
      await finalizeMainserverMutationFailure({
        actor,
        error,
        providerOutcome: 'unknown',
        completedSteps: [],
        contentId: newsId,
      });
      throw error;
    }
  },
};
