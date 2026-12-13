import { randomUUID } from 'node:crypto';

import { createSdkLogger, getWorkspaceContext } from '@sva/server-runtime';

import {
  createListErrorResponse,
  MAINSERVER_PROGRESSIVE_FETCH_PAGE_SIZE,
  MAINSERVER_PROJECTION_ITEM_LIMIT,
  normalizeApiErrorCode,
  readProjectionFailureCode,
} from './iam-content-list-api.shared.js';
import type {
  ContentProjectionSyncTarget,
  MainserverProjectionRowInput,
  ProjectionRefreshTrigger,
} from './iam-content-list-projection-model.server.js';
import {
  buildProjectionLogContext,
  buildProjectionTargetKey,
  markProjectionRefreshPhase,
  markProjectionSyncFailed,
  markProjectionSyncStarted,
  persistMainserverProjectionRowsProgressively,
} from './iam-content-list-projection-repository.server.js';
import { loadMainserverProjectionPage } from './iam-content-list-projection-source.server.js';
import { runMainserverProjectionRoundRobin } from './mainserver-projection-refresh-coordinator.server.js';

const MAIN_SERVER_SYNC_POLL_INTERVAL_MS = 60 * 1000;
export const contentProjectionLogger = createSdkLogger({
  component: 'iam-content-list-projection',
  level: 'info',
});

export const runningProjectionSyncs = new Map<string, Promise<Response | null>>();
const registeredProjectionTargets = new Map<string, ContentProjectionSyncTarget>();
let contentProjectionSchedulerStarted = false;
let contentProjectionSchedulerTimer: ReturnType<typeof setInterval> | null = null;

export const enqueueProjectionWork = async <TResult>(
  target: ContentProjectionSyncTarget,
  work: () => Promise<TResult>
): Promise<TResult> => {
  const targetKey = buildProjectionTargetKey(target);
  const precedingSync = runningProjectionSyncs.get(targetKey) ?? Promise.resolve(null);
  const queuedWork = precedingSync.then(work);
  const registeredWork = queuedWork
    .then(
      () => null as Response | null,
      () => null as Response | null
    )
    .finally(() => {
      if (runningProjectionSyncs.get(targetKey) === registeredWork) {
        runningProjectionSyncs.delete(targetKey);
      }
    });

  runningProjectionSyncs.set(targetKey, registeredWork);
  return queuedWork;
};

const recordProjectionTargetFailure = async (input: {
  target: ContentProjectionSyncTarget;
  refreshRunId: string;
  trigger: ProjectionRefreshTrigger;
  pageCount: number;
  error: unknown;
  phase: 'page' | 'final';
  elapsedMs: number;
  responses: Map<string, Response | null>;
}): Promise<void> => {
  const { target, refreshRunId, trigger, pageCount, error, phase, responses } = input;
  const errorCode = readProjectionFailureCode(error);
  const errorMessage = 'Mainserver-Inhalte konnten nicht synchronisiert werden.';
  contentProjectionLogger.warn(
    phase === 'page'
      ? 'mainserver_projection_page_failed'
      : 'mainserver_projection_reconciliation_failed',
    {
      ...buildProjectionLogContext(target, trigger),
      error_code: errorCode,
      refresh_run_id: refreshRunId,
      elapsed_ms: input.elapsedMs,
      phase,
      page: pageCount,
      page_size: MAINSERVER_PROGRESSIVE_FETCH_PAGE_SIZE,
    }
  );
  await markProjectionSyncFailed(target, refreshRunId, errorCode, errorMessage);
  responses.set(
    buildProjectionTargetKey(target),
    createListErrorResponse(
      503,
      normalizeApiErrorCode(errorCode),
      errorMessage,
      getWorkspaceContext().requestId
    )
  );
};

const finalizeProjectionTarget = async ({
  target,
  trigger,
  rows,
  refreshRunId,
  refreshCredentialSource,
  truncated,
  skippedInvalidCount,
  elapsedMs,
}: Readonly<{
  target: ContentProjectionSyncTarget;
  trigger: ProjectionRefreshTrigger;
  rows: readonly MainserverProjectionRowInput[];
  refreshRunId: string;
  refreshCredentialSource: 'user' | 'organization' | undefined;
  truncated: boolean;
  skippedInvalidCount: number;
  elapsedMs: number;
}>): Promise<void> => {
  const incompleteReason = truncated
    ? 'projection_limit_reached'
    : skippedInvalidCount > 0
      ? 'projection_invalid_rows'
      : null;
  if (incompleteReason) {
    await markProjectionSyncFailed(target, refreshRunId, incompleteReason, incompleteReason);
    contentProjectionLogger.info('mainserver_projection_incomplete', {
      ...buildProjectionLogContext(target, trigger),
      completion_reason: incompleteReason,
      refresh_run_id: refreshRunId,
      elapsed_ms: elapsedMs,
      loaded_row_count: rows.length,
      skipped_invalid_count: skippedInvalidCount,
    });
    return;
  }
  const persisted = await persistMainserverProjectionRowsProgressively({
    target,
    keycloakSubject: target.keycloakSubject,
    actorAccountId: target.actorAccountId,
    rows,
    refreshCredentialSource,
    finalize: true,
    page: Math.max(1, Math.ceil(rows.length / MAINSERVER_PROGRESSIVE_FETCH_PAGE_SIZE)),
    refreshRunId,
    skippedInvalidCount,
  });
  if (!persisted) {
    contentProjectionLogger.info('mainserver_projection_superseded', {
      ...buildProjectionLogContext(target, trigger),
      refresh_run_id: refreshRunId,
      elapsed_ms: elapsedMs,
    });
    return;
  }
  contentProjectionLogger.info('mainserver_projection_completed', {
    ...buildProjectionLogContext(target, trigger),
    completion_reason: 'complete',
    refresh_run_id: refreshRunId,
    elapsed_ms: elapsedMs,
    loaded_row_count: rows.length,
  });
};

