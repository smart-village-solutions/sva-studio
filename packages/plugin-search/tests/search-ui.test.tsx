import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  navigate: vi.fn(),
  pathname: '/plugins/search',
  search: { q: 'city', types: [], categories: [], provider: '', page: 1 } as {
    q: string;
    types: string[];
    categories: string[];
    provider: string;
    page: number;
  },
}));
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => state.navigate,
  useSearch: () => state.search,
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string } }) => unknown;
  }) => select({ location: { pathname: state.pathname } }),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));
import { registerPluginTranslationResolver } from '@sva/plugin-sdk';
import { SearchHeader, SearchResultsPage } from '../src/index.js';
import { SearchFilters } from '../src/search-filters.js';
registerPluginTranslationResolver((key, vars) =>
  vars ? key + ' ' + Object.values(vars).join(' ') : key
);
beforeEach(() => {
  state.pathname = '/plugins/search';
  state.search = { q: 'city', types: [], categories: [], provider: '', page: 1 };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ available: true })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const data = {
  items: [
    {
      id: '42',
      contentType: 'news.article',
      title: 'Allowed city article',
      excerpt: 'Safe preview',
      href: '/admin/news/42',
      providerId: '1',
      providerName: 'Provider',
      categories: ['Culture'],
    },
  ],
  allowed: 20,
  denied: 30,
  unresolved: 0,
  complete: true,
  hasNextPage: false,
  options: {
    types: ['news.article'],
    categories: ['Culture'],
    providers: [{ id: '1', name: 'Provider' }],
  },
};
const findResultLink = async () =>
  within(await screen.findByRole('table', { name: 'search.table.caption' })).findByRole('link', {
    name: 'Allowed city article',
  });
