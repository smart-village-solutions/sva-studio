import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentOwnershipSlotsProvider, StudioTableQueryProvider } from '@sva/studio-ui-react';
import { publishSessionAccessSnapshot, registerPluginTranslationResolver, type HostContentListViewData } from '@sva/plugin-sdk';
import { JobsCreatePage, JobsEditPage } from '../src/jobs.pages.js';
import { JobsListPage } from '../src/jobs.list.js';
import { createJobDefaults, emptyJobCompany } from '../src/contract.js';
import { pluginJobsTranslations } from '../src/plugin.translations.js';
const api = vi.hoisted(() => ({
  categories: vi.fn(),
  get: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
  navigate: vi.fn(),
  history: vi.fn(),
  search: {} as Record<string, unknown>,
}));
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    search,
    children,
  }: Readonly<{
    to: string;
    params?: { id: string };
    search?: Record<string, unknown>;
    children: React.ReactNode;
  }>) => (
    <a
      href={`${to.replace('$id', params?.id ?? '')}${
        search
          ? `?${new URLSearchParams(
              Object.entries(search)
                .filter(([, value]) => value !== undefined)
                .map(([key, value]) => [key, String(value)])
            )}`
          : ''
      }`}
    >
      {children}
    </a>
  ),
  useLocation: () => ({ state: {} }),
  useParams: () => ({ id: '42' }),
  useSearch: () => api.search,
  useNavigate: () => api.navigate,
}));
vi.mock('@sva/plugin-sdk', async (original) => ({
  ...(await original<object>()),
  fetchIamContentHistory: api.history,
}));
vi.mock('../src/jobs.api.js', async (original) => ({
  ...(await original<object>()),
  listJobCategories: api.categories,
  getJob: api.get,
  saveJob: api.save,
  removeJob: api.remove,
}));
vi.mock('../src/jobs.form-media.js', () => ({ JobMediaFields: () => null }));
vi.mock('../src/jobs.map.js', () => ({ JobMap: () => null }));
const record = {
  id: '42',
  genericType: 'Job' as const,
  title: 'Stadtentwicklung',
  visible: false,
  updatedAt: '2026-11-01T12:00:00Z',
  contentFingerprint: 'a'.repeat(64),
  dataProvider: { id: '7', name: 'Personalamt' },
  input: {
    ...createJobDefaults('2026-11-07'),
    title: 'Stadtentwicklung',
    employmentType: 'Vollzeit',
    companies: [{ ...emptyJobCompany(), name: 'Stadtverwaltung' }],
  },
};
const projectedJob = {
  id: record.id,
  instanceId: 'fixture',
  contentType: 'jobs.job',
  title: record.title,
  updatedAt: record.updatedAt,
  updatedBy: 'editor',
  createdAt: record.updatedAt,
  createdBy: 'editor',
  author: 'editor',
  authorDisplayMode: 'user',
  ownerDisplayName: record.dataProvider.name,
  credentialSource: 'user',
  status: 'draft',
  validationState: 'valid',
  historyRef: 'job-42',
  payload: { jobList: {
    employer: 'Stadtverwaltung',
    employmentType: 'Vollzeit',
    publicationDate: '2026-11-07',
    dateEnd: '2026-12-05',
    visible: false,
  } },
} as const satisfies HostContentListViewData['items'][number];
const snapshot = {
  items: [projectedJob],
  pagination: { page: 1, pageSize: 25, total: 1 },
  isLoading: false,
  isTotalFinal: true,
  retry: () => undefined,
} satisfies HostContentListViewData;
const ProjectedJobsList = (props: React.ComponentProps<typeof JobsListPage>) => (
  <JobsListPage
    contentList={snapshot}
    principalControl={{ kind: 'fixed', value: 'user', label: 'Persönlich' }}
    {...props}
  />
);
beforeEach(() => {
  vi.clearAllMocks();
  api.search = {};
  api.navigate.mockReset();
  api.history.mockResolvedValue([]);
  sessionStorage.clear();
  const actions = ['jobs.read', 'jobs.create', 'jobs.update', 'jobs.delete'];
  publishSessionAccessSnapshot({
    isResolved: true,
    subjectId: 'editor',
    instanceId: 'fixture',
    assignedModules: ['jobs'],
    roles: [],
    permissionActions: actions,
    unscopedPermissionActions: actions,
  });
  registerPluginTranslationResolver((key, variables = {}) => {
    const value = key
      .split('.')
      .slice(1)
      .reduce<unknown>(
        (node, key) =>
          node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined,
        pluginJobsTranslations.de.jobs
      );
    return typeof value === 'string'
      ? value.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(variables[name] ?? ''))
      : key;
  });
  api.categories.mockResolvedValue([{ id: '1', name: 'Vollzeit' }]);
  api.get.mockResolvedValue({ data: record, access: { 'jobs.update': true, 'jobs.delete': true } });
  api.save.mockResolvedValue(record);
  api.remove.mockResolvedValue({ id: '42', deleted: true });
});

