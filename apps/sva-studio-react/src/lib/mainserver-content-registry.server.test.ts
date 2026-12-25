import { describe, expect, it } from 'vitest';

import { mainserverContentBindings } from './mainserver-content-bindings';
import {
  assertMainserverContentBindingsMatchRegistry,
  mainserverContentAuthorizationBindings,
} from './mainserver-content-registry.server';
import { studioServerPluginSnapshot } from './plugin-catalog.server';

describe('mainserver content registry', () => {
  it.each([
    { contentUi: { contentType: 'news.article', hostContentList: { usePluginListView: true } } },
    {
      capabilities: { list: { dedicatedRoute: true } },
      contentUi: { contentType: 'news.article' },
    },
  ] as const)('rejects a Mainserver list without host projection at registration', (resource) => {
    expect(() =>
      assertMainserverContentBindingsMatchRegistry({
        contentTypes: [],
        adminResources: [resource],
      })
    ).toThrow('mainserver_content_list_requires_host_projection:news.article');
  });

  it('matches every installed plugin content type of the real catalog', () => {
    const { registry } = studioServerPluginSnapshot;
    const registeredContentTypes = new Set(registry.contentTypes.map((entry) => entry.contentType));

    expect(() => assertMainserverContentBindingsMatchRegistry(registry)).not.toThrow();
    expect(
      mainserverContentBindings.filter(
        (binding) => !registeredContentTypes.has(binding.contentType)
      )
    ).toEqual([]);
  });

  it('rejects a binding whose read action differs from the plugin contract', () => {
    expect(() =>
      assertMainserverContentBindingsMatchRegistry({
        adminResources: [],
        contentTypes: [
          {
            contentType: 'jobs.job',
            studioContentType: {
              requiredReadAction: 'jobs.view',
              requiredCreateAction: 'jobs.create',
              createPath: '/admin/jobs/new',
              detailPath: '/admin/jobs/$id',
            },
          },
        ],
      })
    ).toThrow('mainserver_content_binding_read_action_mismatch:jobs.job:jobs.read:jobs.view');
  });

  it('rejects an installed Mainserver type without an explicit read action', () => {
    expect(() =>
      assertMainserverContentBindingsMatchRegistry({
        adminResources: [],
        contentTypes: [{ contentType: 'tours.tour' }],
      })
    ).toThrow('mainserver_content_read_action_missing:tours.tour');
  });

  it('rejects a host-projected list without a corresponding content binding', () => {
    expect(() =>
      assertMainserverContentBindingsMatchRegistry({
        contentTypes: [],
        adminResources: [{
          contentUi: {
            contentType: 'parking.lot',
            hostContentList: { usePluginListView: true, dataSource: 'host-projection' },
          },
        }],
      })
    ).toThrow('mainserver_content_binding_missing:parking.lot');
  });

  it('rejects a GenericItem content type without a host binding', () => {
    expect(() =>
      assertMainserverContentBindingsMatchRegistry({
        adminResources: [],
        contentTypes: [
          { contentType: 'events.event-record', mainserverGenericType: 'Event' },
          { contentType: 'parking.lot', mainserverGenericType: 'ParkingLot' },
        ],
      })
    ).toThrow('mainserver_content_binding_missing:events.event-record');
  });

  it.each([
    ['an undeclared payload filter', []],
    ['a payload filter in another format', [{ param: 'languageCode', format: 'text' as const }]],
  ])('rejects %s', (_case, searchParams) => {
    expect(() =>
      assertMainserverContentBindingsMatchRegistry({
        contentTypes: [],
        adminResources: [
          { contentUi: { contentType: 'faq.faq', hostContentList: { searchParams } } },
        ],
      })
    ).toThrow('mainserver_content_binding_payload_filter_mismatch:faq.faq:languageCode');
  });

  it('accepts bindings whose plugin is not installed', () => {
    expect(() =>
      assertMainserverContentBindingsMatchRegistry({ contentTypes: [], adminResources: [] })
    ).not.toThrow();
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
