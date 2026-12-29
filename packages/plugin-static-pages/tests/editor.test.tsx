import type { HostContentListViewData } from '@sva/plugin-sdk';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StudioEditorLeaveGuardProvider } from '@sva/studio-ui-react';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => {
  const page = {
    id: '12',
    name: 'mitmachen',
    version: '5.10',
    content: '<p>Teilnehmen</p>',
    fingerprint: 'fingerprint',
    canUpdate: true,
    canCopy: true,
    canTransfer: true,
    historyId: 'core-ref' as string | null,
    scopeKey: 'stadt-a',
    owner: { type: 'account' as const, id: 'alice' },
    ownerDisplayName: 'Alice',
    updatedAt: '2026-01-02T03:04:05Z',
    createdAt: '2026-01-01T04:05:06Z',
  };
  return {
    detail: {
      ...page,
      variants: [
        { ...page, id: '11', version: '5.2', canDelete: true },
        { ...page, canDelete: true },
      ],
    },
    navigate: vi.fn(),
    refetch: vi.fn(),
    queryState: 'ready',
    queryError: false,
    pathname: '/admin/static-pages',
    locationState: {} as Record<string, unknown>,
    canCreate: false,
    canRead: false,
    search: {} as Record<string, unknown>,
  };
});

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    state,
    ...props
  }: ComponentProps<'a'> & {
    to: string;
    params?: { id: string };
    search?: unknown;
    state?: unknown;
  }) => {
    const values =
      search === true
        ? fixture.search
        : typeof search === 'function'
          ? search(fixture.search)
          : search;
    const paramsString = new URLSearchParams();
    for (const [key, value] of Object.entries(values ?? {})) {
      if (value !== undefined) paramsString.set(key, String(value));
    }
    const query = paramsString.toString();
    return (
      <a
        {...props}
        href={to.replace('$id', params?.id ?? '') + (query ? '?' + query : '')}
        onClick={(event) => {
          event.preventDefault();
          if (typeof state === 'function') fixture.locationState = state(fixture.locationState);
        }}
      >
        {children}
      </a>
    );
  },
  useLocation: (options?: {
    select: (location: {
      pathname: string;
      state: Record<string, unknown>;
      search: Record<string, unknown>;
    }) => unknown;
  }) => {
    const location = {
      pathname: fixture.pathname,
      state: fixture.locationState,
      search: fixture.search,
    };
    return options ? options.select(location) : location;
  },
  useNavigate: () => fixture.navigate,
  useParams: () => ({ id: '12' }),
  useSearch: () => fixture.search,
}));
vi.mock('@sva/plugin-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/plugin-sdk')>()),
  resolveStandardContentAccessCapabilities: () => ({
    canCreate: fixture.canCreate,
    canRead: fixture.canRead,
  }),
}));
vi.mock('@sva/studio-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/studio-ui-react')>()),
  RichTextHtmlEditor: ({
    value,
    disabled,
    onChange,
  }: {
    value: string;
    disabled: boolean;
    onChange: (value: string) => void;
  }) => (
    <textarea
      aria-label="editor"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  ),
  StudioContentHistory: () => <span>history-host</span>,
  ContentOwnershipPanel: ({
    currentOwner,
    canTransfer,
    onTransfer,
    loadTargets,
    labels,
  }: ComponentProps<typeof import('@sva/studio-ui-react').ContentOwnershipPanel>) => (
    <section>
      <span>{currentOwner.displayName}</span>
      {canTransfer ? (
        <button
          onClick={async (event) => {
            const button = event.currentTarget;
            try {
              const targets = await loadTargets({
                type: 'organization',
                page: 1,
                search: 'Redaktion',
              });
              await onTransfer(targets.items[0]);
              button.dataset.result = 'transferred';
            } catch {
              button.dataset.result = 'failed';
            }
          }}
        >
          {labels.transferAction}
        </button>
      ) : null}
    </section>
  ),
  StudioDetailTabs: ({
    tabs,
    value,
    onValueChange,
  }: {
    tabs: { id: string; label: string; panel: ReactNode }[];
    value: string;
    onValueChange: (id: string) => void;
  }) => (
    <div>
      {tabs.map((tab) => (
        <button key={tab.id} onClick={() => onValueChange(tab.id)}>
          {tab.label}
        </button>
      ))}
      {tabs.find((tab) => tab.id === value)?.panel}
    </div>
  ),
  useStudioTableInvalidation: () => vi.fn(),
  useStudioTableQuery: () => ({
    state: fixture.queryState,
    error: fixture.queryError,
    data: fixture.detail,
    refetch: fixture.refetch,
  }),
}));