it('renders the shared host ownership panel in the existing content basis tab', async () => {
  render(
    <ContentOwnershipSlotsProvider value={{ panel: <p>Host-Inhaber</p> }}>
      <JobsEditPage />
    </ContentOwnershipSlotsProvider>
  );

  const panel = await screen.findByText('Host-Inhaber');
  expect(within(screen.getByRole('tabpanel', { name: 'Basis' })).getByText('Host-Inhaber')).toBe(
    panel
  );
  expect(panel.closest('fieldset[disabled]')).toBeNull();
});

describe('Job list and history journeys', () => {
  it('keeps list filters in typed navigation and resets pagination when filtering', async () => {
    api.search = {
      q: 'Stadt',
      employmentType: 'Altwert',
      visible: 'false',
      temporal: 'ended',
      page: 2,
      pageSize: 50,
    };
    let nextSearch: Record<string, unknown> = {};
    api.navigate.mockImplementation(
      ({ search }: { search: (current: Record<string, unknown>) => Record<string, unknown> }) => {
        nextSearch = search(api.search);
        return Promise.resolve();
      }
    );
    render(<ProjectedJobsList contentList={{
      ...snapshot,
      pagination: { page: 2, pageSize: 50, total: 101 },
    }} />);
    await screen.findAllByText('Stadtverwaltung');
    expect((screen.getByLabelText('Anstellungsart') as HTMLSelectElement).value).toBe('Altwert');
    fireEvent.change(screen.getByLabelText('Titel suchen'), { target: { value: 'Neue Suche' } });
    expect(nextSearch).toMatchObject({
      q: 'Neue Suche',
      page: 1,
      pageSize: 50,
      type: 'jobs.job',
      employmentType: 'Altwert',
    });
    fireEvent.change(screen.getByLabelText('Titel suchen'), { target: { value: '' } });
    expect(nextSearch.q).toBeUndefined();
    await screen.findByRole('option', { name: 'Vollzeit' });
    fireEvent.change(screen.getByLabelText('Anstellungsart'), { target: { value: 'Vollzeit' } });
    expect(nextSearch).toMatchObject({ employmentType: 'Vollzeit', q: 'Stadt', page: 1 });
    fireEvent.change(screen.getByLabelText('Sichtbar'), { target: { value: 'true' } });
    expect(nextSearch.visible).toBe('true');
    fireEvent.change(screen.getByLabelText('Laufzeit'), { target: { value: 'planned' } });
    expect(nextSearch.temporal).toBe('planned');
    fireEvent.change(screen.getByLabelText('Laufzeit'), { target: { value: '' } });
    expect(nextSearch.temporal).toBeUndefined();
    fireEvent.change(screen.getByLabelText('Einträge pro Seite'), { target: { value: '100' } });
    expect(nextSearch).toMatchObject({ page: 1, pageSize: 100 });
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(nextSearch).toMatchObject({ page: 3, pageSize: 50, q: 'Stadt' });
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(nextSearch.page).toBe(1);
  });

  it('keeps projected rows usable during a failed lookup and distinguishes provisional and final empty lists', async () => {
    api.categories.mockRejectedValue(new Error('lookup unavailable'));
    api.navigate.mockImplementation(
      ({ search }: { search: (current: Record<string, unknown>) => Record<string, unknown> }) => {
        api.search = search(api.search);
        return Promise.resolve();
      }
    );
    const view = render(
      <ProjectedJobsList
        contentList={{ ...snapshot, isTotalFinal: false, items: [] }}
        principalControl={{
          kind: 'selectable',
          value: 'organization',
          options: [
            { value: 'organization', label: 'Stadt' },
            { value: 'user', label: 'Persönlich' },
          ],
        }}
      />
    );
    await screen.findByText('Im bisher verfügbaren Stand sind keine passenden Stellenanzeigen vorhanden.');
    expect(api.categories).toHaveBeenLastCalledWith('organization', expect.any(AbortSignal));
    fireEvent.change(screen.getByLabelText('Erstellen als'), { target: { value: 'user' } });
    view.rerender(
      <ProjectedJobsList
        contentList={{ ...snapshot, isTotalFinal: true, items: [], error: 'Die Stellenanzeigen konnten nicht geladen werden.' }}
        principalControl={{
          kind: 'selectable',
          value: 'organization',
          options: [
            { value: 'organization', label: 'Stadt' },
            { value: 'user', label: 'Persönlich' },
          ],
        }}
      />
    );
    await screen.findByText('Die Stellenanzeigen konnten nicht geladen werden.');
    expect(api.categories).toHaveBeenLastCalledWith('user', expect.any(AbortSignal));
    view.rerender(<ProjectedJobsList contentList={{ ...snapshot, items: [] }} />);
    expect(screen.getByText('Keine passenden Stellenanzeigen vorhanden.')).toBeTruthy();
  });

  it('renders visible records with missing optional employer, expiry and updated-time data', async () => {
    render(
      <ProjectedJobsList
        contentList={{ ...snapshot, items: [{
          ...projectedJob, updatedAt: 'unbekannt',
          payload: { jobList: { ...projectedJob.payload.jobList, visible: true, employer: '', dateEnd: '' } },
        }] }}
        principalControl={{ kind: 'fixed', value: 'organization', label: 'Stadt' }}
      />
    );
    const row = (await screen.findAllByRole('link', { name: 'Stadtentwicklung' }))
      .map((link) => link.closest('tr'))
      .find((row) => row !== null);
    expect(row?.textContent).toContain('Sichtbar');
    expect(row?.textContent).toContain('Zeitraum unvollständig');
    expect(row?.textContent).toContain('unbekannt');
  });

  it('loads Job-specific history and distinguishes create, update and visibility changes', async () => {
    api.history.mockResolvedValue(
      ['created', 'updated', 'status_changed'].map((action, index) => ({
        id: String(index),
        action,
        actor: 'Redaktion',
        changedFields: ['title'],
        createdAt: index === 0 ? 'nicht-datiert' : '2026-11-07T12:00:00Z',
      }))
    );
    render(<JobsEditPage />);
    await screen.findByRole('button', { name: 'Änderungen speichern' });
    fireEvent.click(screen.getByRole('tab', { name: 'Historie' }));
    const table = await screen.findByRole('table', { name: 'Stellenanzeigenänderungen' });
    expect(table.textContent).toContain('Angelegt');
    expect(table.textContent).toContain('Bearbeitet');
    expect(table.textContent).toContain('Sichtbarkeit geändert');
    expect(table.textContent).toContain('nicht-datiert');
    expect(api.history).toHaveBeenCalledWith('42', { contentType: 'jobs.job', signal: expect.any(AbortSignal) });
  });

  it('changes the editing principal without reusing the previous provider context', async () => {
    api.navigate.mockImplementation(
      ({ search }: { search: (current: Record<string, unknown>) => Record<string, unknown> }) => {
        api.search = search(api.search);
        return Promise.resolve();
      }
    );
    const view = render(
      <JobsEditPage
        principalControl={{
          kind: 'selectable',
          value: 'organization',
          options: [
            { value: 'organization', label: 'Stadt' },
            { value: 'user', label: 'Persönlich' },
          ],
          readinessByPrincipal: { organization: 'ready', user: 'ready' },
        }}
      />
    );
    await screen.findByRole('button', { name: 'Änderungen speichern' });
    fireEvent.change(screen.getByLabelText('Handeln als'), { target: { value: 'user' } });
    view.rerender(<JobsEditPage principalControl={selectableControl} />);
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('42', 'user'));
    expect(api.categories).toHaveBeenLastCalledWith('user');
  });
});
afterEach(cleanup);
describe('Job page acceptance', () => {
  it('focuses and describes the first invalid field after submit', async () => {
    render(<JobsCreatePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Stellenanzeige anlegen' }));
    await waitFor(() => expect(document.activeElement?.id).toBe('job-title'));
    const title = screen.getByLabelText(/Titel/);
    expect(title.getAttribute('aria-describedby')).toBe('job-title-error');
    expect(document.getElementById('job-title-error')?.textContent).toBe(
      'Bitte prüfen Sie diese Angabe.'
    );
    expect(api.save).not.toHaveBeenCalled();
  });
  it('explains a successful but empty employment lookup', async () => {
    api.categories.mockResolvedValue([]);
    render(<JobsCreatePage />);
    expect(
      await screen.findByText(
        'Keine Anstellungsarten verfügbar. Die Administration muss passende Kategorien freigeben.'
      )
    ).toBeDefined();
  });
  it('shows the employer in the overview and routes to the dedicated editor', async () => {
    render(<ProjectedJobsList />);
    expect((await screen.findAllByText('Stadtverwaltung')).length).toBeGreaterThan(0);
    expect(screen.getByRole('columnheader', { name: 'Inhaber' })).toBeTruthy();
    expect(screen.getAllByText('Personalamt').length).toBeGreaterThan(0);
    const link = screen.getAllByRole('link', { name: 'Stadtentwicklung' })[0];
    assert.exists(link);
    expect(link.getAttribute('href')).toBe('/admin/jobs/42?principal=user');
    expect(screen.getByLabelText('Einträge pro Seite')).toBeDefined();
  });
  it('requires a named confirmation before deletion and offers no second delete after success', async () => {
    render(<JobsEditPage />);
    const button = await screen.findByRole('button', { name: 'Stellenanzeige löschen' });
    fireEvent.click(button);
    let dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/Stadtentwicklung/)).toBeDefined();
    expect(api.remove).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    expect(api.remove).not.toHaveBeenCalled();
    fireEvent.click(button);
    dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stellenanzeige löschen' }));
    await screen.findByText('Die Stellenanzeige wurde gelöscht.');
    expect(api.remove).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Stellenanzeige löschen' })).toBeNull();
  });
});

