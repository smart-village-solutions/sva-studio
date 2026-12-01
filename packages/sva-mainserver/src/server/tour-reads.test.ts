import { buildClientSchema, parse, validate, type IntrospectionQuery } from 'graphql';
import { describe, expect, it, vi } from 'vitest';

import snapshot from '../generated/schema.snapshot.json';
import type { ServiceContext } from './service-internals/service-context.js';
import {
  createTourReads,
  tourDetailDocument,
  tourListDocument,
  tourStopLinksDocument,
} from './tour-reads.js';

const actor = {
  instanceId: 'tenant',
  keycloakSubject: 'subject',
  activeOrganizationId: 'org',
  actingPrincipalType: 'organization',
} as const;
const tour = (id: string, provider = 'provider') => ({ id, dataProvider: { id: provider } });

const setup = (response: unknown) => {
  const execute = vi.fn().mockResolvedValue(response);
  const identity = vi.fn().mockResolvedValue({ dataProvider: { id: 'provider' } });
  const reads = createTourReads({
    loadValidatedInstanceConfig: vi.fn().mockResolvedValue({}),
    loadDataProviderIdentityWithConfig: identity,
    executeGraphqlWithConfig: execute as ServiceContext['executeGraphqlWithConfig'],
  });
  return { reads, execute, identity };
};

describe('Mainserver tour reads', () => {
  it('validates tour operations against the checked-in Mainserver schema', () => {
    const schema = buildClientSchema(snapshot.data as unknown as IntrospectionQuery);
    expect(validate(schema, parse(tourListDocument))).toEqual([]);
    expect(validate(schema, parse(tourDetailDocument))).toEqual([]);
    expect(validate(schema, parse(tourStopLinksDocument))).toEqual([]);
  });

  it('pages the provider scope in stable ID order and uses a lookahead', async () => {
    const { reads, execute, identity } = setup({ tours: [tour('4'), tour('3'), tour('2')] });
    await expect(reads.list(actor, { page: 2, pageSize: 2 })).resolves.toMatchObject({
      data: [{ id: '4' }, { id: '3' }],
      pagination: { page: 2, pageSize: 2, hasNextPage: true },
    });
    expect(identity).toHaveBeenCalledWith(actor, {});
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        ...actor,
        variables: { provider: 'provider', skip: 2, limit: 3 },
        document: expect.stringContaining('order: id_DESC'),
      }),
      {}
    );
  });

  it('rejects a list response containing a foreign provider', async () => {
    const { reads } = setup({ tours: [tour('4', 'other')] });
    await expect(reads.list(actor, { page: 1, pageSize: 25 })).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('matches station IDs across pages and excludes the source tour', async () => {
    const { reads, execute } = setup({});
    execute
      .mockResolvedValueOnce({
        tours: Array.from({ length: 100 }, (_, index) => ({
          ...tour(String(102 - index)),
          tourStops: index === 0 ? [{ id: '10' }] : [],
        })),
      })
      .mockResolvedValueOnce({
        tours: [{ ...tour('2'), name: 'Linked tour', tourStops: [{ id: '10' }] }],
      });
    await expect(reads.findToursSharingStops(actor, '102', ['10'])).resolves.toEqual([
      { id: '2', name: 'Linked tour' },
    ]);
    expect(execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ variables: { provider: 'provider', limit: 100, skip: 100 } }),
      {}
    );
  });

  it('keeps scanning when a newly added tour shifts the next page', async () => {
    const { reads, execute } = setup({});
    const linked = { ...tour('3'), name: 'Already seen', tourStops: [{ id: '10' }] };
    execute
      .mockResolvedValueOnce({
        tours: [
          ...Array.from({ length: 99 }, (_, index) => ({
            ...tour(String(102 - index)),
            tourStops: [],
          })),
          linked,
        ],
      })
      .mockResolvedValueOnce({
        tours: [linked, { ...tour('2'), name: 'Next tour', tourStops: [{ id: '10' }] }],
      });
    await expect(reads.findToursSharingStops(actor, '102', ['10'])).resolves.toEqual([
      { id: '3', name: 'Already seen' },
      { id: '2', name: 'Next tour' },
    ]);
  });

  it('rejects a scan that cannot determine the stations of another tour', async () => {
    const { reads } = setup({ tours: [{ ...tour('2'), tourStops: null }] });
    await expect(reads.findToursSharingStops(actor, '1', ['10'])).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('requires a known station list before allowing the delete precheck', async () => {
    const { reads } = setup({ tour: { ...tour('1'), geometryTourData: [], tourStops: null } });
    await expect(reads.detail(actor, '1', true)).rejects.toMatchObject({
      code: 'invalid_response',
    });
    await expect(reads.detail(actor, '1')).resolves.toMatchObject({ tourStops: [] });
  });

  it('returns null for a foreign detail and preserves the stored order of a matching detail', async () => {
    const geometryTourData = [
      { latitude: 2, longitude: 1 },
      { latitude: 3, longitude: 4 },
    ];
    const tourStops = [
      { id: '9', name: 'Start' },
      { id: '8', name: 'Ziel' },
    ];
    const { reads, execute } = setup({
      tour: { ...tour('1', 'other'), geometryTourData, tourStops },
    });
    await expect(reads.detail(actor, '1')).resolves.toBeNull();
    execute.mockResolvedValue({ tour: { ...tour('1'), geometryTourData, tourStops } });
    await expect(reads.detail(actor, '1')).resolves.toMatchObject({ geometryTourData, tourStops });
  });
});