import { StaticPagesCreate, StaticPagesDetail } from '../src/editor.js';
import { StaticPagesList } from '../src/pages.js';

const listData = (
  rows: readonly (typeof fixture.detail.variants)[number][] = fixture.detail.variants,
  pagination = { page: 1, pageSize: 10, total: rows.length }
): HostContentListViewData => ({
  items:
    fixture.queryState === 'ready'
      ? rows.map((row) => ({
          id: row.id,
          instanceId: 'stadt-a',
          contentType: 'static-pages.page',
          title: row.name,
          ownerDisplayName: row.ownerDisplayName,
          authorDisplayMode: 'user',
          author: 'Alice',
          createdAt: row.createdAt,
          createdBy: 'alice',
          updatedAt: row.updatedAt,
          updatedBy: 'alice',
          payload: {
            staticPageVariant: { name: row.name, version: row.version, latest: row.id === '12' },
          },
          status: 'published',
          validationState: 'valid',
          historyRef: '',
        }))
      : [],
  pagination,
  isLoading: fixture.queryState === 'loading',
  isTotalFinal: fixture.queryState === 'ready',
  error: fixture.queryError ? 'static-pages.error' : undefined,
  retry: fixture.refetch,
});

afterEach(() => {
  cleanup();
  fixture.navigate.mockClear();
  fixture.refetch.mockClear();
  fixture.queryState = 'ready';
  fixture.queryError = false;
  fixture.pathname = '/admin/static-pages';
  fixture.locationState = {};
  fixture.canCreate = false;
  fixture.canRead = false;
  fixture.detail.variants[1].canDelete = true;
  fixture.detail.canCopy = true;
  fixture.detail.historyId = 'core-ref';
  fixture.search = {};
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('static page detail editor', () => {
  it('shows the variant controls above rich text and opens the three planned tabs', () => {
    render(<StaticPagesDetail />);
    const picker = screen.getByRole('combobox', { name: 'static-pages.fields.selection' });
    expect((picker as HTMLSelectElement).value).toBe('12');
    expect(screen.getAllByRole('option').map((item) => item.textContent)).toEqual(['5.10', '5.2']);
    expect(screen.getByText('static-pages.actions.copy')).toBeTruthy();
    expect(
      picker.compareDocumentPosition(screen.getByRole('textbox', { name: 'editor' })) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'static-pages.tab.management' }));
    expect(screen.getByText('Alice')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'static-pages.tab.history' }));
    expect(screen.getByText('history-host')).toBeTruthy();
  });

  it('discards the draft in place only after confirmation and restores focus', async () => {
    render(<StaticPagesDetail />);
    const editor = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'editor' });
    fireEvent.change(editor(), { target: { value: 'Entwurf' } });
    fireEvent.click(getButton('static-pages.actions.cancel'));
    fireEvent.click(getButton('static-pages.discard.continue'));
    expect(editor().value).toBe('Entwurf');
    await waitFor(() =>
      expect(document.activeElement).toBe(getButton('static-pages.actions.cancel'))
    );
    fireEvent.click(getButton('static-pages.actions.cancel'));
    fireEvent.click(getButton('static-pages.discard.confirm'));
    expect(editor().value).toBe(fixture.detail.content);
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('link', { name: 'static-pages.actions.back' })
      )
    );
    expect(fixture.navigate).not.toHaveBeenCalled();
  });

  it('keeps unsaved text until the editor explicitly confirms a variant switch', () => {
    render(<StaticPagesDetail />);
    fireEvent.change(screen.getByRole('textbox', { name: 'editor' }), {
      target: { value: 'Entwurf' },
    });
    const picker = screen.getByRole('combobox', { name: 'static-pages.fields.selection' });
    fireEvent.change(picker, { target: { value: '11' } });
    expect(fixture.navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'static-pages.switch.stay' }));
    expect((screen.getByRole('textbox', { name: 'editor' }) as HTMLTextAreaElement).value).toBe(
      'Entwurf'
    );
    fireEvent.change(picker, { target: { value: '11' } });
    fireEvent.click(screen.getByRole('button', { name: 'static-pages.switch.discard' }));
    expect(fixture.navigate).toHaveBeenCalledWith(
      expect.objectContaining({ params: { id: '11' } })
    );
  });
});

