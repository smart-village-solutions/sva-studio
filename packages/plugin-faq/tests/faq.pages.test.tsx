import { StudioEditorLeaveGuardProvider } from '@sva/studio-ui-react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const renderGuarded = (element: React.ReactElement) => {
  const checks = new Set<() => boolean>();
  const view = render(
    <StudioEditorLeaveGuardProvider
      register={(next) => {
        checks.add(next);
        return () => {
          checks.delete(next);
        };
      }}
    >
      {element}
    </StudioEditorLeaveGuardProvider>
  );
  return { ...view, hasUnsavedChanges: () => [...checks].some((check) => check()) };
};

const state = vi.hoisted(() => ({
  createFaqMock: vi.fn(),
  deleteFaqMock: vi.fn(),
  getFaqMock: vi.fn(),
  updateFaqMock: vi.fn(),
  navigateMock: vi.fn(),
  params: { id: 'faq-1' } as { id?: string; contentId?: string },
  accessSnapshot: {
    isResolved: true,
    assignedModules: ['faq'],
    permissionActions: ['faq.read', 'faq.create', 'faq.update', 'faq.delete'],
    roles: [],
  },
}));

vi.mock('../src/faq.api.js', () => ({
  createFaq: state.createFaqMock,
  deleteFaq: state.deleteFaqMock,
  getFaq: state.getFaqMock,
  getFaqDetail: (...args: unknown[]) =>
    state.getFaqMock(...args).then((data) => ({
      data,
      deviations: [],
      access: { 'content.changeStatus': true, 'content.publish': true },
    })),
  updateFaq: state.updateFaqMock,
  FaqApiError: class FaqApiError extends Error {
    public constructor(
      public readonly code: string,
      message = code
    ) {
      super(message);
      this.name = 'FaqApiError';
    }
  },
}));

vi.mock('@sva/plugin-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/plugin-sdk')>()),
  hasContentLifecycleAccess: (
    action: string | undefined,
    resourceAccess: Readonly<Record<string, boolean>>
  ) => action === undefined || resourceAccess[action] === true,
  readSessionAccessSnapshot: () => state.accessSnapshot,
  resolveContentVisibilityAction: (currentVisible: boolean, nextVisible: boolean) =>
    currentVisible === nextVisible
      ? undefined
      : nextVisible
        ? 'content.publish'
        : 'content.changeStatus',
  subscribeSessionAccessSnapshot: () => () => undefined,
  resolveStandardContentAccessCapabilities: (
    pluginId: string,
    snapshot: {
      isResolved: boolean;
      assignedModules: readonly string[];
      permissionActions: readonly string[];
    }
  ) => {
    const actions = new Set(snapshot.permissionActions);
    const allows = (action: string) =>
      snapshot.isResolved &&
      snapshot.assignedModules.includes(pluginId) &&
      actions.has(`${pluginId}.${action}`);
    return {
      isResolved: snapshot.isResolved,
      canRead: allows('read'),
      canCreate: allows('create'),
      canUpdate: allows('update'),
      canDelete: allows('delete'),
    };
  },
  usePluginTranslation: () =>
    ((key: string, values?: Record<string, unknown>) =>
      typeof values?.page === 'number' ? `${key}:${values.page}` : key) as (
      key: string,
      values?: Record<string, unknown>
    ) => string,
}));

vi.mock('@tanstack/react-router', () => ({
  useParams: () => state.params,
  useNavigate: () => state.navigateMock,
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  useSearch: () => ({ page: 1, pageSize: 25 }),
  useLocation: () => ({ state: {} }),
}));

