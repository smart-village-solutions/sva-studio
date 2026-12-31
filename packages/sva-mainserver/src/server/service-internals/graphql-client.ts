import { getOperationAST, parse } from 'graphql';
import type { SvaMainserverConnectionInput, SvaMainserverInstanceConfig } from '../../types.js';

import { buildForwardHeaders, buildLogContext, logger, withObservedHop } from './observability.js';
import {
  parseGraphqlPayload,
  parseJsonBody,
  resolveGraphqlStatusErrorCode,
  resolveNetworkErrorMessage,
  RETRYABLE_STATUS_CODES,
  shouldRetryError,
  sleep,
  toSvaMainserverError,
  type GraphqlExecutor,
  type GraphqlOperationInput,
  type UpstreamRequestInput,
} from './shared.js';

export const createFetchWithRetry = (input: {
  readonly fetchImpl: typeof fetch;
  readonly upstreamTimeoutMs: number;
  readonly retryBaseDelayMs: number;
  readonly randomIntImpl: (min: number, max: number) => number;
}) => {
  return async ({
    url,
    init,
    input: connection,
    operationName,
    hop,
    allowRetry = true,
  }: UpstreamRequestInput): Promise<Response> => {
    const executeRequest = async (): Promise<Response> =>
      input.fetchImpl(url, {
        ...init,
        redirect: 'manual',
        signal: init.signal
          ? AbortSignal.any([init.signal, AbortSignal.timeout(input.upstreamTimeoutMs)])
          : AbortSignal.timeout(input.upstreamTimeoutMs),
      });

    if (!allowRetry) {
      return executeRequest();
    }

    try {
      const firstResponse = await executeRequest();
      if (!RETRYABLE_STATUS_CODES.has(firstResponse.status)) {
        return firstResponse;
      }

      await firstResponse.body?.cancel();
      const delayMs = input.retryBaseDelayMs + input.randomIntImpl(0, 100);
      logger.warn('SVA Mainserver upstream returned transient status, retrying once', {
        ...buildLogContext(connection, {
          operation: operationName,
          hop,
          http_status: firstResponse.status,
          retry_delay_ms: delayMs,
        }),
      });
      await sleep(delayMs);
      return executeRequest();
    } catch (error) {
      if (!shouldRetryError(error)) {
        throw error;
      }

      const delayMs = input.retryBaseDelayMs + input.randomIntImpl(0, 100);
      logger.warn('SVA Mainserver upstream request failed transiently, retrying once', {
        ...buildLogContext(connection, {
          operation: operationName,
          hop,
          retry_delay_ms: delayMs,
          error_code: 'transient_network_error',
          error_type: error instanceof Error ? error.name : typeof error,
          retry_class: 'transient',
        }),
      });
      await sleep(delayMs);
      return executeRequest();
    }
  };
};

export const createGraphqlExecutor = (input: {
  readonly fetchWithRetry: ReturnType<typeof createFetchWithRetry>;
  readonly loadAccessToken: (
    connection: SvaMainserverConnectionInput,
    config: SvaMainserverInstanceConfig
  ) => Promise<string>;
}): GraphqlExecutor => {
  return async <TResult>(
    operation: GraphqlOperationInput,
    config: SvaMainserverInstanceConfig
  ): Promise<TResult> => {
    if (
      operation.editorialRead &&
      getOperationAST(parse(operation.document), operation.operationName)?.operation !== 'query'
    ) {
      throw toSvaMainserverError({
        code: 'acting_principal_not_allowed',
        statusCode: 403,
        message: 'Der Mainserver-Lesekontext erlaubt ausschließlich Abfragen.',
      });
    }
    const accessToken = await input.loadAccessToken(operation, config);

    return withObservedHop(
      {
        hop: 'graphql',
        operationName: operation.operationName,
        connection: operation,
      },
      async () => {
        let response: Response;
        try {
          response = await input.fetchWithRetry({
            url: config.graphqlBaseUrl,
            input: operation,
            operationName: operation.operationName,
            hop: 'graphql',
            allowRetry: operation.allowRetry,
            init: {
              method: 'POST',
              headers: {
                Accept: 'application/json',
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                ...buildForwardHeaders(),
              },
              body: JSON.stringify({
                operationName: operation.operationName,
                query: operation.document,
                ...(operation.variables ? { variables: operation.variables } : {}),
              }),
            },
          });
        } catch (error) {
          throw toSvaMainserverError({
            code: 'network_error',
            message: resolveNetworkErrorMessage({
              error,
              timeoutMessage: 'Zeitüberschreitung beim GraphQL-Aufruf des SVA-Mainservers.',
              defaultMessage: 'Netzwerkfehler beim GraphQL-Aufruf.',
            }),
            statusCode: 503,
          });
        }

        if (!response.ok) {
          const errorCode = resolveGraphqlStatusErrorCode(response.status);
          throw toSvaMainserverError({
            code: errorCode,
            message: `GraphQL-Aufruf fehlgeschlagen (${response.status}).`,
            statusCode: response.status,
          });
        }

        try {
          const payload = await parseJsonBody(response);
          const result = parseGraphqlPayload<TResult>(payload, operation.mapErrorCode);
          logger.debug('SVA Mainserver GraphQL operation succeeded', {
            ...buildLogContext(operation, {
              operation: operation.operationName,
            }),
          });
          return result;
        } catch (error) {
          const normalizedError =
            error instanceof Error && 'code' in error
              ? error
              : toSvaMainserverError({
                  code: 'network_error',
                  message:
                    error instanceof Error ? error.message : 'Unbekannter Mainserver-Fehler.',
                  statusCode: 503,
                });
          throw normalizedError;
        }
      }
    );
  };
};