describe('static page overview and creation', () => {
  it('links each row to its own variant and marks the latest', () => {
    render(<StaticPagesList contentList={listData()} />);
    const old = screen.getAllByRole('row').find((row) => row.textContent?.includes('5.2'));
    const latest = screen.getAllByRole('row').find((row) => row.textContent?.includes('5.10'));
    if (!old || !latest) throw new Error('Expected both variants');
    expect(
      within(old)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(['/admin/static-pages/11', '/admin/static-pages/11']);
    expect(within(latest).getByText('static-pages.variants.latest')).toBeTruthy();
    expect(within(old).queryByText('static-pages.variants.latest')).toBeNull();
  });

  it('explains an invalid copy version at the field and guards the draft', () => {
    fixture.search = { sourceId: '12' };
    const register = vi.fn<(isDirty: () => boolean) => () => void>(() => () => undefined);
    render(
      <StudioEditorLeaveGuardProvider register={register}>
        <StaticPagesCreate />
      </StudioEditorLeaveGuardProvider>
    );
    const field = screen.getByRole('textbox', { name: 'static-pages.fields.version' });
    fireEvent.click(screen.getAllByRole('button', { name: 'static-pages.actions.publish' })[0]);
    expect(screen.getByText('static-pages.validation.versionRequired')).toBeTruthy();
    expect(document.activeElement).toBe(field);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(field, { target: { value: 'beta' } });
    expect(screen.getByText('static-pages.validation.versionFormat')).toBeTruthy();
    expect(register.mock.lastCall?.[0]()).toBe(true);
    fireEvent.change(field, { target: { value: '5.3.0' } });
    expect(screen.queryByText('static-pages.validation.versionFormat')).toBeNull();
  });

  it('acknowledges the draft before navigating to the confirmed page', async () => {
    const register = vi.fn<(isDirty: () => boolean) => () => void>(() => () => undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          data: { status: 'saved', page: { id: '13' } },
        })
      )
    );
    render(
      <StudioEditorLeaveGuardProvider register={register}>
        <StaticPagesCreate />
      </StudioEditorLeaveGuardProvider>
    );
    const field = screen.getByRole('textbox', { name: 'static-pages.fields.name' });
    fireEvent.change(field, { target: { value: 'neue-seite' } });
    expect(register.mock.lastCall?.[0]()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'static-pages.actions.publish' }));
    await waitFor(() =>
      expect(fixture.navigate).toHaveBeenCalledWith(
        expect.objectContaining({ params: { id: '13' } })
      )
    );
    expect(register.mock.lastCall?.[0]()).toBe(false);
  });
});