const selectableControl = {
  kind: 'selectable' as const,
  value: 'organization' as const,
  options: [
    { value: 'organization' as const, label: 'Stadt' },
    { value: 'user' as const, label: 'Persönlich' },
  ],
  readinessByPrincipal: { organization: 'ready' as const, user: 'ready' as const },
};
describe('Job principal navigation', () => {
  it('carries the list principal into detail and create links and the destination editor', async () => {
    api.search = { principal: 'user' };
    const list = render(<ProjectedJobsList principalControl={selectableControl} />);
    for (const link of await screen.findAllByRole('link', { name: 'Stadtentwicklung' }))
      expect(link.getAttribute('href')).toBe('/admin/jobs/42?principal=user');
    for (const link of screen.getAllByRole('link', { name: 'Stellenanzeige anlegen' }))
      expect(link.getAttribute('href')).toBe('/admin/jobs/new?principal=user');
    list.unmount();
    render(<JobsEditPage principalControl={selectableControl} />);
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('42', 'user'));
    expect(api.categories).toHaveBeenLastCalledWith('user');
  });
  it('restores the same principal and pending operation after reloading a create page', async () => {
    api.search = { principal: 'user' };
    api.save.mockRejectedValueOnce(new TypeError('lost response')).mockResolvedValue(record);
    const page = render(<JobsCreatePage principalControl={selectableControl} />);
    await screen.findByRole('option', { name: 'Vollzeit' });
    fireEvent.change(screen.getByLabelText(/^Titel/), { target: { value: 'Neue Stelle' } });
    fireEvent.change(screen.getByLabelText(/^Anstellungsart/), { target: { value: 'Vollzeit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Stellenanzeige anlegen' }));
    await screen.findByRole('button', { name: 'Speicherergebnis prüfen' });
    const operationId = api.save.mock.calls[0]?.[3];
    expect(api.save.mock.calls[0]?.[2]).toBe('user');
    page.unmount();
    render(<JobsCreatePage principalControl={selectableControl} />);
    const recovery = await screen.findByRole('button', { name: 'Speicherergebnis prüfen' });
    expect(api.save).toHaveBeenCalledTimes(1);
    fireEvent.click(recovery);
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(2));
    expect(api.save.mock.calls[1]).toEqual([
      undefined,
      { recover: true, inputHash: expect.any(String) },
      'user',
      operationId,
    ]);
  });
  it('keeps a host-fixed identity authoritative over a conflicting URL preference', async () => {
    api.search = { principal: 'organization' };
    render(
      <JobsEditPage principalControl={{ kind: 'fixed', value: 'user', label: 'Persönlich' }} />
    );
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('42', 'user'));
  });
});

