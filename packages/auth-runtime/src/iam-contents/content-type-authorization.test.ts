import { beforeEach, describe, expect, it, vi } from 'vitest';

type Module = typeof import('./content-type-authorization.js');

describe('content type authorization', () => {
  let configureContentTypeAuthorization: Module['configureContentTypeAuthorization'];
  let isOrganizationOptionalContentType: Module['isOrganizationOptionalContentType'];
  let resolveContentTypeReadAction: Module['resolveContentTypeReadAction'];

  beforeEach(async () => {
    vi.resetModules();
    ({
      configureContentTypeAuthorization,
      isOrganizationOptionalContentType,
      resolveContentTypeReadAction,
    } = await import('./content-type-authorization.js'));
  });

  it('fails closed until the host configures content types', () => {
    expect(() => resolveContentTypeReadAction('jobs.job')).toThrow(
      'content_type_authorization_not_configured'
    );
    expect(() => resolveContentTypeReadAction(undefined)).toThrow(
      'content_type_authorization_not_configured'
    );
    expect(() => isOrganizationOptionalContentType('news.article')).toThrow(
      'content_type_authorization_not_configured'
    );
  });

  it('uses the core read action for content types the host did not bind', () => {
    configureContentTypeAuthorization([]);

    expect(resolveContentTypeReadAction('generic')).toBe('content.read');
    expect(resolveContentTypeReadAction(undefined)).toBe('content.read');
  });

  it('resolves configured read actions and organization-optional content types', () => {
    configureContentTypeAuthorization([
      { contentType: 'news.article', readAction: 'news.read', organizationOptional: true },
      { contentType: 'jobs.job', readAction: 'jobs.read' },
    ]);

    expect(resolveContentTypeReadAction('jobs.job')).toBe('jobs.read');
    expect(resolveContentTypeReadAction('news.article')).toBe('news.read');
    expect(resolveContentTypeReadAction('generic')).toBe('content.read');
    expect(isOrganizationOptionalContentType('news.article')).toBe(true);
    expect(isOrganizationOptionalContentType('jobs.job')).toBe(false);
  });

  it('replaces the previous configuration', () => {
    configureContentTypeAuthorization([{ contentType: 'jobs.job', readAction: 'jobs.read' }]);
    configureContentTypeAuthorization([{ contentType: 'faq.faq', readAction: 'faq.read' }]);

    expect(resolveContentTypeReadAction('jobs.job')).toBe('content.read');
    expect(resolveContentTypeReadAction('faq.faq')).toBe('faq.read');
  });
});

it('uses only declared record actions and drops them on reconfiguration', async () => {
  const runtime = await import('./content-type-authorization.js');
  const type = { contentType: 'example.entry', requiredReadAction: 'example.read' };
  runtime.configureContentTypeAuthorization([], [type]);
  expect(runtime.resolveContentTypeReadAction(type.contentType)).toBe('example.read');
  expect(() =>
    runtime.configureContentTypeAuthorization(
      [{ contentType: type.contentType, readAction: 'other.read' }],
      [type]
    )
  ).toThrow('content_type_read_action_invalid');
  expect(runtime.resolveContentRecordActions(type.contentType)).toEqual(type);
  expect(
    runtime.resolveContentRecordActions(type.contentType)?.requiredUpdateAction
  ).toBeUndefined();
  runtime.configureContentTypeAuthorization([], []);
  expect(runtime.resolveContentRecordActions(type.contentType)).toBeUndefined();
});

it('requires station permissions in addition to host permissions on direct requests', async () => {
  const { requiredContentActions } = await import('./request-authorization.js');
  const resource = { contentType: 'measurement-stations.station', contentId: 'station' };
  expect(requiredContentActions('content.create', { contentType: resource.contentType })).toContain(
    'measurement-stations.create'
  );
  expect(requiredContentActions('content.updatePayload', resource)).toEqual([
    'content.updatePayload',
    'measurement-stations.read',
    'measurement-stations.update',
  ]);
  expect(requiredContentActions('content.delete', resource)).toContain(
    'measurement-stations.delete'
  );
});