it('retains conflict recovery on discard and loads the current content without a new draft', async () => {
  const latest = { ...fixture.detail, content: '<p>Aktueller Stand</p>', fingerprint: 'latest' };
  const fetchPage = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: { status: 'conflict' } }))
    .mockResolvedValueOnce(Response.json({ data: latest }));
  vi.stubGlobal('fetch', fetchPage);
  render(<StaticPagesDetail />);
  const editor = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'editor' });
  fireEvent.change(editor(), { target: { value: 'Entwurf' } });
  fireEvent.click(getButton('static-pages.actions.update'));
  expect(await screen.findByText('static-pages.outcome.conflict')).toBeTruthy();

  fireEvent.click(getButton('static-pages.actions.cancel'));
  fireEvent.click(getButton('static-pages.discard.confirm'));
  expect(editor().value).toBe(fixture.detail.content);
  expect(screen.getByText('static-pages.outcome.conflict')).toBeTruthy();
  fireEvent.click(getButton('static-pages.actions.refresh'));
  await waitFor(() => expect(editor().value).toBe(latest.content));
  expect(screen.queryByRole('button', { name: 'static-pages.actions.cancel' })).toBeNull();
  expect(fetchPage).toHaveBeenCalledTimes(2);
});

it('offers a persistent readback action when an update has an unconfirmed outcome', async () => {
  const fetchPage = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: { status: 'unconfirmed' } }))
    .mockResolvedValue(Response.json({ data: fixture.detail }));
  vi.stubGlobal('fetch', fetchPage);
  render(<StaticPagesDetail />);
  fireEvent.change(screen.getByRole('textbox', { name: 'editor' }), {
    target: { value: 'Entwurf' },
  });
  fireEvent.click(screen.getAllByRole('button', { name: 'static-pages.actions.update' })[0]);
  const result = await screen.findByRole('alert');
  expect(within(result).getByText('static-pages.outcome.unconfirmed')).toBeTruthy();
  fireEvent.click(within(result).getByRole('button', { name: 'static-pages.actions.refresh' }));
  expect(await screen.findByText('static-pages.outcome.reloaded')).toBeTruthy();
  fireEvent.click(screen.getByText('static-pages.outcome.current'));
  const publishedSource = screen.getByRole('textbox', { name: 'static-pages.fields.htmlSource' });
  expect(publishedSource).toHaveProperty('readOnly', true);
  expect(publishedSource).toHaveProperty('value', fixture.detail.content);
  expect(fetchPage).toHaveBeenCalledTimes(2);
  expect(fetchPage.mock.calls[1]?.[1].method).toBeUndefined();
  expect((screen.getByRole('textbox', { name: 'editor' }) as HTMLTextAreaElement).value).toBe(
    'Entwurf'
  );
});

it('preserves the source draft when publishing unsupported HTML is rejected', async () => {
  const fetchPage = vi.fn().mockResolvedValue(Response.json({ data: { status: 'unsupported' } }));
  vi.stubGlobal('fetch', fetchPage);
  render(<StaticPagesDetail />);
  const editor = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'editor' });
  const draft = '<p>Entwurf</p><table><tr><td>Text</td></tr></table>';
  fireEvent.change(editor, { target: { value: draft } });
  fireEvent.click(getButton('static-pages.actions.update'));

  expect(await screen.findByText('static-pages.outcome.unsupported')).toBeTruthy();
  expect(editor.value).toBe(draft);
  expect(getButton('static-pages.actions.update')).toHaveProperty('disabled', false);
  expect(fetchPage).toHaveBeenCalledTimes(1);
});

const getButton = (key: string) => screen.getAllByRole('button', { name: key })[0];
const submit = () => fireEvent.click(getButton('static-pages.actions.publish'));
const setName = (value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'static-pages.fields.name' }), {
    target: { value },
  });
const openManagement = () => {
  render(<StaticPagesDetail />);
  fireEvent.click(getButton('static-pages.tab.management'));
};

