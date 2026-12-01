import {
  svaMainserverDestroyRecordDocument,
  type SvaMainserverDestroyRecordMutation,
} from '../generated/events-poi.js';
import {
  svaMainserverChangeNewsVisibilityDocument,
  type SvaMainserverChangeNewsVisibilityMutation,
} from '../generated/news-visibility.js';
import { errorJson, json, withMutationNotApplied } from './content-route-core.js';
import {
  authorizeMainserverExistingContent,
  finalizeMainserverMutation,
  finalizeMainserverMutationFailure,
  resolveMainserverResourceAccess,
  type MainserverMutationActor,
} from './mutation-principal.js';
import type { ServiceContext } from './service-internals/service-context.js';
import type { createTourReads } from './tour-reads.js';

type TourLifecycleOperation =
  { kind: 'visibility'; visible: boolean } | { kind: 'delete' } | { kind: 'deletion-impact' };
type TourReads = Pick<ReturnType<typeof createTourReads>, 'detail' | 'findToursSharingStops'>;

async function rejectTourDeletion(
  actor: MainserverMutationActor,
  id: string,
  observedDataProviderId: string,
  shared: boolean
) {
  const error = shared ? 'tour_delete_shared_stops' : 'tour_delete_stations_changed';
  await finalizeMainserverMutationFailure({
    actor,
    error: { code: error },
    contentId: id,
    observedDataProviderId,
  });
  return withMutationNotApplied(
    errorJson(
      409,
      error,
      shared
        ? 'Andere Touren verwenden Stationen dieser Tour.'
        : 'Die Tour hat sich geändert. Prüfen Sie die Löschung erneut.'
    )
  );
}

async function readDeletionImpact(
  actor: MainserverMutationActor,
  item: { id: string; dataProvider: { id: string; name?: string } },
  reads: Pick<ReturnType<typeof createTourReads>, 'findToursSharingStops'>,
  tourStops: readonly { id: string }[]
) {
  const { id } = item;
  const actions = ['tours.delete', 'tours.read'];
  const access = await resolveMainserverResourceAccess({
    actor,
    actions,
    contentType: 'tours.tour',
    item,
    forceExactScopeActions: actions,
  });
  if (actions.some((required) => !access[required]))
    return errorJson(403, 'forbidden', 'Die Löschvorschau ist nicht verfügbar.');
  const matches = await reads.findToursSharingStops(
    actor,
    id,
    tourStops.map(({ id }) => id)
  );
  const peerAccess = await Promise.all(
    matches.map(async (peer) => {
      const permissions = await resolveMainserverResourceAccess({
        actor,
        actions: ['tours.read'],
        contentType: 'tours.tour',
        item: { id: peer.id, dataProvider: item.dataProvider },
        forceExactScopeActions: ['tours.read'],
      });
      return permissions['tours.read'];
    })
  );
  return json({
    data: {
      otherTours: matches.filter((_, index) => peerAccess[index]),
      hasSharedStops: matches.length > 0,
    },
  });
}

async function confirmUnsharedTour(
  actor: MainserverMutationActor,
  id: string,
  reads: TourReads,
  observedDataProviderId: string,
  originalStopIds: readonly string[]
) {
  const current = await reads.detail(actor, id, true);
  const stopIds = current?.tourStops.map(({ id }) => id);
  const unchanged =
    current?.dataProvider?.id === observedDataProviderId &&
    stopIds?.length === originalStopIds.length &&
    stopIds.every((stopId) => originalStopIds.includes(stopId));
  const shared =
    unchanged && stopIds?.length
      ? (await reads.findToursSharingStops(actor, id, stopIds)).length > 0
      : false;
  return !unchanged || shared
    ? rejectTourDeletion(actor, id, observedDataProviderId, shared)
    : null;
}

