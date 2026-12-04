import { describe, expect, it } from 'vitest';

import { mainserverContentBindings } from './mainserver-content-bindings';
import {
  assertMainserverContentBindingsMatchRegistry,
  mainserverContentAuthorizationBindings,
} from './mainserver-content-registry.server';
import { studioServerPluginSnapshot } from './plugin-catalog.server';

describe('mainserver content registry', () => {
  it('matches every installed plugin content type of the real catalog', () => {
    const { contentTypes } = studioServerPluginSnapshot.registry;
    const registeredContentTypes = new Set(contentTypes.map((entry) => entry.contentType));

    expect(() => assertMainserverContentBindingsMatchRegistry(contentTypes)).not.toThrow();
    expect(
      mainserverContentBindings.filter(
        (binding) => !registeredContentTypes.has(binding.contentType)
      )
    ).toEqual([]);
  });

  it('rejects a binding whose read action differs from the plugin contract', () => {
    expect(() =>
      assertMainserverContentBindingsMatchRegistry([
        {
          contentType: 'jobs.job',
          studioContentType: {
            requiredReadAction: 'jobs.view',
            requiredCreateAction: 'jobs.create',
            createPath: '/admin/jobs/new',
            detailPath: '/admin/jobs/$id',
          },
        },
      ])
    ).toThrow('mainserver_content_binding_read_action_mismatch:jobs.job:jobs.read:jobs.view');
  });

  it('rejects a GenericItem content type without a host binding', () => {
    expect(() =>
      assertMainserverContentBindingsMatchRegistry([
        { contentType: 'events.event-record', mainserverGenericType: 'Event' },
        { contentType: 'parking.lot', mainserverGenericType: 'ParkingLot' },
      ])
    ).toThrow('mainserver_content_binding_missing:events.event-record');
  });

  it('accepts bindings whose plugin is not installed', () => {
    expect(() => assertMainserverContentBindingsMatchRegistry([])).not.toThrow();
  });

  it('passes read actions and organization-optional types to auth runtime', () => {
    expect(mainserverContentAuthorizationBindings).toContainEqual({
      contentType: 'poi.point-of-interest',
      readAction: 'poi.read',
      organizationOptional: true,
    });
    expect(mainserverContentAuthorizationBindings).toContainEqual({
      contentType: 'construction-sites.construction-site',
      readAction: 'construction-sites.read',
    });
    expect(mainserverContentAuthorizationBindings).toHaveLength(mainserverContentBindings.length);
  });
});
