import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { commandExists, runCapture } from '../runtime/process.ts';
import {
  resolveQuantumOperatorEnv,
  resolveRemoteDockerEndpointId,
} from '../runtime/remote-portainer.ts';
import {
  preloadCalendarImage,
  readCalendarService,
  resolveCalendarNode,
  waitForCalendarImage,
} from './portainer-release.swarm.ts';

type StackEnvEntry = {
  readonly name: string;
  readonly value: string;
};

type PortainerStackEnvRecord = {
  readonly Name?: string;
  readonly Value?: string;
  readonly name?: string;
  readonly value?: string;
};

type PortainerStackRecord = {
  readonly EndpointId?: number;
  readonly Env?: readonly PortainerStackEnvRecord[];
  readonly Id?: number;
  readonly Name?: string;
};

type ReleaseDeps = {
  readonly commandExists: (commandName: string) => boolean;
  readonly fetch: typeof fetch;
  readonly runCapture: (
    commandName: string,
    args: readonly string[],
    env?: NodeJS.ProcessEnv
  ) => string;
};

type ReleaseResult = {
  readonly endpointId: number;
  readonly gitTag: string;
  readonly imageTag: string;
  readonly previousImageTag: string | null;
  readonly stackId: number;
  readonly stackName: string;
  readonly version: string;
};

type MaintenanceResult = {
  readonly endpointId: number;
  readonly mode: 'start' | 'stop';
  readonly stackId: number;
  readonly stackName: string;
};

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

export const defaultDeps: ReleaseDeps = {
  commandExists: (commandName) => commandExists(rootDir, commandName),
  fetch: globalThis.fetch.bind(globalThis),
  runCapture: (commandName, args, env) => runCapture(rootDir, commandName, args, env),
};

export const trimTrailingSlash = (value: string) => value.replace(/\/+$/u, '');

export const requireEnvValue = (value: string | undefined, key: string): string => {
  const normalized = value?.trim();
  if (!normalized) {
    throw new Error(`${key} fehlt.`);
  }

  return normalized;
};

export const normalizeStackEnv = (
  env: readonly PortainerStackEnvRecord[] | undefined
): StackEnvEntry[] =>
  (env ?? [])
    .map((entry) => ({
      name: entry.name ?? entry.Name ?? '',
      value: entry.value ?? entry.Value ?? '',
    }))
    .filter((entry) => entry.name.length > 0);

export const parseStackFileContent = (rawText: string): string => {
  try {
    const parsed = JSON.parse(rawText) as unknown;

    if (typeof parsed === 'string') {
      return parsed;
    }

    if (
      parsed &&
      typeof parsed === 'object' &&
      'StackFileContent' in parsed &&
      typeof parsed.StackFileContent === 'string'
    ) {
      return parsed.StackFileContent;
    }
  } catch {
    return rawText;
  }

  return rawText;
};

