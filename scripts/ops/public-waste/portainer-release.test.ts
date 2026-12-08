import { describe, expect, it, vi } from 'vitest';

import {
  parseWasteWebReleaseTag,
  releasePublicWasteStack,
  setPublicWasteStackMaintenance,
  updatePublicWasteDatabaseUrl,
  updatePublicWasteReplicas,
  updateStackEnv,
} from './portainer-release.ts';
import {
  cutoverPublicWasteStackDomain,
  ensurePublicWasteCertificateResolver,
  updatePublicWasteDomainEnv,
} from './portainer-domain-cutover.ts';

describe('public waste portainer release', () => {
  it('accepts waste-web SemVer tags', () => {
    expect(parseWasteWebReleaseTag('refs/tags/waste-web-v1.2.3')).toEqual({
      gitTag: 'waste-web-v1.2.3',
      imageTag: 'v1.2.3',
      version: '1.2.3',
    });
  });

  it('updates only PUBLIC_WASTE_IMAGE_TAG and preserves other stack env values', () => {
    expect(
      updateStackEnv(
        [
          { name: 'PUBLIC_WASTE_IMAGE_TAG', value: 'v1.2.2' },
          {
            name: 'PUBLIC_WASTE_PUBLIC_HOST',
            value: 'bb-prignitz.abfallkalender.smart-village.app',
          },
        ],
        'v1.2.3'
      )
    ).toEqual([
      { name: 'PUBLIC_WASTE_IMAGE_TAG', value: 'v1.2.3' },
      { name: 'PUBLIC_WASTE_PUBLIC_HOST', value: 'bb-prignitz.abfallkalender.smart-village.app' },
    ]);
  });

  it('renders the stopped and PostgreSQL-backed running stack without touching other settings', () => {
    const stack =
      'services:\n  app:\n    image: example\n    deploy:\n      replicas: 1\n      restart_policy:\n        condition: any\n';
    expect(updatePublicWasteReplicas(stack, 0)).toContain('      replicas: 0');
    expect(updatePublicWasteReplicas(updatePublicWasteReplicas(stack, 0), 1)).toContain(
      '      replicas: 1'
    );
    expect(() => updatePublicWasteReplicas('services: {}\n', 0)).toThrow('eindeutigen');
    expect(
      updatePublicWasteDatabaseUrl(
        [
          { name: 'PUBLIC_WASTE_DATABASE_URL', value: 'postgres://supabase' },
          { name: 'PUBLIC_WASTE_INSTANCE_ID', value: 'bb-prignitz' },
        ],
        'postgres://tenant-db'
      )
    ).toEqual([
      { name: 'PUBLIC_WASTE_DATABASE_URL', value: 'postgres://tenant-db' },
      { name: 'PUBLIC_WASTE_INSTANCE_ID', value: 'bb-prignitz' },
    ]);
  });

  it('updates only the public host and base URL for the expected tenant', () => {
    const current = [
      { name: 'PUBLIC_WASTE_INSTANCE_ID', value: 'bb-prignitz' },
      { name: 'PUBLIC_WASTE_PUBLIC_HOST', value: 'old.example' },
      { name: 'PUBLIC_WASTE_BASE_URL', value: 'https://old.example' },
      { name: 'PUBLIC_WASTE_DATABASE_URL', value: 'postgres://secret' },
    ];
    expect(updatePublicWasteDomainEnv(current, 'bb-prignitz', 'Prignitz.Example.')).toEqual([
      { name: 'PUBLIC_WASTE_INSTANCE_ID', value: 'bb-prignitz' },
      { name: 'PUBLIC_WASTE_PUBLIC_HOST', value: 'prignitz.example' },
      { name: 'PUBLIC_WASTE_BASE_URL', value: 'https://prignitz.example' },
      { name: 'PUBLIC_WASTE_DATABASE_URL', value: 'postgres://secret' },
    ]);
    expect(() => updatePublicWasteDomainEnv(current, 'other-tenant', 'prignitz.example')).toThrow(
      'stimmt nicht ueberein'
    );
    expect(() =>
      updatePublicWasteDomainEnv(current, 'bb-prignitz', 'https://prignitz.example/path')
    ).toThrow('ungueltig');
  });

  it('adds the explicit Traefik certificate resolver idempotently', () => {
    const stack = [
      'services:',
      '  app:',
      '    deploy:',
      '      labels:',
      "        - 'traefik.http.routers.public-waste.tls=true'",
      '',
    ].join('\n');
    const updated = ensurePublicWasteCertificateResolver(stack);
    expect(updated).toContain(
      "        - 'traefik.http.routers.public-waste.tls.certresolver=default'"
    );
    expect(ensurePublicWasteCertificateResolver(updated)).toBe(updated);
    const namespacedStack = [
      '      labels:',
      '        - "traefik.http.routers.public-waste-bb-prignitz.tls=true"',
      '',
    ].join('\n');
    expect(ensurePublicWasteCertificateResolver(namespacedStack)).toContain(
      '        - "traefik.http.routers.public-waste-bb-prignitz.tls.certresolver=default"'
    );
    expect(
      ensurePublicWasteCertificateResolver(
        '      labels:\n        - "traefik.http.routers.public-waste.tls=true"\n'
      )
    ).toContain('        - "traefik.http.routers.public-waste.tls.certresolver=default"');
    const customResolver = [
      '      labels:',
      '        - "traefik.http.routers.public-waste.tls=true"',
      '        - "traefik.http.routers.public-waste.tls.certresolver=custom"',
      '',
    ].join('\n');
    const normalizedResolver = ensurePublicWasteCertificateResolver(customResolver);
    expect(normalizedResolver).toContain(
      '        - "traefik.http.routers.public-waste.tls.certresolver=default"'
    );
    expect(normalizedResolver).not.toContain('certresolver=custom');
    expect(normalizedResolver.match(/certresolver=/gu)).toHaveLength(1);
    expect(() =>
      ensurePublicWasteCertificateResolver(
        `${normalizedResolver}        - "traefik.http.routers.public-waste.tls.certresolver=other"\n`
      )
    ).toThrow('mehrere');
    expect(() => ensurePublicWasteCertificateResolver('services: {}\n')).toThrow('eindeutiges');
  });

  it('cuts over the remote stack domain while preserving unrelated env values', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ Id: 42, Name: 'web-waste-calendar', EndpointId: 7 }]))
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            Env: [
              { name: 'PUBLIC_WASTE_INSTANCE_ID', value: 'bb-prignitz' },
              { name: 'PUBLIC_WASTE_PUBLIC_HOST', value: 'old.example' },
              { name: 'PUBLIC_WASTE_BASE_URL', value: 'https://old.example' },
              { name: 'PUBLIC_WASTE_DATABASE_URL', value: 'postgres://secret' },
            ],
          })
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            StackFileContent:
              'services:\n  app:\n    image: example\n    deploy:\n      labels:\n        - "traefik.http.routers.public-waste.tls=true"\n',
          })
        )
      )
      .mockResolvedValueOnce(new Response('{}'));

    await expect(
      cutoverPublicWasteStackDomain(
        {
          PUBLIC_WASTE_EXPECTED_INSTANCE_ID: 'bb-prignitz',
          PUBLIC_WASTE_STACK_NAME: 'web-waste-calendar',
          PUBLIC_WASTE_TARGET_HOST: 'prignitz.abfallkalender.pro',
          QUANTUM_API_KEY: 'secret',
          QUANTUM_ENDPOINT_ID: '7',
          QUANTUM_HOST: 'https://portainer.example.invalid',
        },
        { commandExists: vi.fn().mockReturnValue(false), fetch, runCapture: vi.fn() }
      )
    ).resolves.toMatchObject({
      changed: true,
      previousHost: 'old.example',
      targetHost: 'prignitz.abfallkalender.pro',
    });

    const payload = JSON.parse(String(fetch.mock.calls[3]?.[1]?.body));
    expect(payload.Env).toEqual([
      { name: 'PUBLIC_WASTE_INSTANCE_ID', value: 'bb-prignitz' },
      { name: 'PUBLIC_WASTE_PUBLIC_HOST', value: 'prignitz.abfallkalender.pro' },
      { name: 'PUBLIC_WASTE_BASE_URL', value: 'https://prignitz.abfallkalender.pro' },
      { name: 'PUBLIC_WASTE_DATABASE_URL', value: 'postgres://secret' },
    ]);
    expect(payload.StackFileContent).toContain(
      '        - "traefik.http.routers.public-waste.tls.certresolver=default"'
    );
  });

  it('does not update an already matching stack and still verifies the tenant', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json([{ Id: 42, Name: 'web-waste-calendar', EndpointId: 7 }]))
      .mockResolvedValueOnce(
        Response.json({
          Env: [
            { name: 'PUBLIC_WASTE_INSTANCE_ID', value: 'bb-prignitz' },
            { name: 'PUBLIC_WASTE_PUBLIC_HOST', value: 'prignitz.abfallkalender.pro' },
            {
              name: 'PUBLIC_WASTE_BASE_URL',
              value: 'https://prignitz.abfallkalender.pro',
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          StackFileContent: [
            'services:',
            '  app:',
            '    deploy:',
            '      labels:',
            '        - "traefik.http.routers.public-waste.tls=true"',
            '        - "traefik.http.routers.public-waste.tls.certresolver=default"',
            '',
          ].join('\n'),
        })
      );

    await expect(
      cutoverPublicWasteStackDomain(
        {
          PUBLIC_WASTE_EXPECTED_INSTANCE_ID: 'bb-prignitz',
          PUBLIC_WASTE_STACK_NAME: 'web-waste-calendar',
          PUBLIC_WASTE_TARGET_HOST: 'prignitz.abfallkalender.pro',
          QUANTUM_API_KEY: 'secret',
          QUANTUM_ENDPOINT_ID: '7',
          QUANTUM_HOST: 'https://portainer.example.invalid',
        },
        { commandExists: vi.fn().mockReturnValue(false), fetch, runCapture: vi.fn() }
      )
    ).resolves.toMatchObject({ changed: false, routingChanged: false });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls.some((call) => call[1]?.method === 'PUT')).toBe(false);
  });

  it('fails closed for a tenant mismatch without updating the matching stack', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json([{ Id: 42, Name: 'web-waste-calendar', EndpointId: 7 }]))
      .mockResolvedValueOnce(
        Response.json({
          Env: [
            { name: 'PUBLIC_WASTE_INSTANCE_ID', value: 'other-tenant' },
            { name: 'PUBLIC_WASTE_PUBLIC_HOST', value: 'prignitz.abfallkalender.pro' },
            {
              name: 'PUBLIC_WASTE_BASE_URL',
              value: 'https://prignitz.abfallkalender.pro',
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          StackFileContent:
            '      labels:\n        - "traefik.http.routers.public-waste.tls=true"\n        - "traefik.http.routers.public-waste.tls.certresolver=default"\n',
        })
      );

    await expect(
      cutoverPublicWasteStackDomain(
        {
          PUBLIC_WASTE_EXPECTED_INSTANCE_ID: 'bb-prignitz',
          PUBLIC_WASTE_STACK_NAME: 'web-waste-calendar',
          PUBLIC_WASTE_TARGET_HOST: 'prignitz.abfallkalender.pro',
          QUANTUM_API_KEY: 'secret',
          QUANTUM_ENDPOINT_ID: '7',
          QUANTUM_HOST: 'https://portainer.example.invalid',
        },
        { commandExists: vi.fn().mockReturnValue(false), fetch, runCapture: vi.fn() }
      )
    ).rejects.toThrow('stimmt nicht ueberein');
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls.some((call) => call[1]?.method === 'PUT')).toBe(false);
  });

  it.each([
    ['successful deployment', ''],
    ['registry pull failure', 'GHCR-Pull'],
    ['Swarm rollback', 'rollback_completed'],
  ])('handles %s without changing unrelated env values', async (scenario, errorMessage) => {
    let updated = false;
    let pulled = false;
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname === '/api/endpoints/7/docker/info') {
        return Response.json({ Swarm: { Cluster: { ID: 'swarm-test' } } });
      }
      if (url.pathname === '/api/stacks') {
        if (url.searchParams.get('filters') !== JSON.stringify({ SwarmID: 'swarm-test' })) {
          return Response.json(
            { message: 'filters must contain SwarmID or EndpointID' },
            { status: 400 }
          );
        }
        return Response.json([{ Id: 42, Name: 'web-waste-calendar', EndpointId: 7 }]);
      }
      if (init?.method === 'PUT') {
        updated = true;
        return Response.json({});
      }
      if (url.pathname === '/api/stacks/42/file') {
        return Response.json({
          StackFileContent:
            'services:\n  app:\n    image: ghcr.io/smart-village-solutions/public-waste-calendar-web:${PUBLIC_WASTE_IMAGE_TAG}\n    deploy:\n      placement:\n        constraints:\n          - node.hostname == node-test\n',
        });
      }
      if (url.pathname === '/api/endpoints/7/docker/services/web-waste-calendar_app') {
        const rolledBack = updated && scenario === 'Swarm rollback';
        return Response.json({
          ID: 'calendar-service',
          Spec: {
            Labels: { 'com.docker.stack.namespace': 'web-waste-calendar' },
            Mode: { Replicated: { Replicas: 1 } },
            TaskTemplate: {
              Placement: { Constraints: ['node.hostname==node-test'] },
              ContainerSpec: {
                Image: `ghcr.io/smart-village-solutions/public-waste-calendar-web:${updated && !rolledBack ? 'v1.2.3' : 'v1.2.2'}`,
              },
            },
          },
          UpdateStatus: {
            State: rolledBack ? 'rollback_completed' : 'completed',
            StartedAt: updated ? 'new' : 'old',
          },
        });
      }
      if (url.pathname === '/api/endpoints/7/registries') {
        return Response.json([
          { Id: 101, URL: 'ghcr.io', Authentication: true },
          { Id: 86, URL: 'ghcr.io', Authentication: true },
        ]);
      }
      if (url.pathname === '/api/endpoints/7/docker/images/create') {
        pulled = true;
        return scenario === 'registry pull failure'
          ? new Response('{"error":"unauthorized"}\n')
          : new Response('{"status":"Download complete"}\n');
      }
      if (url.pathname === '/api/endpoints/7/docker/tasks') {
        expect(JSON.parse(url.searchParams.get('filters') ?? '{}')).toEqual({
          service: ['calendar-service'],
          'desired-state': ['running'],
        });
        return Response.json([{
          DesiredState: 'running',
          Status: { State: 'running' },
          Spec: { ContainerSpec: { Image: 'ghcr.io/smart-village-solutions/public-waste-calendar-web:v1.2.3' } },
        }]);
      }
      if (url.pathname.endsWith('/public-waste-calendar-web:v1.2.3/json')) {
        return pulled
          ? Response.json({
              Architecture: 'amd64',
              RepoDigests: [`ghcr.io/smart-village-solutions/public-waste-calendar-web@sha256:${'a'.repeat(64)}`],
              RepoTags: ['ghcr.io/smart-village-solutions/public-waste-calendar-web:v1.2.3'],
            })
          : new Response(null, { status: 404 });
      }
      if (url.pathname === '/api/stacks/42') {
        return Response.json({
          Id: 42,
          Name: 'web-waste-calendar',
          EndpointId: 7,
          Env: [
            { name: 'PUBLIC_WASTE_IMAGE_TAG', value: 'v1.2.2' },
            {
              name: 'PUBLIC_WASTE_PUBLIC_HOST',
              value: 'bb-prignitz.abfallkalender.smart-village.app',
            },
          ],
        });
      }
      throw new Error('Unexpected request');
    });

    const release = releasePublicWasteStack(
      {
        GITHUB_REF: 'refs/tags/waste-web-v1.2.3',
        PUBLIC_WASTE_STACK_NAME: 'web-waste-calendar',
        PUBLIC_WASTE_GHCR_REGISTRY_ID: '86',
        PUBLIC_WASTE_IMAGE_DIGEST: `sha256:${'a'.repeat(64)}`,
        QUANTUM_API_KEY: 'secret',
        QUANTUM_ENDPOINT_ID: '7',
        QUANTUM_HOST: 'https://portainer.example.invalid',
      },
      {
        commandExists: vi.fn().mockReturnValue(false),
        fetch,
        runCapture: vi.fn(),
      }
    );

    if (errorMessage) {
      await expect(release).rejects.toThrow(errorMessage);
      expect(fetch.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(
        scenario === 'Swarm rollback'
      );
      return;
    }

    await expect(release).resolves.toMatchObject({
      gitTag: 'waste-web-v1.2.3',
      imageTag: 'v1.2.3',
      previousImageTag: 'v1.2.2',
      stackId: 42,
      stackName: 'web-waste-calendar',
    });

    const pullIndex = fetch.mock.calls.findIndex((call) => call[1]?.method === 'POST');
    const updateIndex = fetch.mock.calls.findIndex((call) => call[1]?.method === 'PUT');
    expect(pullIndex).toBeGreaterThan(-1);
    expect(pullIndex).toBeLessThan(updateIndex);
    expect(fetch.mock.calls[pullIndex]?.[1]?.headers).toMatchObject({
      'X-PortainerAgent-Target': 'node-test',
      'X-Registry-Auth': Buffer.from(JSON.stringify({ registryId: 86 })).toString('base64'),
    });

    const updateCall = fetch.mock.calls.find((call) => call[1]?.method === 'PUT');
    expect(updateCall?.[0]).toBe('https://portainer.example.invalid/api/stacks/42?endpointId=7');
    expect(updateCall?.[1]).toMatchObject({
      method: 'PUT',
      headers: {
        'X-API-Key': 'secret',
        'content-type': 'application/json',
      },
    });
    expect(JSON.parse(String(updateCall?.[1]?.body))).toEqual({
      Env: [
        { name: 'PUBLIC_WASTE_IMAGE_TAG', value: 'v1.2.3' },
        { name: 'PUBLIC_WASTE_PUBLIC_HOST', value: 'bb-prignitz.abfallkalender.smart-village.app' },
      ],
      Prune: false,
      StackFileContent:
        'services:\n  app:\n    image: ghcr.io/smart-village-solutions/public-waste-calendar-web:${PUBLIC_WASTE_IMAGE_TAG}\n    deploy:\n      placement:\n        constraints:\n          - node.hostname == node-test\n',
    });
  });

  it.each([{}, { Swarm: {} }, { Swarm: { Cluster: { ID: '' } } }])(
    'stops before stack access when Docker info has no Swarm ID: %j',
    async (dockerInfo) => {
      const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(dockerInfo));
      await expect(
        releasePublicWasteStack(
          {
            GITHUB_REF: 'refs/tags/waste-web-v1.2.3',
            PUBLIC_WASTE_STACK_NAME: 'web-waste-calendar',
            PUBLIC_WASTE_GHCR_REGISTRY_ID: '86',
            PUBLIC_WASTE_IMAGE_DIGEST: `sha256:${'a'.repeat(64)}`,
            QUANTUM_API_KEY: 'test-key',
            QUANTUM_ENDPOINT_ID: '7',
            QUANTUM_HOST: 'https://portainer.example.invalid',
          },
          { commandExists: vi.fn().mockReturnValue(false), fetch, runCapture: vi.fn() }
        )
      ).rejects.toThrow('Portainer-Swarm-ID fehlt');
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch.mock.calls[0]?.[0]).toBe(
        'https://portainer.example.invalid/api/endpoints/7/docker/info'
      );
    }
  );

  it('starts the remote stack with the tenant PostgreSQL URL and one replica', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ Id: 42, Name: 'web-waste-calendar', EndpointId: 7 }]))
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            Env: [
              { name: 'PUBLIC_WASTE_DATABASE_URL', value: 'postgres://supabase' },
              { name: 'PUBLIC_WASTE_INSTANCE_ID', value: 'bb-prignitz' },
            ],
          })
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            StackFileContent: 'services:\n  app:\n    deploy:\n      replicas: 0\n',
          })
        )
      )
      .mockResolvedValueOnce(new Response('{}'));

    await expect(
      setPublicWasteStackMaintenance(
        { mode: 'start', databaseUrl: 'postgres://tenant-db' },
        {
          PUBLIC_WASTE_STACK_NAME: 'web-waste-calendar',
          QUANTUM_API_KEY: 'secret',
          QUANTUM_ENDPOINT_ID: '7',
          QUANTUM_HOST: 'https://portainer.example.invalid',
        },
        { commandExists: vi.fn().mockReturnValue(false), fetch, runCapture: vi.fn() }
      )
    ).resolves.toMatchObject({ mode: 'start', stackId: 42 });

    const payload = JSON.parse(String(fetch.mock.calls[3]?.[1]?.body));
    expect(payload.StackFileContent).toContain('      replicas: 1');
    expect(payload.Env).toEqual([
      { name: 'PUBLIC_WASTE_DATABASE_URL', value: 'postgres://tenant-db' },
      { name: 'PUBLIC_WASTE_INSTANCE_ID', value: 'bb-prignitz' },
    ]);
  });
});
