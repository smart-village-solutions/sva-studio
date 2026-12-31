import { describe, expect, it } from 'vitest';

import { createAdminResourceRegistry, definePluginAdminResources } from '../src/admin-resources.js';
import {
  normalizeContentListSearchParam,
  type AdminResourceHostContentListDefinition,
} from '../src/content-list-search-params.js';

const defineFaqResource = (
  hostContentList: AdminResourceHostContentListDefinition,
  bindings: { list?: { bindingKey: string } } = { list: { bindingKey: 'faqList' } }
) =>
  definePluginAdminResources('faq', [
    {
      resourceId: 'faq.content',
      basePath: 'faq',
      titleKey: 'faq.title',
      guard: 'content',
      views: {
        list: { bindingKey: 'content' },
        create: { bindingKey: 'contentCreate' },
        detail: { bindingKey: 'contentDetail' },
      },
      contentUi: { contentType: 'faq.faq', bindings, hostContentList },
    },
  ])[0];

describe('content list search params', () => {
  it.each([
    [{ param: 'q1' }, ' Vollzeit ', 'Vollzeit'],
    [{ param: 'q1', format: 'lowercase' }, ' DE-de ', 'de-de'],
    [{ param: 'q1', format: 'numeric-id' }, ' 33394 ', '33394'],
    [{ param: 'q1', values: ['user', 'organization'] }, 'user', 'user'],
  ] as const)('keeps %o values that fit', (definition, value, expected) => {
    expect(normalizeContentListSearchParam(definition, value)).toBe(expected);
  });

  it.each([
    [{ param: 'q1' }, '   '],
    [{ param: 'q1' }, 7],
    [{ param: 'q1' }, ['user']],
    [{ param: 'q1', format: 'numeric-id' }, 'poi-42'],
    [{ param: 'q1', values: ['user', 'organization'] }, 'invalid'],
  ] as const)('drops %o values that do not fit: %o', (definition, value) => {
    expect(normalizeContentListSearchParam(definition, value)).toBeUndefined();
  });

  it('normalizes the declaration on the admin resource', () => {
    expect(
      defineFaqResource({
        usePluginListView: true,
        dataSource: 'host-projection',
        searchParams: [{ param: ' languageCode ', format: 'lowercase', values: [' DE '] }],
      })?.contentUi?.hostContentList
    ).toEqual({
      usePluginListView: true,
      dataSource: 'host-projection',
      searchParams: [{ param: 'languageCode', format: 'lowercase', values: ['de'] }],
    });
  });

  it.each([
    [{ searchParams: [{ param: 'page' }] }, 'reserved_content_list_search_param:faq.content:page'],
    [
      { searchParams: [{ param: 'status' }] },
      'reserved_content_list_search_param:faq.content:status',
    ],
    [
      { searchParams: [{ param: 'a' }, { param: 'a' }] },
      'duplicate_content_list_search_param:faq.content:a',
    ],
    [
      { searchParams: [{ param: 'a', format: 'date' as never }] },
      'invalid_content_list_search_param_format:faq.content:a',
    ],
    [
      { searchParams: [{ param: 'a', values: [] }] },
      'invalid_content_list_search_param_values:faq.content:a',
    ],
    [{ searchParams: [{ param: 'a-b' }] }, 'invalid_admin_resource_search_param'],
    [
      { searchParams: [{ param: 'a', values: ['x', 'x'] }] },
      'invalid_content_list_search_param_values:faq.content:a',
    ],
    [
      { searchParams: [{ param: 'a', values: [' X ', 'x'], format: 'lowercase' }] },
      'invalid_content_list_search_param_values:faq.content:a',
    ],
    [
      { searchParams: [{ param: 'a', format: 'numeric-id', values: ['12', 'poi'] }] },
      'invalid_content_list_search_param_values:faq.content:a',
    ],
    [{ usePluginListView: 'yes' as never }, 'invalid_host_content_list_declaration:faq.content'],
    [{ dataSource: 'remote' as never }, 'invalid_host_content_list_declaration:faq.content'],
    [{ dataSource: 'host-projection' }, 'invalid_host_content_list_view:faq.content'],
    [
      { searchParams: 'languageCode' as never },
      'invalid_host_content_list_declaration:faq.content',
    ],
    [{ searchParams: [7 as never] }, 'invalid_host_content_list_declaration:faq.content'],
    [
      { searchParams: [{ param: 7 as never }] },
      'invalid_host_content_list_declaration:faq.content',
    ],
    [
      { searchParams: [{ param: 'a', values: 'x' as never }] },
      'invalid_host_content_list_declaration:faq.content',
    ],
    [
      { searchParams: [{ param: 'a', values: [1] as never }] },
      'invalid_host_content_list_declaration:faq.content',
    ],
  ])('rejects an invalid declaration %#', (hostContentList, error) => {
    expect(() => defineFaqResource(hostContentList)).toThrow(error);
  });

  it('rejects a declaration that is not an object', () => {
    expect(() => defineFaqResource('faq' as never)).toThrow(
      'invalid_host_content_list_declaration:faq.content'
    );
  });

  it('allows one host content list declaration per content type', () => {
    const resource = defineFaqResource({ searchParams: [{ param: 'languageCode' }] });
    if (!resource) throw new Error('missing_resource');
    expect(() =>
      createAdminResourceRegistry([
        resource,
        { ...resource, resourceId: 'faq.copy', basePath: 'faq-copy' },
      ])
    ).toThrow('duplicate_host_content_list:faq.faq:faq.content:faq.copy');
  });

  it('requires a plugin list binding to replace the host list view', () => {
    expect(() => defineFaqResource({ usePluginListView: true }, {})).toThrow(
      'invalid_host_content_list_view:faq.content'
    );
  });
});