describe('Job list category filter', () => {
  const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
  const filterHint = () => {
    const select = screen.getByLabelText('Anstellungsart');
    const id = select.getAttribute('aria-describedby');
    return id ? document.getElementById(id)?.textContent : undefined;
  };
  const optionNames = () =>
    Array.from((screen.getByLabelText('Anstellungsart') as HTMLSelectElement).options).map(
      (option) => option.textContent
    );
  const failure = 'Die Anstellungsarten konnten nicht geladen werden.';

  it('reports a failed lookup at the filter while records and the other filters stay usable', async () => {
    api.categories.mockRejectedValue(new Error('lookup unavailable'));
    api.search = { employmentType: 'Vollzeit' };
    api.navigate.mockResolvedValue(undefined);
    render(<ProjectedJobsList />);
    await screen.findAllByRole('link', { name: 'Stadtentwicklung' });
    await waitFor(() => expect(filterHint()).toBe(failure));
    const select = screen.getByLabelText('Anstellungsart') as HTMLSelectElement;
    expect(select.disabled).toBe(false);
    expect(select.value).toBe('Vollzeit');
    expect(screen.getByText(failure).closest('[role="status"]')).not.toBeNull();
    fireEvent.change(screen.getByLabelText('Sichtbar'), { target: { value: 'true' } });
    fireEvent.change(select, { target: { value: '' } });
    expect(api.navigate).toHaveBeenCalledTimes(2);
    expect(
      api.navigate.mock.calls[1]?.[0].search({ employmentType: 'Vollzeit' }).employmentType
    ).toBeUndefined();
    expect(screen.queryByText('Die Stellenanzeigen konnten nicht geladen werden.')).toBeNull();
  });

  it('keeps a successful empty lookup distinguishable from a failure', async () => {
    api.categories.mockResolvedValue([]);
    render(<ProjectedJobsList />);
    await screen.findAllByRole('link', { name: 'Stadtentwicklung' });
    await waitFor(() => expect(api.categories).toHaveBeenCalled());
    await waitFor(() => expect(optionNames()).toEqual(['Alle Anstellungsarten']));
    expect(filterHint()).toBeUndefined();
    expect(screen.queryByText(failure)).toBeNull();
  });

  it('reports a failed refetch even while an earlier empty lookup is still cached', async () => {
    api.categories.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('lookup unavailable'));
    const view = render(
      <StudioTableQueryProvider scope={1}>
        <ProjectedJobsList />
      </StudioTableQueryProvider>
    );
    await screen.findAllByRole('link', { name: 'Stadtentwicklung' });
    await waitFor(() => expect(api.categories).toHaveBeenCalledTimes(1));
    expect(filterHint()).toBeUndefined();
    view.rerender(<StudioTableQueryProvider scope={1}>{null}</StudioTableQueryProvider>);
    view.rerender(
      <StudioTableQueryProvider scope={1}>
        <ProjectedJobsList />
      </StudioTableQueryProvider>
    );
    await waitFor(() => expect(api.categories).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(filterHint()).toBe(failure));
    expect(optionNames()).toEqual(['Alle Anstellungsarten']);
  });

  it('resets the failure per access context and ignores a late answer from the previous one', async () => {
    const organization = deferred<{ id: string; name: string }[]>();
    const user = deferred<{ id: string; name: string }[]>();
    const userRetry = deferred<{ id: string; name: string }[]>();
    const lookups = {
      organization: [organization.promise],
      user: [user.promise, userRetry.promise],
    };
    api.categories.mockImplementation(
      (principal: 'organization' | 'user') =>
        lookups[principal].shift() ?? Promise.resolve([{ id: '3', name: 'Minijob' }])
    );
    api.search = { principal: 'organization' };
    api.navigate.mockImplementation(
      ({ search }: { search: (current: Record<string, unknown>) => Record<string, unknown> }) => {
        api.search = search(api.search);
        return Promise.resolve();
      }
    );
    const view = render(<ProjectedJobsList principalControl={selectableControl} />);
    await waitFor(() =>
      expect(api.categories).toHaveBeenLastCalledWith('organization', expect.any(AbortSignal))
    );
    fireEvent.change(screen.getByLabelText('Erstellen als'), { target: { value: 'user' } });
    view.rerender(<ProjectedJobsList principalControl={selectableControl} />);
    await waitFor(() =>
      expect(api.categories).toHaveBeenLastCalledWith('user', expect.any(AbortSignal))
    );
    await act(async () => user.reject(new Error('lookup unavailable')));
    await waitFor(() => expect(filterHint()).toBe(failure));

    await act(async () => organization.resolve([{ id: '2', name: 'Teilzeit' }]));
    expect(filterHint()).toBe(failure);
    expect(optionNames()).not.toContain('Teilzeit');

    fireEvent.change(screen.getByLabelText('Erstellen als'), { target: { value: 'organization' } });
    view.rerender(<ProjectedJobsList principalControl={selectableControl} />);
    await waitFor(() => expect(optionNames()).toContain('Minijob'));
    expect(filterHint()).toBeUndefined();
    expect(screen.queryByText(failure)).toBeNull();

    fireEvent.change(screen.getByLabelText('Erstellen als'), { target: { value: 'user' } });
    view.rerender(<ProjectedJobsList principalControl={selectableControl} />);
    await waitFor(() => expect(api.categories).toHaveBeenCalledTimes(4));
    expect(filterHint()).toBeUndefined();
    await act(async () => userRetry.resolve([{ id: '4', name: 'Ausbildung' }]));
    await waitFor(() => expect(optionNames()).toContain('Ausbildung'));
    expect(filterHint()).toBeUndefined();
  });
});
