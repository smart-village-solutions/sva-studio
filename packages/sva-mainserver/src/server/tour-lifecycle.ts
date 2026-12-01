import { z } from 'zod';

import { type SvaMainserverDestroyRecordMutation } from '../generated/events-poi.js';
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

const deletionImpactQuery = `
  query SvaMainserverTourDeletionImpact($id: ID!) {
    tourDeletionImpact(id: $id) { otherTours { id name } hiddenTourCount confirmation }
  }
`;

const deleteTourMutation = `
  mutation SvaMainserverDestroyTour($id: ID!, $confirmation: String) {
    destroyRecord(id: $id, recordType: "Tour", tourDeletionConfirmation: $confirmation) {
      id statusCode
    }
  }
`;

const deletionImpactResponse = z.object({
  tourDeletionImpact: z
    .object({
      otherTours: z.array(z.object({ id: z.string().min(1), name: z.string().nullable() })),
      hiddenTourCount: z.number().int().nonnegative(),
      confirmation: z.string().min(1).nullable(),
    })
    .nullable(),
});

type TourLifecycleOperation =
  | { kind: 'visibility'; visible: boolean }
  | { kind: 'delete'; confirmation?: string }
  | { kind: 'deletion-impact' };

type LifecycleContext = Pick<
  ServiceContext,
  'loadValidatedInstanceConfig' | 'executeGraphqlWithConfig'
>;
type LifecycleReads = Pick<ReturnType<typeof createTourReads>, 'detail'>;

async function readDeletionImpact(
  actor: MainserverMutationActor,
  item: { id: string; dataProvider: { id: string; name?: string } },
  context: LifecycleContext,
  reads: LifecycleReads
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
  const config = await context.loadValidatedInstanceConfig(actor, 'load_instance_config');
  const { tourDeletionImpact } = deletionImpactResponse.parse(
    await context.executeGraphqlWithConfig(
      {
        ...actor,
        document: deletionImpactQuery,
        operationName: 'SvaMainserverTourDeletionImpact',
        variables: { id },
      },
      config
    )
  );
  if (!tourDeletionImpact) return errorJson(404, 'not_found', 'Tour wurde nicht gefunden.');

  const peerAccess = await Promise.all(
    tourDeletionImpact.otherTours.map(async (peer) => {
      const currentPeer = await reads.detail(actor, peer.id);
      if (currentPeer?.dataProvider?.id !== item.dataProvider.id) return false;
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
  const otherTours = tourDeletionImpact.otherTours.filter((_, index) => peerAccess[index]);
  return json({
    data: {
      ...tourDeletionImpact,
      otherTours,
      hiddenTourCount:
        tourDeletionImpact.hiddenTourCount +
        tourDeletionImpact.otherTours.length -
        otherTours.length,
    },
  });
}

async function completeTourMutation(
  actor: MainserverMutationActor,
  id: string,
  operation: Exclude<TourLifecycleOperation, { kind: 'deletion-impact' }>,
  reads: LifecycleReads,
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
  context: LifecycleContext,
  reads: LifecycleReads,
  operation: TourLifecycleOperation
): Promise<Response> {
  const existing = await reads.detail(actor, id);
  if (!existing?.dataProvider)
    return withMutationNotApplied(errorJson(404, 'not_found', 'Tour wurde nicht gefunden.'));

  const deleting = operation.kind === 'delete';
  const action = operation.kind === 'visibility' ? 'tours.update' : 'tours.delete';
  const item = {
    id,
    dataProvider: { id: existing.dataProvider.id, name: existing.dataProvider.name ?? undefined },
  };

  if (operation.kind === 'deletion-impact') return readDeletionImpact(actor, item, context, reads);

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
              document: deleteTourMutation,
              operationName: 'SvaMainserverDestroyTour',
              variables: { id, confirmation: operation.confirmation },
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
    if (deleting && result?.statusCode === 409) {
      await finalizeMainserverMutationFailure({
        actor,
        error: { code: 'tour_delete_confirmation_required' },
        contentId: id,
        observedDataProviderId,
      });
      return withMutationNotApplied(
        errorJson(
          409,
          'tour_delete_confirmation_required',
          'Prüfen und bestätigen Sie die betroffenen Touren erneut.'
        )
      );
    }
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