const registerProjectionRun = async (
  target: ContentProjectionSyncTarget,
  trigger: ProjectionRefreshTrigger,
  elapsedMs: () => number
): Promise<string> => {
  const refreshRunId = randomUUID();
  const context = { ...buildProjectionLogContext(target, trigger), refresh_run_id: refreshRunId };
  try {
    await markProjectionSyncStarted(target, refreshRunId, 'hot');
  } catch (error) {
    contentProjectionLogger.error('mainserver_projection_registration_failed', {
      ...context,
      elapsed_ms: elapsedMs(),
      error_code: readProjectionFailureCode(error),
    });
    throw error;
  }
  contentProjectionLogger.info('mainserver_projection_started', context);
  return refreshRunId;
};

const logProjectionPage = (
  progress: Record<string, unknown>,
  firstPagePersisted: boolean
): void => {
  contentProjectionLogger.debug('mainserver_projection_page_loaded', progress);
  if (firstPagePersisted)
    contentProjectionLogger.info('mainserver_projection_first_page_saved', progress);
};

export const refreshMainserverProjectionBatch = (
  targets: readonly ContentProjectionSyncTarget[],
  trigger: ProjectionRefreshTrigger
): Readonly<{
  registration: Promise<boolean>;
  hotCompletion: Promise<Map<string, Response | null>>;
  completion: Promise<Map<string, Response | null>>;
}> => {
  const responses = new Map<string, Response | null>();
  const startedAt = performance.now();
  const elapsedMs = () => Math.round(performance.now() - startedAt);
  const accumulatedRows = new Map<string, MainserverProjectionRowInput[]>();
  const refreshRunIds = new Map<string, string>();
  const skippedInvalidCounts = new Map<string, number>();
  const truncatedTargets = new Set<string>();
  const refreshCredentialSources = new Map<string, 'user' | 'organization'>();
  const genericItemScanOffsets = new Map<string, number>();
  let resolveHotCompletion: ((responses: Map<string, Response | null>) => void) | undefined;
  const hotCompletion = new Promise<Map<string, Response | null>>((resolve) => {
    resolveHotCompletion = resolve;
  });

  const registered = (async () => {
    for (const target of targets) {
      const targetKey = buildProjectionTargetKey(target);
      const refreshRunId = await registerProjectionRun(target, trigger, elapsedMs);
      accumulatedRows.set(targetKey, []);
      refreshRunIds.set(targetKey, refreshRunId);
      skippedInvalidCounts.set(targetKey, 0);
    }
  })();

  const completion = (async () => {
    await registered;
    await runMainserverProjectionRoundRobin(
      targets,
      MAINSERVER_PROGRESSIVE_FETCH_PAGE_SIZE,
      async (target, pageQuery) => {
        const targetKey = buildProjectionTargetKey(target);
        const genericItemScanOffset = genericItemScanOffsets.get(targetKey);
        const result = await loadMainserverProjectionPage(target, {
          ...pageQuery,
          ...(genericItemScanOffset !== undefined ? { genericItemScanOffset } : {}),
        });
        if (result.refreshCredentialSource) {
          const previousSource = refreshCredentialSources.get(targetKey);
          if (previousSource && previousSource !== result.refreshCredentialSource) {
            throw Object.assign(new Error('Mainserver-Zugang wechselte während des Abgleichs.'), {
              code: 'projection_credential_changed_during_refresh',
            });
          }
          refreshCredentialSources.set(targetKey, result.refreshCredentialSource);
        }
        if (result.nextGenericItemScanOffset !== undefined) {
          genericItemScanOffsets.set(targetKey, result.nextGenericItemScanOffset);
        } else {
          genericItemScanOffsets.delete(targetKey);
        }
        skippedInvalidCounts.set(
          targetKey,
          (skippedInvalidCounts.get(targetKey) ?? 0) + result.skippedInvalidCount
        );
        const remainingRows =
          MAINSERVER_PROJECTION_ITEM_LIMIT - (accumulatedRows.get(targetKey)?.length ?? 0);
        const stoppedAtPageLimit =
          result.hasNextPage &&
          pageQuery.page * pageQuery.pageSize >= MAINSERVER_PROJECTION_ITEM_LIMIT;
        if (
          stoppedAtPageLimit ||
          result.rows.length > remainingRows ||
          (result.hasNextPage && result.rows.length === remainingRows)
        ) {
          truncatedTargets.add(targetKey);
        }
        return {
          data: result.rows.slice(0, remainingRows),
          hasNextPage: result.hasNextPage && !truncatedTargets.has(targetKey),
          nextPage: result.nextPage,
        };
      },
      async (target, pages) => {
        const targetKey = buildProjectionTargetKey(target);
        const rows = pages.flat().slice(0, MAINSERVER_PROJECTION_ITEM_LIMIT);
        accumulatedRows.set(targetKey, rows);
        const latestPage = pages.at(-1) ?? [];
        const refreshRunId = refreshRunIds.get(targetKey) as string;
        const persisted = await persistMainserverProjectionRowsProgressively({
          target,
          keycloakSubject: target.keycloakSubject,
          actorAccountId: target.actorAccountId,
          rows: latestPage,
          refreshCredentialSource: refreshCredentialSources.get(targetKey),
          finalize: false,
          page: pages.length,
          refreshRunId,
          skippedInvalidCount: skippedInvalidCounts.get(targetKey) ?? 0,
        });
        const progress = {
          ...buildProjectionLogContext(target, trigger),
          refresh_run_id: refreshRunId,
          elapsed_ms: elapsedMs(),
          loaded_row_count: latestPage.length,
          page: pages.length,
          page_size: MAINSERVER_PROGRESSIVE_FETCH_PAGE_SIZE,
          projected_row_count: rows.length,
        };
        logProjectionPage(progress, persisted && pages.length === 1);
      },
      async (target, _pages, error) => {
        await recordProjectionTargetFailure({
          target,
          refreshRunId: refreshRunIds.get(buildProjectionTargetKey(target)) as string,
          trigger,
          pageCount: _pages.length + 1,
          error,
          phase: 'page',
          elapsedMs: elapsedMs(),
          responses,
        });
      },
      async () => {
        resolveHotCompletion?.(new Map(responses));
        for (const target of targets) {
          const targetKey = buildProjectionTargetKey(target);
          if (!responses.has(targetKey)) {
            await markProjectionRefreshPhase(
              target,
              refreshRunIds.get(targetKey) as string,
              'reconciliation'
            );
          }
        }
      }
    );

    for (const target of targets) {
      const targetKey = buildProjectionTargetKey(target);
      if (responses.has(targetKey)) {
        continue;
      }

      try {
        await finalizeProjectionTarget({
          target,
          trigger,
          rows: accumulatedRows.get(targetKey) ?? [],
          refreshRunId: refreshRunIds.get(targetKey) as string,
          refreshCredentialSource: refreshCredentialSources.get(targetKey),
          truncated: truncatedTargets.has(targetKey),
          skippedInvalidCount: skippedInvalidCounts.get(targetKey) ?? 0,
          elapsedMs: elapsedMs(),
        });
        responses.set(targetKey, null);
      } catch (error) {
        await recordProjectionTargetFailure({
          target,
          refreshRunId: refreshRunIds.get(targetKey) as string,
          trigger,
          pageCount: 0,
          error,
          phase: 'final',
          elapsedMs: elapsedMs(),
          responses,
        });
      }
    }

    resolveHotCompletion?.(new Map(responses));
    return responses;
  })().catch((error: unknown) => {
    resolveHotCompletion?.(new Map(responses));
    throw error;
  });

  return {
    registration: registered.then(
      () => true,
      () => false
    ),
    hotCompletion,
    completion,
  };
};

