// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { publishSessionAccessSnapshot, resetSessionAccessSnapshot } from '@sva/plugin-sdk';
import { pluginViewBindings } from '@sva/plugin-tours';
import {
  StudioTableQueryProvider,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { HttpResponse, http, studioMswServer } from 'tooling-testing/msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@sva/plugin-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/plugin-sdk')>()),
  usePluginTranslation: () => (key: string) => key,
}));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/admin/tours">{children}</a>,
  useNavigate: () => vi.fn(),
  useParams: ({ select }: { select: (params: { id: string }) => string }) => select({ id: '42' }),
  useRouter: () => ({ history: { location: {} } }),
  useSearch: () => ({}),
}));

const TourDetail = pluginViewBindings[1].component;
const principalControl: MainserverPrincipalControlModel = {
  kind: 'fixed',
  value: 'user',
  label: 'Editor',
  readinessByPrincipal: { user: 'ready', organization: 'unavailable' },
};
const snapshot = {
  isResolved: true,
  subjectId: 'editor',
  instanceId: 'studio',
  organizationId: null,
  permissionActions: ['tours.update'],
  assignedModules: [],
  roles: ['editor'],
};
const tour = {
  id: '42',
  name: 'Test tour',
  lengthKm: 1,
  description: null,
  revision: '1',
  visible: false,
  categories: [],
  geometryTourData: [],
  tourStops: [],
};