describe('search interface', () => {
  it('keeps table controls and keyboard focus while reloading, but clears a changed access context', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data }))
      .mockImplementation(() => new Promise<Response>(() => undefined));
    vi.stubGlobal('fetch', fetcher);
    const view = render(<SearchResultsPage contextKey="org1" />);
    await findResultLink();
    const sorting = screen.getByRole('button', { name: 'search.table.title' });
    const filter = screen.getByLabelText('search.type');
    sorting.focus();
    state.search = { ...state.search, q: 'another city' };
    view.rerender(<SearchResultsPage contextKey="org1" />);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: 'search.table.title' })).toBe(sorting);
    expect(screen.getByLabelText('search.type')).toBe(filter);
    expect(document.activeElement).toBe(sorting);
    const table = screen.getByRole('table', { name: 'search.table.caption' });
    expect(within(table).queryByRole('link', { name: 'Allowed city article' })).toBeNull();
    view.rerender(<SearchResultsPage contextKey="org2" />);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
    expect(screen.queryByText('Allowed city article')).toBeNull();
  });
  it('uses standard table columns and emits external sorting with filters preserved', async () => {
    state.search = { ...state.search, categories: ['Culture'], page: 3 };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => Response.json({ data }))
    );
    render(<SearchResultsPage />);
    await screen.findByRole('table', { name: 'search.table.caption' });
    fireEvent.click(screen.getByRole('button', { name: 'search.table.title' }));
    expect(state.navigate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        search: expect.objectContaining({
          sortBy: 'title',
          sortDirection: 'desc',
          categories: ['Culture'],
          page: 1,
        }),
      })
    );
    expect(screen.getByRole('columnheader', { name: 'search.provider' })).toBeTruthy();
  });
  it('keeps exactly one header search field beside the results table', async () => {
    state.search = { ...state.search, q: '' };
    render(
      <>
        <SearchHeader onSearch={vi.fn()} />
        <SearchResultsPage />
      </>
    );
    expect(await screen.findByRole('search', { name: 'search.headerLandmark' })).toBeTruthy();
    expect(screen.getAllByRole('search')).toHaveLength(1);
    expect(screen.getAllByRole('searchbox')).toHaveLength(1);
    const submit = screen.getByRole('button', { name: 'search.submit' });
    expect(submit.getAttribute('type')).toBe('submit');
    submit.focus();
    expect(document.activeElement).toBe(submit);
  });
  it('waits for a search term and preserves filters when submitting a new term', async () => {
    state.search = { ...state.search, q: '', categories: ['Culture'] };
    const fetcher = vi.fn(async () => Response.json({ available: true }));
    vi.stubGlobal('fetch', fetcher);
    const view = render(
      <>
        <SearchHeader onSearch={vi.fn()} />
        <SearchResultsPage />
      </>
    );
    expect(screen.getByText('search.initial')).toBeTruthy();
    const searchbox = await screen.findByRole('searchbox');
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      '/api/v1/plugins/search/availability',
      expect.objectContaining({ cache: 'no-store' })
    );
    fireEvent.change(searchbox, { target: { value: ' new city ' } });
    fireEvent.click(screen.getByRole('button', { name: 'search.submit' }));
    expect(state.navigate).toHaveBeenCalledWith(
      expect.objectContaining({
        search: expect.objectContaining({ q: 'new city', categories: ['Culture'], page: 1 }),
      })
    );
    state.search = { ...state.search, q: 'from history' };
    view.rerender(
      <>
        <SearchHeader onSearch={vi.fn()} />
        <SearchResultsPage />
      </>
    );
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('from history');
  });
  it.each([
    ['search_not_configured', 'search.notConfigured'],
    ['search_context_changed', 'search.contextChanged'],
    ['search_unavailable', 'search.error'],
  ])('recovers from %s without displaying a raw server error', async (error, message) => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ error }, { status: 503 }))
      .mockImplementation(async () => Response.json({ data }));
    vi.stubGlobal('fetch', fetcher);
    render(<SearchResultsPage />);
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    fireEvent.click(screen.getByRole('button', { name: 'search.retry' }));
    await findResultLink();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('retries incomplete scans and navigates result pages with the current filters', async () => {
    state.search = { ...state.search, page: 2, provider: '1' };
    const fetcher = vi
      .fn()
      .mockImplementation(async () =>
        Response.json({ data: { ...data, complete: false, hasNextPage: true } })
      );
    vi.stubGlobal('fetch', fetcher);
    render(<SearchResultsPage />);
    await screen.findByText('search.incomplete');
    fireEvent.click(screen.getByRole('button', { name: 'search.previous' }));
    expect(state.navigate).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: expect.objectContaining({ page: 1, provider: '1' }) })
    );
    fireEvent.click(screen.getByRole('button', { name: 'search.next' }));
    expect(state.navigate).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: expect.objectContaining({ page: 3, provider: '1' }) })
    );
    fireEvent.click(screen.getByRole('button', { name: 'search.retry' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  });
  it('changes and removes business filters and resets paging', () => {
    const onChange = vi.fn();
    const query = {
      ...state.search,
      types: ['news.article'],
      categories: ['Culture'],
      provider: '1',
      page: 3,
    };
    render(
      <SearchFilters query={query} options={data.options} loading={false} onChange={onChange} />
    );
    fireEvent.change(screen.getByLabelText('search.provider'), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ provider: '', page: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'search.remove Provider' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ provider: '' }));
    fireEvent.click(screen.getByLabelText('search.category'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Culture' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ categories: [] }));
    fireEvent.click(screen.getByRole('button', { name: 'search.reset' }));
    expect(onChange).toHaveBeenLastCalledWith({
      ...query,
      types: [],
      categories: [],
      provider: '',
      page: 1,
    });
  });
  it('keeps the search field hidden until availability passes and hides it on failure', async () => {
    let available = false;
    const fetcher = vi.fn(async () => Response.json({ available }));
    vi.stubGlobal('fetch', fetcher);
    render(<SearchHeader onSearch={vi.fn()} />);
    expect(screen.queryByRole('search')).toBeNull();
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('search')).toBeNull();

    available = true;
    fireEvent.focus(window);
    expect(await screen.findByRole('search')).toBeTruthy();

    available = false;
    fireEvent.focus(window);
    await waitFor(() => expect(screen.queryByRole('search')).toBeNull());
  });
  it('submits the header query with a persistent search field', async () => {
    const onSearch = vi.fn();
    state.pathname = '/';
    render(<SearchHeader onSearch={onSearch} />);
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: ' city ' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(onSearch).toHaveBeenCalledWith('city');
    expect(screen.getByRole('search').className).not.toContain('hidden');
    expect(screen.getAllByRole('searchbox')).toHaveLength(1);
    const submit = screen.getByRole('button', { name: 'search.submit' });
    expect(submit.getAttribute('type')).toBe('submit');
    submit.focus();
    expect(document.activeElement).toBe(submit);
  });
  it('shows exact allowed and denied counts with safe accessible detail links', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => Response.json({ data }))
    );
    render(<SearchResultsPage contextKey="org1" locale="en" />);
    expect((await findResultLink()).getAttribute('href')).toBe('/admin/news/42');
    expect(screen.getByRole('status').textContent).toContain('20 30');
    expect(screen.getByLabelText('search.provider')).toBeTruthy();
    expect(vi.mocked(fetch).mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ headers: { 'Accept-Language': 'en' } })
    );
    expect(screen.queryByText('search.incomplete')).toBeNull();
  });
  it('distinguishes incomplete counts from final counts', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(async () =>
          Response.json({ data: { ...data, items: [], complete: false, unresolved: 2 } })
        )
    );
    render(<SearchResultsPage />);
    expect(await screen.findByText('search.incomplete')).toBeTruthy();
    expect(screen.getByText(/^search.available/)).toBeTruthy();
    expect(screen.queryByText(/^search.count/)).toBeNull();
    expect(screen.queryByText('search.empty')).toBeNull();
  });
  it('discards responses from an old access context', async () => {
    let resolveOld: ((value: Response) => void) | undefined;
    const fetcher = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveOld = resolve;
          })
      )
      .mockImplementation(async () => Response.json({ data: { ...data, items: [] } }));
    vi.stubGlobal('fetch', fetcher);
    const view = render(<SearchResultsPage key="org1" contextKey="org1" />);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    view.rerender(<SearchResultsPage key="org2" contextKey="org2" />);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    if (!resolveOld) throw new Error('missing pending request');
    resolveOld(Response.json({ data }));
    await screen.findByText('search.empty');
    expect(screen.queryByText('Allowed city article')).toBeNull();
  });
});

it('keeps further type selections available after the first filter is applied', async () => {
  const options = { ...data.options, types: ['news.article', 'events.event-record'] };
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async () => Response.json({ data: { ...data, options } }))
  );
  const view = render(<SearchResultsPage contextKey="org" />);
  await findResultLink();
  fireEvent.click(screen.getByLabelText('search.type'));
  fireEvent.click(screen.getByRole('checkbox', { name: 'search.types.news' }));
  expect(state.navigate).toHaveBeenLastCalledWith(
    expect.objectContaining({
      search: expect.objectContaining({ types: ['news.article'], page: 1 }),
    })
  );
  state.search = { ...state.search, types: ['news.article'] };
  view.rerender(<SearchResultsPage contextKey="org" />);
  await waitFor(() => expect(screen.queryByText('search.loading')).toBeNull());
  const trigger = screen.getByLabelText('search.type');
  if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('checkbox', { name: 'search.types.events' }));
  expect(state.navigate).toHaveBeenLastCalledWith(
    expect.objectContaining({
      search: expect.objectContaining({ types: ['news.article', 'events.event-record'] }),
    })
  );
});