it('explains that a forbidden write did not publish and keeps the editor enabled', async () => {
  const fetchPage = vi.fn(async () => new Response(null, { status: 403 }));
  vi.stubGlobal('fetch', fetchPage);
  render(<StaticPagesDetail />);
  const editor = screen.getByRole('textbox', { name: 'editor' }) as HTMLTextAreaElement;
  fireEvent.change(editor, { target: { value: 'Neuer Inhalt' } });
  fireEvent.click(getButton('static-pages.actions.update'));
  expect(await screen.findByText('static-pages.outcome.denied')).toBeTruthy();
  expect(editor.disabled).toBe(false);
  expect(fetchPage).toHaveBeenCalledTimes(1);
});

it('publishes the selected draft before switching to another variant', async () => {
  const fetchPage = vi.fn(async () =>
    Response.json({
      data: {
        status: 'saved',
        page: { ...fixture.detail, content: 'Neuer Inhalt' },
        reconciliationRequired: true,
      },
    })
  );
  vi.stubGlobal('fetch', fetchPage);
  render(<StaticPagesDetail />);
  fireEvent.change(screen.getByRole('textbox', { name: 'editor' }), {
    target: { value: 'Neuer Inhalt' },
  });
  fireEvent.change(screen.getByRole('combobox', { name: 'static-pages.fields.selection' }), {
    target: { value: '11' },
  });
  fireEvent.click(getButton('static-pages.switch.publish'));
  await waitFor(() =>
    expect(fixture.navigate).toHaveBeenCalledWith(expect.objectContaining({ params: { id: '11' } }))
  );
  expect(fixture.navigate.mock.lastCall?.[0].state({})).toMatchObject({
    staticPageReconciliation: true,
  });
  expect(fetchPage).toHaveBeenCalledWith(
    expect.stringMatching(/\/12$/),
    expect.objectContaining({ method: 'PATCH' })
  );
});

it('normalizes and validates a new key and verifies an uncertain creation without resubmitting', async () => {
  const fetchPage = vi
    .fn()
    .mockRejectedValueOnce(new Error('timeout'))
    .mockResolvedValueOnce(
      Response.json({ data: [{ ...fixture.detail, id: '15', name: 'gruesse', version: null }] })
    );
  vi.stubGlobal('fetch', fetchPage);
  render(<StaticPagesCreate />);
  submit();
  expect(screen.getByText('static-pages.validation.keyRequired')).toBeTruthy();
  setName('a'.repeat(256));
  expect(screen.getByText('static-pages.validation.keyLength')).toBeTruthy();
  setName(' Grüße ');
  const key = screen.getByRole('textbox', { name: 'static-pages.fields.name' }) as HTMLInputElement;
  fireEvent.blur(key);
  expect(key.value).toBe('gruesse');
  fireEvent.change(screen.getByRole('textbox', { name: 'editor' }), {
    target: { value: '<p>Hallo</p>' },
  });
  submit();
  fireEvent.click(within(await screen.findByRole('alert')).getByRole('button'));
  await waitFor(() =>
    expect(fixture.navigate).toHaveBeenCalledWith(expect.objectContaining({ params: { id: '15' } }))
  );
  expect(fixture.navigate.mock.lastCall?.[0].state({})).toMatchObject({
    staticPageReconciliation: true,
  });
  expect(fetchPage.mock.calls.map((call) => call[1].method)).toEqual(['POST', undefined]);
});

it('keeps the editor available for a variant that cannot be copied and displays empty history', () => {
  fixture.detail.canCopy = false;
  fixture.detail.historyId = null;
  render(<StaticPagesDetail />);
  expect(screen.getByRole('textbox', { name: 'editor' })).toHaveProperty(
    'value',
    fixture.detail.content
  );
  fireEvent.click(getButton('static-pages.tab.history'));
  expect(screen.getByText('static-pages.emptyHistory')).toBeTruthy();
});