describe('tour editor during authorization checks', () => {
  const editorReads = vi.fn();

  beforeEach(() => {
    publishSessionAccessSnapshot(snapshot);
    editorReads.mockClear();
    studioMswServer.use(
      http.get('/api/v1/mainserver/tours/42', () => HttpResponse.json({ data: tour })),
      http.get('/api/v1/mainserver/tours/42/editor', () => {
        editorReads();
        return HttpResponse.json(
          { data: tour },
          {
            headers: { 'X-SVA-Context-Binding': 'test-binding' },
          }
        );
      }),
      http.get('/api/v1/mainserver/categories', () => HttpResponse.json({ data: [] })),
      http.get('/api/v1/iam/contents/42/history', () => HttpResponse.json({ data: [] }))
    );
  });

  afterEach(() => {
    cleanup();
    resetSessionAccessSnapshot();
    vi.resetAllMocks();
  });

  it('keeps the clean editor mounted with its selected tab while authorization is pending', async () => {
    const page = (pending = false) => (
      <StudioTableQueryProvider scope={1} paused={pending}>
        <TourDetail
          authorizationPending={pending}
          canUpdate={!pending}
          principalControl={pending ? undefined : principalControl}
        />
      </StudioTableQueryProvider>
    );
    const { rerender } = render(page());
    const tabs = await screen.findByRole('tablist');
    const routeTab = within(tabs).getAllByRole('tab')[1];
    fireEvent.click(routeTab);
    const activePanel = screen.getByRole('tabpanel', { name: 'routeAndLocation' });

    rerender(page(true));
    expect(screen.getByRole('tablist')).toBe(tabs);
    expect(screen.getByRole('tabpanel', { name: 'routeAndLocation' })).toBe(activePanel);
    expect(routeTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: tour.name })).toBeTruthy();
    expect(screen.getByText('unpublished')).toBeTruthy();

    rerender(page());
    expect(screen.getByRole('tablist')).toBe(tabs);
    expect(screen.getByRole('tabpanel', { name: 'routeAndLocation' })).toBe(activePanel);
    expect(routeTab.getAttribute('aria-selected')).toBe('true');
    expect(editorReads).toHaveBeenCalledTimes(1);
  });

  it('preserves local input and gates saves until authorization is verified again', async () => {
    const confirmed = <TourDetail canUpdate principalControl={principalControl} />;
    const { rerender } = render(confirmed);
    const name = await screen.findByDisplayValue(tour.name);
    name.focus();
    fireEvent.change(name, { target: { value: 'Unsaved name' } });
    const saveButtons = screen.getAllByRole<HTMLButtonElement>('button', { name: 'save' });
    expect(saveButtons.map((button) => button.disabled)).toEqual([false, false]);

    rerender(<TourDetail authorizationPending />);
    expect(saveButtons.map((button) => button.disabled)).toEqual([true, true]);
    expect(screen.getByDisplayValue('Unsaved name')).toBe(name);
    expect(document.activeElement).toBe(name);
    expect(name.matches(':disabled')).toBe(false);

    rerender(confirmed);
    expect(saveButtons.map((button) => button.disabled)).toEqual([false, false]);
    expect(editorReads).toHaveBeenCalledTimes(1);
  });

  it('keeps an open audio upload picker and its loaded references during authorization', async () => {
    publishSessionAccessSnapshot({
      ...snapshot,
      permissionActions: [
        ...snapshot.permissionActions,
        'media.read',
        'media.reference.manage',
        'media.create',
      ],
    });
    const readReferences = vi.fn();
    studioMswServer.use(
      http.get('/api/v1/mainserver/tours/42/editor', () =>
        HttpResponse.json(
          {
            data: {
              ...tour,
              mediaContents: [
                { captionText: 'Tour audio', sourceUrl: { url: 'https://example.test/tour.mp3' } },
              ],
            },
          },
          { headers: { 'X-SVA-Context-Binding': 'test-binding' } }
        )
      ),
      http.get('/api/v1/iam/media/references', () => {
        readReferences();
        return HttpResponse.json({
          data: [{ id: 'ref', assetId: 'asset', role: 'audio', sortOrder: 0 }],
        });
      })
    );
    const confirmed = <TourDetail canUpdate principalControl={principalControl} />;
    const { rerender } = render(confirmed);
    fireEvent.click(await screen.findByRole('tab', { name: /^media$/ }));
    const add = screen.getByRole<HTMLButtonElement>('button', { name: 'addAudio' });
    await waitFor(() => expect(add.matches(':disabled')).toBe(false));
    fireEvent.click(add);
    const chooser = await screen.findByRole('button', { name: 'audioSelectFile' });

    rerender(<TourDetail authorizationPending />);
    expect(screen.getByRole('button', { name: 'audioSelectFile' })).toBe(chooser);
    rerender(confirmed);
    expect(screen.getByRole('button', { name: 'audioSelectFile' })).toBe(chooser);
    expect(readReferences).toHaveBeenCalledOnce();
  });

  it('keeps the author selection available when the selected provider cannot read the tour', async () => {
    publishSessionAccessSnapshot({ ...snapshot, organizationId: 'org' });
    studioMswServer.use(
      http.get('/api/v1/mainserver/tours/42', ({ request }) =>
        request.headers.get('x-sva-acting-principal-type') === 'user'
          ? HttpResponse.json({ error: 'not_found' }, { status: 404 })
          : HttpResponse.json({ data: tour })
      )
    );
    render(
      <TourDetail
        canUpdate
        principalControl={{
          kind: 'selectable',
          value: 'organization',
          options: [
            { value: 'organization', label: 'Organization' },
            { value: 'user', label: 'Editor' },
          ],
          readinessByPrincipal: { user: 'ready', organization: 'ready' },
        }}
      />
    );
    await screen.findByRole('tablist');
    const authorControl = () => screen.getByRole('combobox', { name: 'editPrincipal' });
    fireEvent.change(authorControl(), { target: { value: 'user' } });
    await screen.findByText('notFound');
    expect(screen.queryByRole('tablist')).toBeNull();
    expect((authorControl() as HTMLSelectElement).value).toBe('user');
    expect(editorReads).toHaveBeenCalledOnce();

    fireEvent.change(authorControl(), { target: { value: 'organization' } });
    await screen.findByRole('tablist');
    expect(editorReads).toHaveBeenCalledTimes(2);
  });

  it('hides the clean editor when the session or organization is replaced', async () => {
    const { rerender } = render(<TourDetail canUpdate principalControl={principalControl} />);
    await screen.findByRole('tablist');

    rerender(<TourDetail authorizationPending />);
    act(() => publishSessionAccessSnapshot({ ...snapshot, organizationId: 'other' }));
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('replaces the clean editor when the completed check revokes editing', async () => {
    const { rerender } = render(<TourDetail canUpdate principalControl={principalControl} />);
    await screen.findByRole('tablist');

    rerender(<TourDetail authorizationPending />);
    act(() => publishSessionAccessSnapshot({ ...snapshot, permissionActions: [] }));
    rerender(<TourDetail canUpdate principalControl={principalControl} />);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('heading', { name: tour.name })).toBeTruthy();
  });
});
