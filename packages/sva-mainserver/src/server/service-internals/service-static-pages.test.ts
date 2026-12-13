import { describe, expect, it, vi } from 'vitest';
import { createStaticPageService, staticPageCommandSchema } from './service-static-pages.js';

type Context = Parameters<typeof createStaticPageService>[0];
const actor = { instanceId: 'test-kommune' };
const page = {
  id: '12',
  name: 'mitmachen',
  version: '5.2',
  content: '<p>Vorher</p>',
  createdAt: '2026-01-01T10:00:00Z',
  updatedAt: '2026-01-01T10:00:00Z',
};
const fallback = { ...page, id: '11', version: null };
const list = (...pages: (typeof page | typeof fallback)[]) => ({ publicHtmlFiles: pages });

const setup = (...steps: unknown[]) => {
  const graphql = vi.fn();
  for (const step of steps) {
    if (step instanceof Error) graphql.mockRejectedValueOnce(step);
    else graphql.mockResolvedValueOnce(step);
  }
  const context = {
    executeGraphqlWithConfig: graphql,
    loadValidatedInstanceConfig: vi.fn().mockResolvedValue({}),
  } satisfies Context;
  return { ...createStaticPageService(context), graphql };
};

describe('legacy HTML variants', () => {
  it('lists only metadata and addresses details by exact ID', async () => {
    const service = setup(list(fallback, page), list(fallback, page), list(fallback));
    expect(await service.listStaticPages(actor)).toEqual([
      expect.not.objectContaining({ content: expect.anything() }),
      expect.not.objectContaining({ content: expect.anything() }),
    ]);
    expect(service.graphql.mock.calls[0]?.[0].document).not.toContain(' content ');
    const result = await service.getStaticPage(actor, page.id);
    expect(result).toMatchObject({ id: page.id, version: page.version, canCopySource: true });
    expect(await service.getStaticPage(actor, page.id)).toBeNull();
    expect(service.graphql.mock.calls[1]?.[0].document).not.toMatch(/publicHtmlFile\(/);
  });

  it('blocks a version collision with an equivalent numeric variant', async () => {
    const service = setup(list(page));
    expect(
      await service.mutateStaticPage(actor, {
        action: 'create',
        name: page.name,
        version: '5.02.0',
        content: '<p>Neu</p>',
      })
    ).toEqual({ status: 'conflict' });
    expect(service.graphql).toHaveBeenCalledTimes(1);
  });

  it('returns the original HTML source with separate copy eligibility', async () => {
    const content = '<ul><li>Eintrag&nbsp;<br>&nbsp;</li></ul>';
    const service = setup(
      list({ ...page, content }),
      list({ ...page, content: content + '<script>removed</script>' })
    );

    expect(await service.getStaticPage(actor, page.id)).toMatchObject({
      content,
      canCopySource: true,
    });
    expect(await service.getStaticPage(actor, page.id)).toMatchObject({
      content: content + '<script>removed</script>',
      canCopySource: false,
    });
  });

  it('independently reads the created HTML variant returned by the mutation', async () => {
    const newPage = { ...fallback, content: '<p>Neu\u00a0<br />Absatz</p>' };
    const service = setup(
      list(page),
      { createOrUpdateStaticContent: { id: '11' } },
      list(page, newPage)
    );
    expect(
      await service.mutateStaticPage(actor, {
        action: 'create',
        name: fallback.name,
        version: null,
        content: '<p>Neu&nbsp;<br>Absatz</p>',
      })
    ).toMatchObject({
      status: 'saved',
      page: { id: '11', content: newPage.content, version: null },
    });
    expect(service.graphql.mock.calls[1]?.[0]).toMatchObject({
      allowRetry: false,
      variables: { name: page.name, version: null, content: newPage.content },
    });
  });

  it('writes to the selected ID and keeps name and version', async () => {
    const service = setup(
      list(page),
      list(fallback, page),
      { createOrUpdateStaticContent: { id: page.id } },
      list(fallback, { ...page, content: '<p>Neu</p>' })
    );
    const before = await service.getStaticPage(actor, page.id);
    expect(
      await service.mutateStaticPage(actor, {
        action: 'update',
        id: page.id,
        baseline: before?.fingerprint ?? '',
        content: '<p>Neu</p>',
      })
    ).toMatchObject({ status: 'saved', page: { id: page.id } });
    expect(service.graphql.mock.calls[2]?.[0]).toMatchObject({
      allowRetry: false,
      variables: { id: page.id, name: page.name, version: page.version, content: '<p>Neu</p>' },
    });
  });

  it('keeps image, alternative text, links and table cells when publishing a static page', async () => {
    const body =
      '<figure class="image"><img src="https://example.test/a.jpg" alt="Wappen"><figcaption>Wappen</figcaption></figure>' +
      '<p style="text-align: center;"><a href="/vereine">Vereine</a></p>' +
      '<table><tbody><tr><th scope="col">Verein</th><td>Lyra</td></tr></tbody></table>';
    const published = body
      .replace('alt="Wappen">', 'alt="Wappen" />')
      .replace('text-align: center;', 'text-align:center');
    const newPage = { ...fallback, content: published };
    const service = setup(
      list(page),
      { createOrUpdateStaticContent: { id: '11' } },
      list(page, newPage)
    );

    await expect(
      service.mutateStaticPage(actor, {
        action: 'create',
        name: fallback.name,
        version: null,
        content: body,
      })
    ).resolves.toMatchObject({ status: 'saved', page: { content: published } });
    expect(service.graphql.mock.calls[1]?.[0]).toMatchObject({ variables: { content: published } });
  });

  it.each([
    { ...page, name: 'legacyMixedCase' },
    { ...page, content: '<table><tr><td>Altbestand</td></tr></table>' },
  ])('allows correcting the HTML of an existing variant without renaming it', async (entry) => {
    const content = '<div><p>Neu</p></div>';
    const service = setup(
      list(entry),
      list(entry),
      { createOrUpdateStaticContent: { id: entry.id } },
      list({ ...entry, content })
    );
    const before = await service.getStaticPage(actor, entry.id);
    expect(
      await service.mutateStaticPage(actor, {
        action: 'update',
        id: entry.id,
        baseline: before?.fingerprint ?? '',
        content,
      })
    ).toMatchObject({ status: 'saved', page: { id: entry.id, name: entry.name, content } });
    expect(service.graphql.mock.calls[2]?.[0]).toMatchObject({
      variables: { id: entry.id, name: entry.name, version: entry.version, content },
    });
  });

  it.each([
    '<a target="_blank" rel="noopener noreferrer" href="https://example.com">Link</a>',
    '<a target="_blank" href="https://example.com">Link</a>',
  ])(
    'publishes a link regardless of attribute order or implicit tab protection',
    async (content) => {
      const saved =
        '<a href="https://example.com" target="_blank" rel="noopener noreferrer">Link</a>';
      const service = setup(
        list(page),
        list(page),
        { createOrUpdateStaticContent: { id: page.id } },
        list({ ...page, content: saved })
      );
      const before = await service.getStaticPage(actor, page.id);
      expect(
        await service.mutateStaticPage(actor, {
          action: 'update',
          id: page.id,
          baseline: before?.fingerprint ?? '',
          content,
        })
      ).toMatchObject({ status: 'saved', page: { content: saved } });
    }
  );

  it.each([
    '<p>Neu</p><script>removed</script>',
    '<a href="javascript:invalid">Link</a>',
    '<a target="_blank" rel="nofollow" href="https://example.com">Link</a>',
    '<p>Neu</p><!-- Redaktioneller Hinweis -->',
  ])('rejects source that would lose content before writing to Mainserver', async (content) => {
    const service = setup(list(page), list(page));
    const before = await service.getStaticPage(actor, page.id);
    expect(
      await service.mutateStaticPage(actor, {
        action: 'update',
        id: page.id,
        baseline: before?.fingerprint ?? '',
        content,
      })
    ).toEqual({ status: 'unsupported' });
    expect(service.graphql).toHaveBeenCalledTimes(2);
  });

  it('stops before deleting a concurrently changed variant', async () => {
    const service = setup(list(page), list({ ...page, content: '<p>Extern geändert</p>' }));
    const before = await service.getStaticPage(actor, page.id);
    expect(
      await service.mutateStaticPage(actor, {
        action: 'delete',
        id: page.id,
        baseline: before?.fingerprint ?? '',
      })
    ).toEqual({ status: 'conflict' });
    expect(service.graphql).toHaveBeenCalledTimes(2);
  });

  it('deletes only the selected variant and confirms its absence', async () => {
    const service = setup(
      list(page),
      list(page, fallback),
      { destroyRecord: { id: page.id, statusCode: 200 } },
      list(fallback)
    );
    const before = await service.getStaticPage(actor, page.id);
    expect(
      await service.mutateStaticPage(actor, {
        action: 'delete',
        id: page.id,
        baseline: before?.fingerprint ?? '',
      })
    ).toEqual({ status: 'deleted', id: page.id });
    expect(service.graphql.mock.calls[2]?.[0]).toMatchObject({
      allowRetry: false,
      variables: { id: page.id },
    });
  });

  it('performs an independent read after transport failure without sending a second write', async () => {
    const service = setup(list(page), list(page), new Error('timeout'), list(fallback));
    const before = await service.getStaticPage(actor, page.id);
    expect(
      await service.mutateStaticPage(actor, {
        action: 'delete',
        id: page.id,
        baseline: before?.fingerprint ?? '',
      })
    ).toEqual({ status: 'unconfirmed' });
    expect(service.graphql.mock.calls.map(([request]) => request.operationName)).toEqual([
      'StudioStaticPageDetail',
      'StudioStaticPageDetail',
      'StudioStaticPageDelete',
      'StudioStaticPageList',
    ]);
  });
});

it.each(['0', '0.0', '0.0.0', '00.000.00'])('rejects unreachable minimum version %s', (version) => {
  expect(
    staticPageCommandSchema.safeParse({
      action: 'create',
      name: 'mitmachen',
      version,
      content: '<p>Teilnehmen</p>',
    }).success
  ).toBe(false);
});