it('keeps filters in the list URL and passes the current context to detail links', () => {
  const view = render(<StaticPagesList contentList={listData()} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'static-pages.fields.search' }), {
    target: { value: 'MitM' },
  });
  const firstSearch = fixture.navigate.mock.lastCall?.[0].search;
  expect(firstSearch).toMatchObject({ q: 'MitM' });
  fixture.search = firstSearch;
  view.rerender(<StaticPagesList contentList={listData()} />);
  expect(screen.getAllByRole('row')).toHaveLength(3);
  expect(screen.getAllByRole('link', { name: 'mitmachen' })[0]?.getAttribute('href')).toContain(
    '?q=MitM'
  );

  fireEvent.change(screen.getByRole('combobox', { name: 'static-pages.fields.filter' }), {
    target: { value: 'standard' },
  });
  const secondSearch = fixture.navigate.mock.lastCall?.[0].search;
  expect(secondSearch).toMatchObject({ q: 'MitM', version: 'standard' });
  fixture.search = secondSearch;
  view.rerender(<StaticPagesList contentList={listData([])} />);
  expect(screen.getByText('static-pages.list.noMatches')).toBeTruthy();
});

it('renders the host page and opens the next page through the URL', () => {
  const rows = Array.from({ length: 11 }, (_, index) => ({
    ...fixture.detail,
    id: String(index + 1),
    name: `Seite ${index + 1}`,
    canDelete: true,
  }));
  const secondPage = listData(rows.slice(10), { page: 2, pageSize: 10, total: 11 });
  fixture.search = { page: 99, pageSize: 10 };
  const view = render(
    <StaticPagesList contentList={listData([], { page: 99, pageSize: 10, total: 11 })} />
  );
  const stalePageSearch = fixture.navigate.mock.lastCall?.[0].search;
  expect(stalePageSearch(fixture.search)).toEqual({ page: 2, pageSize: 10 });
  fixture.search = { page: 2, pageSize: 10 };
  view.rerender(<StaticPagesList contentList={secondPage} />);
  expect(screen.getAllByRole('row')).toHaveLength(2);
  expect(within(screen.getByRole('table')).getByRole('link', { name: 'Seite 11' })).toBeTruthy();
  expect(getButton('static-pages.list.next')).toHaveProperty('disabled', true);

  fireEvent.change(screen.getByRole('combobox', { name: 'static-pages.list.pageSize' }), {
    target: { value: '25' },
  });
  expect(fixture.navigate.mock.lastCall?.[0].search).toMatchObject({
    pageSize: 25,
    page: undefined,
  });

  fixture.search = { page: 1, pageSize: 10 };
  view.rerender(
    <StaticPagesList
      contentList={listData(rows.slice(0, 10), { page: 1, pageSize: 10, total: 11 })}
    />
  );
  expect(within(screen.getByRole('table')).queryByRole('link', { name: 'Seite 11' })).toBeNull();
  fireEvent.click(getButton('static-pages.list.next'));
  expect(fixture.navigate.mock.lastCall?.[0].search).toMatchObject({ pageSize: 10, page: 2 });
  fixture.search = fixture.navigate.mock.lastCall?.[0].search;
  view.rerender(<StaticPagesList contentList={secondPage} />);
  expect(within(screen.getByRole('table')).getByRole('link', { name: 'Seite 11' })).toBeTruthy();
});

it.each(['/admin/content', '/admin/static-pages'])('keeps the variant origin for %s', (pathname) => {
  fixture.pathname = pathname;
  fixture.search = { q: 'mit', pageSize: 10, ...(pathname === '/admin/content' ? { type: 'static-pages.page' } : {}) };
  fixture.locationState = { contentListReturn: { rowId: 'stale', search: {} } };
  render(<StaticPagesList contentList={listData()} />);
  const [link] = screen.getAllByRole('link', { name: 'mitmachen' });
  if (!link) throw new Error('Missing variant link');
  fireEvent.click(link);
  expect(fixture.locationState.staticPagesReturnFocus).toBe('11');
  expect(fixture.locationState.contentListReturn).toEqual(
    pathname === '/admin/content' ? { rowId: '11', search: fixture.search } : undefined
  );
});