export const registerProjectionTarget = (target: ContentProjectionSyncTarget): void => {
  registeredProjectionTargets.set(buildProjectionTargetKey(target), target);
};

export const ensureContentProjectionSchedulerStarted = (
  refreshBatch: (
    targets: readonly ContentProjectionSyncTarget[],
    options: Readonly<{
      force: boolean;
      awaitCompletion: boolean;
      trigger: ProjectionRefreshTrigger;
    }>
  ) => Promise<unknown>
): void => {
  if (contentProjectionSchedulerStarted) {
    return;
  }

  contentProjectionSchedulerStarted = true;
  contentProjectionSchedulerTimer = setInterval(() => {
    const targets = [...registeredProjectionTargets.values()];
    if (targets.length === 0) {
      return;
    }

    void refreshBatch(targets, {
      force: false,
      awaitCompletion: false,
      trigger: 'scheduler',
    });
  }, MAIN_SERVER_SYNC_POLL_INTERVAL_MS);

  contentProjectionSchedulerTimer.unref?.();
};

export const resetProjectionSyncWorkerState = (): void => {
  runningProjectionSyncs.clear();
  registeredProjectionTargets.clear();
  if (contentProjectionSchedulerTimer) {
    clearInterval(contentProjectionSchedulerTimer);
    contentProjectionSchedulerTimer = null;
  }
  contentProjectionSchedulerStarted = false;
};