describe('faq editor pages', () => {
  const visitTab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
  const primaryAction = (name: string) => screen.getAllByRole('button', { name }).at(-1)!;

  beforeEach(() => {
    state.createFaqMock.mockReset();
    state.deleteFaqMock.mockReset();
    state.getFaqMock.mockReset();
    state.updateFaqMock.mockReset();
    state.navigateMock.mockReset();
    state.params = { id: 'faq-1' };
  });

  it('keeps the untouched create form clean after empty optional fields register', async () => {
    const { FaqCreatePage } = await import('../src/faq.pages.js');
    const guarded = renderGuarded(<FaqCreatePage />);
    const publicationDate = screen.getByLabelText('fields.publicationDate');
    expect((publicationDate as HTMLInputElement).value).toBe('');
    fireEvent.focus(publicationDate);
    fireEvent.blur(publicationDate);
    await waitFor(() => expect(guarded.hasUnsavedChanges()).toBe(false));
  });

  it('creates a faq entry with normalized payload fields', async () => {
    state.createFaqMock.mockResolvedValue({ id: 'faq-new' });
    const { FaqCreatePage } = await import('../src/faq.pages.js');

    const guarded = renderGuarded(<FaqCreatePage />);
    expect(guarded.hasUnsavedChanges()).toBe(false);
    state.navigateMock.mockImplementationOnce(async () => {
      expect(guarded.hasUnsavedChanges()).toBe(false);
    });

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByLabelText('fields.sortWeight').getAttribute('aria-required')).toBe('true');
    const ids = [...document.querySelectorAll('form input, form textarea')].map(
      (field) => field.id
    );
    expect(ids.filter((id) => id !== 'faq-acting-principal')).toEqual([
      'faq-question',
      'faq-answer',
      'faq-language-code',
      'faq-sort-weight',
      'faq-publication-date',
      'faq-publication-date-time',
      'faq-visible',
    ]);
    expect(screen.getAllByRole('button', { name: 'actions.create' })).toHaveLength(1);
    expect(screen.getAllByText('create.hiddenEffect')).toHaveLength(1);
    fireEvent.click(screen.getByLabelText('fields.visible'));
    expect(screen.getAllByText('create.visibleEffect')).toHaveLength(1);
    fireEvent.click(screen.getByLabelText('fields.visible'));

    fireEvent.change(screen.getByLabelText('fields.question'), { target: { value: 'Neue Frage' } });

    fireEvent.change(screen.getByLabelText('fields.answer'), { target: { value: 'Eine Antwort' } });

    fireEvent.change(screen.getByLabelText('fields.languageCode'), { target: { value: 'en-us' } });
    fireEvent.change(screen.getByLabelText('fields.sortWeight'), { target: { value: '7' } });
    fireEvent.click(primaryAction('actions.create'));

    await waitFor(() =>
      expect(state.createFaqMock).toHaveBeenCalledWith(
        {
          title: 'Neue Frage',
          genericType: 'FAQ',
          contentBlocks: [{ body: 'Eine Antwort' }],
          payload: { languageCode: 'en-US', sortWeight: 7 },
          visible: false,
        },
        'user'
      )
    );
    await waitFor(() =>
      expect(state.navigateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          to: '/admin/faq/$id',
          params: { id: 'faq-new' },
          state: expect.any(Function),
        })
      )
    );
  }, 30_000);

  it('keeps changes made after submit protected after the create completes', async () => {
    let complete!: (value: { id: string }) => void;
    state.createFaqMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        })
    );
    const { FaqCreatePage } = await import('../src/faq.pages.js');
    const guarded = renderGuarded(<FaqCreatePage />);
    fireEvent.change(screen.getByLabelText('fields.question'), {
      target: { value: 'Gespeicherte Frage' },
    });
    fireEvent.change(screen.getByLabelText('fields.answer'), { target: { value: 'Antwort' } });
    fireEvent.click(primaryAction('actions.create'));
    await waitFor(() => expect(state.createFaqMock).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('fields.question'), {
      target: { value: 'Spätere Änderung' },
    });
    await act(async () => {
      complete({ id: 'faq-created' });
    });
    expect(guarded.hasUnsavedChanges()).toBe(true);
    expect(screen.getByDisplayValue('Spätere Änderung')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'actions.create' })).toBeNull();
    fireEvent.submit(document.querySelector('form')!);
    expect(state.createFaqMock).toHaveBeenCalledTimes(1);
  });

  it('stays clean and cannot create again if navigation fails after confirmed creation', async () => {
    state.createFaqMock.mockResolvedValueOnce({ id: 'faq-created' });
    state.navigateMock.mockRejectedValueOnce(new Error('navigation failed'));
    const { FaqCreatePage } = await import('../src/faq.pages.js');
    const guarded = renderGuarded(<FaqCreatePage />);
    fireEvent.change(screen.getByLabelText('fields.question'), { target: { value: 'Frage' } });
    fireEvent.change(screen.getByLabelText('fields.answer'), { target: { value: 'Antwort' } });
    fireEvent.click(primaryAction('actions.create'));
    await screen.findByText('create.navigationFailed');
    expect(screen.getByText('create.openSaved')).toBeTruthy();
    expect(guarded.hasUnsavedChanges()).toBe(false);
    expect(screen.queryByRole('button', { name: 'actions.create' })).toBeNull();
    fireEvent.submit(document.querySelector('form')!);
    expect(state.createFaqMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the faq tab order and supports the responsive tab selector', async () => {
    state.getFaqMock.mockResolvedValue({
      id: 'faq-1',
      title: 'Bestehende Frage',
      genericType: 'FAQ',
      contentBlocks: [{ body: 'Vorhandene Antwort' }],
      payload: { languageCode: 'de', sortWeight: 2 },
      visible: true,
      createdAt: '',
      updatedAt: '',
    });
    const { FaqEditPage } = await import('../src/faq.pages.js');

    render(<FaqEditPage />);

    await screen.findByDisplayValue('Bestehende Frage');
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'tabs.basis.label',
      'tabs.content.label',
      'tabs.settings.label',
      'tabs.history.label',
    ]);
    expect(screen.getAllByRole('option').map((option) => option.getAttribute('label'))).toEqual([
      'tabs.basis.label',
      'tabs.content.label',
      'tabs.settings.label',
      'tabs.history.label',
    ]);

    fireEvent.change(screen.getByRole('combobox', { name: 'tabs.mobileLabel' }), {
      target: { value: 'content' },
    });

    expect(screen.getByRole('tab', { name: 'tabs.content.label' }).getAttribute('data-state')).toBe(
      'active'
    );
    expect(screen.getByLabelText('fields.answer')).toBeTruthy();
  });

  it('loads an existing faq entry and updates it while preserving existing payload fields', async () => {
    state.getFaqMock.mockResolvedValue({
      id: 'faq-1',
      title: 'Bestehende Frage',
      genericType: 'FAQ',
      contentBlocks: [{ body: 'Vorhandene Antwort' }],
      payload: { languageCode: 'de', sortWeight: 2, legacy: 'keep' },
      visible: false,
      publicationDate: '2026-07-21T10:00:00.000Z',
      createdAt: '',
      updatedAt: '',
    });
    state.updateFaqMock.mockResolvedValue({ id: 'faq-1' });
    const { FaqEditPage } = await import('../src/faq.pages.js');

    render(<FaqEditPage />);

    await screen.findByDisplayValue('Bestehende Frage');
    visitTab('tabs.content.label');
    fireEvent.change(screen.getByLabelText('fields.answer'), {
      target: { value: 'Aktualisierte Antwort' },
    });
    fireEvent.change(screen.getByLabelText('fields.languageCode'), { target: { value: 'fr' } });
    visitTab('tabs.settings.label');
    fireEvent.click(screen.getByLabelText('fields.visible'));
    fireEvent.click(primaryAction('actions.update'));

    await waitFor(() => expect(state.updateFaqMock).toHaveBeenCalledTimes(1));
    expect(state.updateFaqMock).toHaveBeenCalledWith(
      'faq-1',
      {
        title: 'Bestehende Frage',
        genericType: 'FAQ',
        contentBlocks: [{ body: 'Aktualisierte Antwort' }],
        payload: { languageCode: 'fr', sortWeight: 2, legacy: 'keep' },
        visible: true,
        publicationDate: '2026-07-21T10:00:00.000Z',
      },
      'user'
    );
  }, 30_000);

  it('renders load and save errors for the edit page', async () => {
    state.getFaqMock.mockRejectedValueOnce(new Error('load failed'));
    const { FaqCreatePage, FaqEditPage } = await import('../src/faq.pages.js');

    render(<FaqEditPage />);
    await screen.findByText('messages.loadError');

    render(<FaqCreatePage />);
    state.createFaqMock.mockRejectedValueOnce(new Error('save failed'));
    fireEvent.change(screen.getByLabelText('fields.question'), { target: { value: 'Neue Frage' } });

    fireEvent.change(screen.getByLabelText('fields.answer'), { target: { value: 'Eine Antwort' } });
    fireEvent.click(primaryAction('actions.create'));

    await waitFor(() => expect(state.updateFaqMock).not.toHaveBeenCalled());
    await screen.findByText('messages.saveError');
  });

  it('keeps save disabled during the pending request and surfaces api error details', async () => {
    let rejectRequest: ((reason?: unknown) => void) | null = null;
    state.createFaqMock.mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectRequest = reject;
        })
    );
    const { FaqCreatePage } = await import('../src/faq.pages.js');
    const { FaqApiError } = await import('../src/faq.api.js');

    const guarded = renderGuarded(<FaqCreatePage />);

    fireEvent.change(screen.getByLabelText('fields.question'), { target: { value: 'Neue Frage' } });

    fireEvent.change(screen.getByLabelText('fields.answer'), { target: { value: 'Eine Antwort' } });
    fireEvent.click(primaryAction('actions.create'));

    await waitFor(() =>
      expect(
        screen
          .getAllByRole('button', { name: 'actions.saving' })
          .every((button) => button.hasAttribute('disabled'))
      ).toBe(true)
    );

    expect(guarded.hasUnsavedChanges()).toBe(true);
    rejectRequest?.(new FaqApiError('forbidden', 'Nicht erlaubt.'));

    await screen.findByText('messages.saveErrorWithReason');
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('button', { name: 'actions.create' })
          .every((button) => !button.hasAttribute('disabled'))
      ).toBe(true)
    );
    expect(guarded.hasUnsavedChanges()).toBe(true);
  });

  it('shows a load error when the edit route is missing its content id', async () => {
    state.params = {};
    const { FaqEditPage } = await import('../src/faq.pages.js');

    render(<FaqEditPage />);

    await screen.findByText('messages.loadError');
  });

  it('deletes an existing faq and returns to the content overview', async () => {
    state.getFaqMock.mockResolvedValue({
      id: 'faq-1',
      title: 'Frage',
      genericType: 'FAQ',
      contentBlocks: [{ body: 'Antwort' }],
      payload: { languageCode: 'de', sortWeight: 0 },
      visible: true,
      createdAt: '',
      updatedAt: '',
    });
    state.deleteFaqMock.mockResolvedValue(undefined);
    const { FaqEditPage } = await import('../src/faq.pages.js');
    render(<FaqEditPage />);
    await screen.findByDisplayValue('Frage');
    fireEvent.click(screen.getByRole('button', { name: 'actions.delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'deleteDialog.confirm' }));
    await waitFor(() => expect(state.deleteFaqMock).toHaveBeenCalledWith('faq-1', 'user'));
    expect(state.navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: '/admin/content', state: expect.any(Function) })
    );
    const navigationState = state.navigateMock.mock.calls.at(-1)?.[0]?.state as (
      previous: Record<string, unknown>
    ) => Record<string, unknown>;
    expect(navigationState({ preserved: true })).toEqual({
      preserved: true,
      studioActionFeedback: {
        kind: 'destructive-complete',
        resourceType: 'faq',
        resourceId: 'faq-1',
      },
    });
  });

  it('shows a validation error when sort weight is not an integer', async () => {
    const { FaqCreatePage } = await import('../src/faq.pages.js');

    render(<FaqCreatePage />);

    fireEvent.change(screen.getByLabelText('fields.question'), { target: { value: 'Neue Frage' } });

    fireEvent.change(screen.getByLabelText('fields.answer'), { target: { value: 'Eine Antwort' } });

    fireEvent.change(screen.getByLabelText('fields.sortWeight'), { target: { value: '1.5' } });
    fireEvent.click(primaryAction('actions.create'));

    expect(await screen.findAllByText('validation.sortWeight')).not.toHaveLength(0);
    expect(state.createFaqMock).not.toHaveBeenCalled();
  });
});