it('returns from a static page to the originating content list with its search parameters', () => {
  fixture.locationState = {
    contentListReturn: {
      rowId: '12',
      search: { type: 'static-pages.page', page: 2, pageSize: 50, sortDirection: 'desc' },
    },
  };
  render(<StaticPagesDetail />);

  const back = screen.getByRole<HTMLAnchorElement>('link', { name: 'static-pages.actions.back' });
  const destination = new URL(back.href);
  expect(destination.pathname).toBe('/admin/content');
  expect(Object.fromEntries(destination.searchParams)).toEqual({
    type: 'static-pages.page',
    page: '2',
    pageSize: '50',
    sortDirection: 'desc',
  });
});

it('returns focus to the visible matching variant link when returning to the list', async () => {
  fixture.locationState = { staticPagesReturnFocus: '11' };
  const rect = new DOMRect();
  vi.spyOn(HTMLAnchorElement.prototype, 'getClientRects').mockReturnValue(
    Object.assign([rect], { item: (index: number) => (index === 0 ? rect : null) })
  );
  render(<main id="main-content" tabIndex={-1}><StaticPagesList contentList={listData()} /></main>);
  screen.getByRole('main').focus();
  const link = screen
    .getAllByRole('link', { name: 'mitmachen' })
    .find((row) => row.getAttribute('href') === '/admin/static-pages/11');
  expect(link).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(link));
});

it('shows the fallback before deleting the active variant', async () => {
  const fetchPage = vi.fn(async () => Response.json({ data: { status: 'deleted' } }));
  vi.stubGlobal('fetch', fetchPage);
  openManagement();
  fireEvent.click(getButton('static-pages.actions.delete'));
  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText('static-pages.delete.fallback')).toBeTruthy();
  fireEvent.click(within(dialog).getByRole('button', { name: 'static-pages.actions.delete' }));
  await waitFor(() =>
    expect(fixture.navigate).toHaveBeenCalledWith(expect.objectContaining({ params: { id: '11' } }))
  );
  expect(fetchPage).toHaveBeenCalledWith(
    expect.stringMatching(/\/12$/),
    expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ baseline: 'fingerprint' }) })
  );
});

it('reads another variant before deletion and keeps the dialog open on conflict', async () => {
  const fetchPage = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        data: { ...fixture.detail, id: '11', version: '5.2', fingerprint: 'fresh-11' },
      })
    )
    .mockResolvedValueOnce(new Response(null, { status: 409 }));
  vi.stubGlobal('fetch', fetchPage);
  openManagement();
  fireEvent.click(screen.getAllByRole('button', { name: 'static-pages.actions.delete' })[1]);
  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText('static-pages.delete.missing')).toBeTruthy();
  fireEvent.click(within(dialog).getByRole('button', { name: 'static-pages.actions.delete' }));
  expect(await within(dialog).findByText('static-pages.outcome.conflict')).toBeTruthy();
  expect(fetchPage.mock.calls.map((call) => call[1].method)).toEqual([undefined, 'DELETE']);
  expect(fetchPage.mock.lastCall?.[1].body).toBe(JSON.stringify({ baseline: 'fresh-11' }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'content.ownership.cancel' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

it('loads transfer candidates and refreshes the group after a confirmed transfer', async () => {
  const principal = { type: 'organization', id: 'redaktion' };
  const fetchPage = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: { items: [{ principal }] } }))
    .mockResolvedValueOnce(Response.json({ data: { status: 'transferred' } }));
  vi.stubGlobal('fetch', fetchPage);
  openManagement();
  fireEvent.click(getButton('content.ownership.transferAction'));
  await waitFor(() => expect(fixture.refetch).toHaveBeenCalledOnce());
  expect(fetchPage.mock.calls[0]?.[0]).toMatch(
    /\/12\/targets\?type=organization&page=1&q=Redaktion$/
  );
  expect(fetchPage.mock.lastCall?.[1].body).toBe(JSON.stringify(principal));
});

