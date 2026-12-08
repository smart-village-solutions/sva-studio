import { setTimeout as delay } from 'node:timers/promises';

const calendarImageRepository = 'ghcr.io/smart-village-solutions/public-waste-calendar-web';

type CalendarService = {
  ID?: string;
  Spec?: {
    Labels?: Record<string, string>;
    Mode?: { Replicated?: { Replicas?: number } };
    TaskTemplate?: {
      Placement?: { Constraints?: string[] };
      ContainerSpec?: { Image?: string };
    };
  };
  UpdateStatus?: { State?: string; StartedAt?: string };
};

type ImageInspection = { Architecture?: string; RepoTags?: string[]; RepoDigests?: string[] };

export const resolveCalendarNode = (
  currentService: CalendarService,
  stackName: string,
  stackFileContent: string
) => {
  const constraints = currentService.Spec?.TaskTemplate?.Placement?.Constraints ?? [];
  const liveHosts = constraints.flatMap((constraint) => {
    const host = /^node\.hostname\s*==\s*([\w.-]+)$/u.exec(constraint)?.[1];
    return host ? [host] : [];
  });
  const composeHosts = [...stackFileContent.matchAll(
    /^\s*-\s*['"]?node\.hostname\s*==\s*([\w.-]+)['"]?\s*$/gmu
  )];
  if (
    currentService.Spec?.Labels?.['com.docker.stack.namespace'] !== stackName ||
    liveHosts.length !== 1 || composeHosts.length !== 1 ||
    !liveHosts[0] || liveHosts[0] !== composeHosts[0]?.[1]
  ) {
    throw new Error(`Der bestätigte Swarm-Zielknoten für ${stackName} fehlt oder weicht ab.`);
  }
  return liveHosts[0];
};

type PortainerConnection = {
  request: (path: string, init?: RequestInit) => Promise<Response>;
  fetch: (path: string, init?: RequestInit) => Promise<Response>;
};

export const readCalendarService = async (
  connection: PortainerConnection,
  endpointId: number,
  stackName: string
): Promise<CalendarService> => {
  const name = encodeURIComponent(`${stackName}_app`);
  const response = await connection.request(`/api/endpoints/${endpointId}/docker/services/${name}`, {
    signal: AbortSignal.timeout(10_000),
  });
  return (await response.json()) as CalendarService;
};

export const preloadCalendarImage = async (
  connection: PortainerConnection,
  endpointId: number,
  node: string,
  registryId: number,
  imageTag: string,
  digest: string
) => {
  const endpoint = `/api/endpoints/${endpointId}`;
  const image = `${calendarImageRepository}:${imageTag}`;
  const target = { 'X-PortainerAgent-Target': node };
  const request = (path: string, init?: RequestInit) =>
    connection.fetch(`${endpoint}${path}`, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(120_000),
      headers: { ...target, ...init?.headers },
    });
  const inspectPath = `/docker/images/${image}/json`;
  let inspection = await request(inspectPath);

  if (inspection.status === 404) {
    const registries = (await (
      await connection.request(`${endpoint}/registries`)
    ).json()) as { Id: number; URL: string; Authentication: boolean }[];
    const registryAvailable = registries.some(
      (registry) => registry.Id === registryId && registry.URL === 'ghcr.io' && registry.Authentication
    );
    if (!registryAvailable) {
      throw new Error('Die konfigurierte authentifizierte GHCR-Registry fehlt am Zielendpoint.');
    }

    const parameters = new URLSearchParams({ fromImage: calendarImageRepository, tag: imageTag });
    const pull = await request(`/docker/images/create?${parameters}`, {
      method: 'POST',
      headers: {
        'X-Registry-Auth': Buffer.from(JSON.stringify({ registryId })).toString('base64'),
      },
    });
    // Docker can report a failed pull inside a successful HTTP response.
    const events = (await pull.text()).trim().split('\n').filter(Boolean);
    const pullFailed = !pull.ok || events.some((line) => {
      try {
        const event = JSON.parse(line) as { error?: string; errorDetail?: unknown };
        return Boolean(event.error || event.errorDetail);
      } catch {
        return true;
      }
    });
    if (pullFailed) {
      throw new Error(`GHCR-Pull für ${image} auf ${node} fehlgeschlagen (HTTP ${pull.status}).`);
    }
    inspection = await request(inspectPath);
  }

  if (!inspection.ok) {
    throw new Error(`Docker-Image ${image} auf ${node} nicht lesbar (HTTP ${inspection.status}).`);
  }
  const available = (await inspection.json()) as ImageInspection;
  if (
    available.Architecture !== 'amd64' ||
    !available.RepoTags?.includes(image) ||
    !available.RepoDigests?.includes(`${calendarImageRepository}@${digest}`)
  ) {
    throw new Error(`Digest oder Architektur von ${image} auf ${node} weicht vom Build ab.`);
  }
};

export const waitForCalendarImage = async (
  connection: PortainerConnection,
  endpointId: number,
  service: () => Promise<CalendarService>,
  previousUpdate: string | undefined,
  imageTag: string,
  digest: string
) => {
  const image = `${calendarImageRepository}:${imageTag}`;
  const matches = (reference: string | undefined) =>
    reference === image || reference === `${image}@${digest}`;
  const deadline = Date.now() + 180_000;
  let state: string | undefined;
  do {
    const current = await service();
    state = current.UpdateStatus?.State;
    if (
      current.UpdateStatus?.StartedAt !== previousUpdate &&
      (state?.startsWith('rollback') || state === 'paused')
    ) {
      throw new Error(`Swarm hat den Kalender-Release ${imageTag} abgebrochen (${state}).`);
    }
    if (!state || state === 'completed') {
      const replicas = current.Spec?.Mode?.Replicated?.Replicas ?? 0;
      if (current.ID && replicas > 0 && matches(current.Spec?.TaskTemplate?.ContainerSpec?.Image)) {
        const parameters = new URLSearchParams({
          filters: JSON.stringify({ service: [current.ID], 'desired-state': ['running'] }),
        });
        const tasks = (await (
          await connection.request(`/api/endpoints/${endpointId}/docker/tasks?${parameters}`, {
            signal: AbortSignal.timeout(10_000),
          })
        ).json()) as {
          DesiredState?: string;
          Status?: { State?: string };
          Spec?: { ContainerSpec?: { Image?: string } };
        }[];
        const running = tasks.filter((task) => task.DesiredState === 'running');
        if (
          running.length === replicas &&
          running.every(
            (task) => task.Status?.State === 'running' && matches(task.Spec?.ContainerSpec?.Image)
          )
        ) return;
      }
    }
    await delay(5_000);
  } while (Date.now() < deadline);
  throw new Error(`Swarm hat ${imageTag} nicht vollständig gestartet (Status: ${state ?? 'unbekannt'}).`);
};
