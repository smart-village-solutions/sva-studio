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

export async function handleTourLifecycle(
  actor: MainserverMutationActor,
  id: string,
  context: Pick<ServiceContext, 'loadValidatedInstanceConfig' | 'executeGraphqlWithConfig'>,
  reads: Pick<ReturnType<typeof createTourReads>, 'detail' | 'findToursSharingStops'>,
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

  if (operation.kind === 'deletion-impact') {
    const actions = [action, 'tours.read'];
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
      existing.tourStops.map(({ id }) => id)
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
        hasStops: existing.tourStops.length > 0,
      },
    });
  }

  if (deleting && existing.tourStops.length > 0)
    return withMutationNotApplied(
      errorJson(
        409,
        'tour_delete_stations_present',
        'Touren mit Stationen können noch nicht sicher gelöscht werden.'
      )
    );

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
    accepted = result?.statusCode === 200 && String(result.id) === id;
    if (!accepted) throw { code: 'tour_lifecycle_unconfirmed' };

    const saved = await reads.detail(actor, id);
    if (operation.kind === 'delete' ? saved !== null : saved?.visible !== operation.visible)
      throw { code: 'tour_lifecycle_unconfirmed' };

    await finalizeMainserverMutation({
      actor,
      providerOutcome: 'succeeded',
      reconciliationStatus: 'complete',
      completedSteps: deleting ? ['provider_write', 'tombstone'] : ['provider_write'],
      contentId: id,
      observedDataProviderId,
    });
    return json({ data: deleting ? { id } : saved });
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