it('displays the overview loading and retry states and only offers creation when granted', () => {
  fixture.canCreate = true;
  fixture.queryState = 'loading';
  const view = render(<StaticPagesList contentList={listData()} />);
  expect(screen.getByText('static-pages.loading')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'static-pages.actions.create' })).toBeNull();
  fixture.canRead = true;
  view.rerender(<StaticPagesList contentList={listData()} />);
  expect(
    screen.getByRole('link', { name: 'static-pages.actions.create' }).getAttribute('href')
  ).toBe('/admin/static-pages/new');
  fixture.queryState = 'error';
  fixture.queryError = true;
  view.rerender(<StaticPagesList contentList={listData()} />);
  expect(screen.getByText('static-pages.error')).toBeTruthy();
  fireEvent.click(screen.getByRole('button'));
  expect(fixture.refetch).toHaveBeenCalledOnce();
});

it('does not open a copy without permission or a successfully read source', () => {
  fixture.search = { sourceId: '12' };
  fixture.detail.canCopy = false;
  const view = render(<StaticPagesCreate />);
  expect(screen.getByText('static-pages.error')).toBeTruthy();
  expect(screen.queryByRole('textbox', { name: 'editor' })).toBeNull();
  fixture.queryState = 'loading';
  view.rerender(<StaticPagesCreate />);
  expect(screen.getByText('static-pages.loading')).toBeTruthy();
});

it('reports when an uncertain create is absent and unlocks the draft for a deliberate retry', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: { status: 'unconfirmed' } }))
      .mockResolvedValueOnce(Response.json({ data: [] }))
  );
  render(<StaticPagesCreate />);
  setName('neue-seite');
  submit();
  fireEvent.click(within(await screen.findByRole('alert')).getByRole('button'));
  expect(await screen.findByText('static-pages.outcome.checkedMissing')).toBeTruthy();
  expect((screen.getByRole('textbox', { name: 'editor' }) as HTMLTextAreaElement).disabled).toBe(
    false
  );
  expect(fixture.navigate).not.toHaveBeenCalled();
});

it('shows a confirmed update with outstanding Studio reconciliation', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        data: {
          status: 'saved',
          page: { ...fixture.detail, content: 'Neuer Inhalt' },
          reconciliationRequired: true,
        },
      })
    )
  );
  render(<StaticPagesDetail />);
  fireEvent.change(screen.getByRole('textbox', { name: 'editor' }), {
    target: { value: 'Neuer Inhalt' },
  });
  fireEvent.click(getButton('static-pages.actions.update'));
  expect(await screen.findByText('static-pages.outcome.reconciliation')).toBeTruthy();
  expect(fixture.refetch).toHaveBeenCalledOnce();
});

it('does not offer deletion for a variant without a matching scope', () => {
  fixture.detail.variants[1].canDelete = false;
  openManagement();
  expect(screen.getAllByRole('button', { name: 'static-pages.actions.delete' })).toHaveLength(1);
});

it('leaves untouched drafts out of the way when switching variants', () => {
  render(<StaticPagesDetail />);
  fireEvent.change(screen.getByRole('combobox', { name: 'static-pages.fields.selection' }), {
    target: { value: '11' },
  });
  expect(fixture.navigate).toHaveBeenCalledWith(expect.objectContaining({ params: { id: '11' } }));
  expect(screen.queryByText('static-pages.switch.title')).toBeNull();
});

it('shows a pending Studio follow-up after returning to the list', () => {
  fixture.locationState = { staticPageReconciliation: true };
  render(<StaticPagesList contentList={listData()} />);
  expect(screen.getByText('static-pages.outcome.reconciliation')).toBeTruthy();
});