export const portainerRequest = async (input: {
  readonly deps: ReleaseDeps;
  readonly host: string;
  readonly apiKey: string;
  readonly path: string;
  readonly init?: RequestInit;
}): Promise<Response> => {
  const response = await input.deps.fetch(`${trimTrailingSlash(input.host)}${input.path}`, {
    ...input.init,
    headers: {
      'X-API-Key': input.apiKey,
      ...(input.init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    const errorBody = (await response.text()).trim();
    throw new Error(
      `Portainer-API ${input.path} antwortet mit ${response.status}.${errorBody ? ` ${errorBody}` : ''}`
    );
  }

  return response;
};

export const parseWasteWebReleaseTag = (ref: string) => {
  const match = /^refs\/tags\/waste-web-v(\d+\.\d+\.\d+)$/u.exec(ref.trim());
  if (!match) {
    throw new Error(`Ungueltiges Waste-Web-Release-Tag: ${ref}`);
  }

  return {
    gitTag: `waste-web-v${match[1]}`,
    imageTag: `v${match[1]}`,
    version: match[1],
  } as const;
};

export const updateStackEnv = (
  env: readonly StackEnvEntry[],
  imageTag: string
): StackEnvEntry[] => {
  const nextEnv = [...env];
  const imageTagIndex = nextEnv.findIndex((entry) => entry.name === 'PUBLIC_WASTE_IMAGE_TAG');

  if (imageTagIndex === -1) {
    nextEnv.push({
      name: 'PUBLIC_WASTE_IMAGE_TAG',
      value: imageTag,
    });
    return nextEnv;
  }

  nextEnv[imageTagIndex] = {
    name: 'PUBLIC_WASTE_IMAGE_TAG',
    value: imageTag,
  };
  return nextEnv;
};

export const updatePublicWasteDatabaseUrl = (
  env: readonly StackEnvEntry[],
  databaseUrl: string
): StackEnvEntry[] => {
  const nextEnv = [...env];
  const index = nextEnv.findIndex((entry) => entry.name === 'PUBLIC_WASTE_DATABASE_URL');
  const entry = { name: 'PUBLIC_WASTE_DATABASE_URL', value: databaseUrl };
  if (index === -1) nextEnv.push(entry);
  else nextEnv[index] = entry;
  return nextEnv;
};

export const updatePublicWasteReplicas = (stackFileContent: string, replicas: 0 | 1): string => {
  const matches = [...stackFileContent.matchAll(/^(\s{6}replicas:)\s+\d+\s*$/gmu)];
  if (matches.length !== 1)
    throw new Error('Der Public-Waste-Stack besitzt keinen eindeutigen app-replicas-Eintrag.');
  return stackFileContent.replace(/^(\s{6}replicas:)\s+\d+\s*$/gmu, `$1 ${String(replicas)}`);
};

export const setPublicWasteStackMaintenance = async (
  input: Readonly<{ mode: 'start' | 'stop'; databaseUrl?: string }>,
  env: NodeJS.ProcessEnv = process.env,
  deps: ReleaseDeps = defaultDeps
): Promise<MaintenanceResult> => {
  const databaseUrl = input.databaseUrl?.trim();
  if (input.mode === 'start' && !databaseUrl)
    throw new Error('PUBLIC_WASTE_POSTGRESQL_DATABASE_URL fehlt.');
  const operatorEnv = resolveQuantumOperatorEnv(env);
  const host = trimTrailingSlash(
    operatorEnv.QUANTUM_HOST?.trim() || 'https://console.planetary-quantum.com'
  );
  const apiKey = requireEnvValue(operatorEnv.QUANTUM_API_KEY, 'QUANTUM_API_KEY');
  const stackName = requireEnvValue(
    env.PUBLIC_WASTE_STACK_NAME ?? operatorEnv.PUBLIC_WASTE_STACK_NAME,
    'PUBLIC_WASTE_STACK_NAME'
  );
  const endpointId = resolveRemoteDockerEndpointId(
    deps,
    operatorEnv,
    env.PORTAINER_ENDPOINT_NAME?.trim() || 'sva'
  );
  const stacks = (await (
    await portainerRequest({ deps, host, apiKey, path: '/api/stacks' })
  ).json()) as PortainerStackRecord[];
  const stack = stacks.find(
    (candidate) =>
      candidate.Name === stackName &&
      (candidate.EndpointId === undefined || candidate.EndpointId === endpointId)
  );
  if (!stack?.Id) throw new Error(`Portainer-Stack ${stackName} wurde nicht gefunden.`);
  const details = (await (
    await portainerRequest({ deps, host, apiKey, path: `/api/stacks/${String(stack.Id)}` })
  ).json()) as PortainerStackRecord;
  const stackFileContent = parseStackFileContent(
    await (
      await portainerRequest({ deps, host, apiKey, path: `/api/stacks/${String(stack.Id)}/file` })
    ).text()
  );
  const currentEnv = normalizeStackEnv(details.Env ?? stack.Env);
  const nextEnv =
    input.mode === 'start'
      ? updatePublicWasteDatabaseUrl(currentEnv, databaseUrl ?? '')
      : currentEnv;
  await portainerRequest({
    deps,
    host,
    apiKey,
    path: `/api/stacks/${String(stack.Id)}?endpointId=${String(endpointId)}`,
    init: {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        Env: nextEnv,
        Prune: false,
        StackFileContent: updatePublicWasteReplicas(
          stackFileContent,
          input.mode === 'stop' ? 0 : 1
        ),
      }),
    },
  });
  return { endpointId, mode: input.mode, stackId: stack.Id, stackName };
};

export const releasePublicWasteStack = async (
  env: NodeJS.ProcessEnv = process.env,
  deps: ReleaseDeps = defaultDeps
): Promise<ReleaseResult> => {
  const release = parseWasteWebReleaseTag(requireEnvValue(env.GITHUB_REF, 'GITHUB_REF'));
  const digest = requireEnvValue(env.PUBLIC_WASTE_IMAGE_DIGEST, 'PUBLIC_WASTE_IMAGE_DIGEST');
  if (!/^sha256:[a-f0-9]{64}$/u.test(digest)) throw new Error('Ungültiger Kalender-Image-Digest.');
  const registryId = Number(
    requireEnvValue(env.PUBLIC_WASTE_GHCR_REGISTRY_ID, 'PUBLIC_WASTE_GHCR_REGISTRY_ID')
  );
  if (!Number.isSafeInteger(registryId) || registryId <= 0) throw new Error('Ungültige GHCR-Registry-ID.');
  const operatorEnv = resolveQuantumOperatorEnv(env);
  const host = trimTrailingSlash(
    operatorEnv.QUANTUM_HOST?.trim() || 'https://console.planetary-quantum.com'
  );
  const apiKey = requireEnvValue(operatorEnv.QUANTUM_API_KEY, 'QUANTUM_API_KEY');
  const stackName = requireEnvValue(
    env.PUBLIC_WASTE_STACK_NAME ?? operatorEnv.PUBLIC_WASTE_STACK_NAME,
    'PUBLIC_WASTE_STACK_NAME'
  );
  const endpointId = resolveRemoteDockerEndpointId(
    deps,
    operatorEnv,
    env.PORTAINER_ENDPOINT_NAME?.trim() || 'sva'
  );

  const dockerInfo = (await (
    await portainerRequest({
      deps,
      host,
      apiKey,
      path: `/api/endpoints/${String(endpointId)}/docker/info`,
    })
  ).json()) as { Swarm?: { Cluster?: { ID?: string } } };
  const swarmId = requireEnvValue(dockerInfo.Swarm?.Cluster?.ID, 'Portainer-Swarm-ID');
  const filters = new URLSearchParams({ filters: JSON.stringify({ SwarmID: swarmId }) });

  const stacksResponse = await portainerRequest({
    deps,
    host,
    apiKey,
    path: `/api/stacks?${filters.toString()}`,
  });
  const stacks = (await stacksResponse.json()) as PortainerStackRecord[];
  const stack = stacks.find(
    (candidate) =>
      candidate.Name === stackName &&
      (candidate.EndpointId === undefined || candidate.EndpointId === endpointId)
  );

  if (!stack?.Id) {
    throw new Error(`Portainer-Stack ${stackName} wurde nicht gefunden.`);
  }

  const stackDetailsResponse = await portainerRequest({
    deps,
    host,
    apiKey,
    path: `/api/stacks/${String(stack.Id)}`,
  });
  const stackDetails = (await stackDetailsResponse.json()) as PortainerStackRecord;

  const stackFileResponse = await portainerRequest({
    deps,
    host,
    apiKey,
    path: `/api/stacks/${String(stack.Id)}/file`,
  });
  const stackFileContent = parseStackFileContent(await stackFileResponse.text());

  const connection = {
    request: (path: string, init?: RequestInit) => portainerRequest({ deps, host, apiKey, path, init }),
    fetch: (path: string, init?: RequestInit) => deps.fetch(`${host}${path}`, {
      ...init,
      headers: { 'X-API-Key': apiKey, ...init?.headers },
    }),
  };
  const service = () => readCalendarService(connection, endpointId, stackName);
  const currentService = await service();
  const node = resolveCalendarNode(currentService, stackName, stackFileContent);
  await preloadCalendarImage(connection, endpointId, node, registryId, release.imageTag, digest);

  const currentEnv = normalizeStackEnv(stackDetails.Env ?? stack.Env);
  const previousImageTag =
    currentEnv.find((entry) => entry.name === 'PUBLIC_WASTE_IMAGE_TAG')?.value ?? null;
  const nextEnv = updateStackEnv(currentEnv, release.imageTag);

  await portainerRequest({
    deps,
    host,
    apiKey,
    path: `/api/stacks/${String(stack.Id)}?endpointId=${String(endpointId)}`,
    init: {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        Env: nextEnv,
        Prune: false,
        StackFileContent: stackFileContent,
      }),
    },
  });

  await waitForCalendarImage(
    connection, endpointId, service, currentService.UpdateStatus?.StartedAt, release.imageTag, digest
  );

  return {
    ...release,
    endpointId,
    previousImageTag,
    stackId: stack.Id,
    stackName,
  };
};

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  releasePublicWasteStack()
    .then((result) => {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    })
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${message}\n`);
      process.exit(1);
    });
}

export type {
  MaintenanceResult,
  PortainerStackEnvRecord,
  PortainerStackRecord,
  ReleaseDeps,
  ReleaseResult,
  StackEnvEntry,
};