async function completeTourMutation(
  actor: MainserverMutationActor,
  id: string,
  operation: Exclude<TourLifecycleOperation, { kind: 'deletion-impact' }>,
  reads: Pick<ReturnType<typeof createTourReads>, 'detail'>,
  observedDataProviderId: string
) {
  const saved = await reads.detail(actor, id);
  if (operation.kind === 'delete' ? saved !== null : saved?.visible !== operation.visible)
    throw { code: 'tour_lifecycle_unconfirmed' };

  await finalizeMainserverMutation({
    actor,
    providerOutcome: 'succeeded',
    reconciliationStatus: 'complete',
    completedSteps:
      operation.kind === 'delete' ? ['provider_write', 'tombstone'] : ['provider_write'],
    contentId: id,
    observedDataProviderId,
  });
  return json({ data: operation.kind === 'delete' ? { id } : saved });
}

export async function handleTourLifecycle(
  actor: MainserverMutationActor,
  id: string,
  context: Pick<ServiceContext, 'loadValidatedInstanceConfig' | 'executeGraphqlWithConfig'>,
  reads: TourReads,
  operation: TourLifecycleOperation
): Promise<Response> {
  const existing = await reads.detail(actor, id, operation.kind !== 'visibility');
  if (!existing?.dataProvider)
    return withMutationNotApplied(errorJson(404, 'not_found', 'Tour wurde nicht gefunden.'));

  const deleting = operation.kind === 'delete';
  const action = operation.kind === 'visibility' ? 'tours.update' : 'tours.delete';
  const item = {
    id,
    dataProvider: { id: existing.dataProvider.id, name: existing.dataProvider.name ?? undefined },
  };

  if (operation.kind === 'deletion-impact')
    return readDeletionImpact(actor, item, reads, existing.tourStops);

  const authorization = await authorizeMainserverExistingContent({
    actor,
    action,
    contentType: 'tours.tour',
    contentId: id,
    item,
    forceExactScopeAuthorization: true,
    additionalActions:
      operation.kind === 'visibility'
        ? [operation.visible ? 'content.publish' : 'content.changeStatus']
        : [],
  });
  if (authorization instanceof Response) return withMutationNotApplied(authorization);

  const observedDataProviderId = existing.dataProvider.id;
  let attempted = false;
  let accepted = false;
  try {
    const config = await context.loadValidatedInstanceConfig(actor, 'load_instance_config');
    const variables = { id, recordType: 'Tour' };
    if (deleting) {
      const unconfirmed = await confirmUnsharedTour(
        actor,
        id,
        reads,
        observedDataProviderId,
        existing.tourStops.map(({ id }) => id)
      );
      if (unconfirmed) return unconfirmed;
    }
    attempted = true;
    const result = deleting
      ? (
          await context.executeGraphqlWithConfig<SvaMainserverDestroyRecordMutation>(
            {
              ...actor,
              allowRetry: false,
              document: svaMainserverDestroyRecordDocument,
              operationName: 'SvaMainserverDestroyRecord',
              variables,
            },
            config
          )
        ).destroyRecord
      : (
          await context.executeGraphqlWithConfig<SvaMainserverChangeNewsVisibilityMutation>(
            {
              ...actor,
              allowRetry: false,
              document: svaMainserverChangeNewsVisibilityDocument,
              operationName: 'SvaMainserverChangeNewsVisibility',
              variables: { ...variables, visible: operation.visible },
            },
            config
          )
        ).changeVisibility;
    if (
      deleting &&
      result?.statusCode === 409 &&
      result.status === 'Tour stops are assigned to another tour'
    )
      return await rejectTourDeletion(actor, id, observedDataProviderId, true);

    accepted = result?.statusCode === 200 && String(result.id) === id;
    if (!accepted) throw { code: 'tour_lifecycle_unconfirmed' };

    return await completeTourMutation(actor, id, operation, reads, observedDataProviderId);
  } catch (error) {
    await finalizeMainserverMutationFailure({
      actor,
      error,
      providerOutcome: attempted ? 'unknown' : 'failed',
      completedSteps: accepted ? ['provider_write'] : [],
      contentId: id,
      observedDataProviderId,
    });
    return errorJson(
      502,
      'tour_lifecycle_unconfirmed',
      'Der neue Zustand der Tour konnte nicht bestätigt werden.'
    );
  }
}
