import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LegalTextDetailPage } from './-legal-text-detail-page';

const useLegalTextsMock = vi.fn();
const navigateMock = vi.fn();
const accessState = vi.hoisted(() => ({ updateStatus: 'allowed' as 'allowed' | 'denied' }));

vi.mock('../../../hooks/use-iam-resource-access', () => ({
  useIamResourceAccess: () => ({
    read: { status: 'allowed' },
    create: { status: 'allowed' },
    update: { status: accessState.updateStatus },
    delete: { status: 'allowed' },
  }),
  isIamAccessAllowed: (decision: { status: string }) => decision.status === 'allowed',
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => navigateMock,
  useLocation: () => ({ state: {} }),
}));

vi.mock('../../../hooks/use-legal-texts', () => ({
  useLegalTexts: () => useLegalTextsMock(),
}));

vi.mock('./-legal-text-rich-text-editor', () => ({
  LegalTextRichTextEditor: ({
    id,
    value,
    onChange,
    disabled,
  }: {
    id: string;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
  }) => (
    <div data-testid="legal-text-rich-text-editor">
      <button type="button">HTML</button>
      <textarea
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  ),
}));

vi.mock('../../../components/ConfirmDialog', () => ({
  ConfirmDialog: ({
    open,
    title,
    description,
    confirmLabel,
    cancelLabel,
    onConfirm,
    onCancel,
  }: {
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    cancelLabel: string;
    onConfirm: () => void;
    onCancel: () => void;
  }) =>
    open ? (
      <div>
        <div>{title}</div>
        <div>{description}</div>
        <button type="button" onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button type="button" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    ) : null,
}));

const legalTextFixture = {
  id: 'legal-1',
  name: 'Datenschutzhinweise',
  legalTextVersion: '2026-04',
  locale: 'de-DE',
  contentHtml: '<p>Alt</p>',
  status: 'draft' as const,
  createdAt: '2026-04-01T08:00:00.000Z',
  updatedAt: '2026-04-01T09:00:00.000Z',
  publishedAt: '2026-04-02T10:00:00.000Z',
  targets: {
    roleIds: ['11111111-1111-1111-1111-111111111111'],
    groupIds: ['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'],
  },
};

const createState = (overrides: Record<string, unknown> = {}) => ({
  legalTexts: [legalTextFixture],
  isLoading: false,
  error: null,
  mutationError: null,
  refetch: vi.fn(),
  clearMutationError: vi.fn(),
  createLegalText: vi.fn().mockResolvedValue(true),
  updateLegalText: vi.fn().mockResolvedValue(true),
  deleteLegalText: vi.fn().mockResolvedValue(true),
  ...overrides,
});

describe('LegalTextDetailPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    accessState.updateStatus = 'allowed';
    useLegalTextsMock.mockReset();
    navigateMock.mockReset();
    navigateMock.mockResolvedValue(undefined);
  });

  it('keeps the HTML view toggle available for read-only legal texts', async () => {
    accessState.updateStatus = 'denied';
    useLegalTextsMock.mockReturnValue(createState());

    render(<LegalTextDetailPage legalTextVersionId="legal-1" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'HTML' }).closest('fieldset')).toBeNull();
    });
    expect(screen.getByLabelText('Inhalt')).toHaveProperty('disabled', true);
  });

  it('loads form values from the selected legal text and saves updates', async () => {
    const updateLegalText = vi.fn().mockResolvedValue(true);
    useLegalTextsMock.mockReturnValue(createState({ updateLegalText }));

    render(<LegalTextDetailPage legalTextVersionId="legal-1" />);

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Name', { selector: '#legal-text-edit-name' }) as HTMLInputElement)
          .value
      ).toBe('Datenschutzhinweise');
    });

    fireEvent.change(screen.getByLabelText('Name', { selector: '#legal-text-edit-name' }), {
      target: { value: ' Datenschutzhinweise aktualisiert ' },
    });
    fireEvent.change(screen.getByLabelText('Version', { selector: '#legal-text-edit-version' }), {
      target: { value: ' 2026-05 ' },
    });
    fireEvent.change(screen.getByLabelText('Sprache', { selector: '#legal-text-edit-locale' }), {
      target: { value: ' en-GB ' },
    });
    fireEvent.change(screen.getByLabelText('Status', { selector: '#legal-text-edit-status' }), {
      target: { value: 'valid' },
    });
    fireEvent.change(
      screen.getByLabelText('Veröffentlicht am', { selector: '#legal-text-edit-published' }),
      { target: { value: '2026-04-10' } }
    );
    fireEvent.change(
      document.getElementById(
        (
          screen.getByLabelText('Veröffentlicht am', {
            selector: '#legal-text-edit-published',
          }) as HTMLInputElement
        ).id + '-time'
      ) as HTMLInputElement,
      { target: { value: '10:45' } }
    );
    fireEvent.change(
      screen.getByLabelText('Zielrollen-IDs', { selector: '#legal-text-edit-role-targets' }),
      {
        target: {
          value:
            ' 33333333-3333-3333-3333-333333333333, 44444444-4444-4444-4444-444444444444 ,, 33333333-3333-3333-3333-333333333333 ',
        },
      }
    );
    fireEvent.change(
      screen.getByLabelText('Zielgruppen-IDs', { selector: '#legal-text-edit-group-targets' }),
      {
        target: {
          value:
            ' cccccccc-cccc-cccc-cccc-cccccccccccc, dddddddd-dddd-dddd-dddd-dddddddddddd, cccccccc-cccc-cccc-cccc-cccccccccccc ',
        },
      }
    );
    fireEvent.change(screen.getByLabelText('Inhalt', { selector: '#legal-text-edit-content' }), {
      target: { value: '<p>Neu</p>' },
    });
    const saveButtons = screen.getAllByRole('button', { name: 'Änderungen speichern' });
    expect(saveButtons).toHaveLength(2);
    fireEvent.click(saveButtons[1]!);

    await waitFor(() => {
      expect(updateLegalText).toHaveBeenCalledWith('legal-1', {
        name: 'Datenschutzhinweise aktualisiert',
        legalTextVersion: '2026-05',
        locale: 'en-GB',
        contentHtml: '<p>Neu</p>',
        status: 'valid',
        publishedAt: '2026-04-10T08:45:00.000Z',
        targetRoleIds: [
          '33333333-3333-3333-3333-333333333333',
          '44444444-4444-4444-4444-444444444444',
        ],
        targetGroupIds: [
          'cccccccc-cccc-cccc-cccc-cccccccccccc',
          'dddddddd-dddd-dddd-dddd-dddddddddddd',
        ],
      });
    });
  });

  it.each([
    ['2026-10-25T01:30:00.000Z', '2026-10-25T01:30:00.000Z'],
    ['2026-10-25 01:30:00.123456+00', '2026-10-25T01:30:00.123456+00:00'],
  ])(
    'preserves the later DST fallback instant from %s on an unchanged save',
    async (stored, expected) => {
      const updateLegalText = vi.fn().mockResolvedValue(true);
      useLegalTextsMock.mockReturnValue(
        createState({
          updateLegalText,
          legalTexts: [
            {
              ...legalTextFixture,
              status: 'valid',
              publishedAt: stored,
            },
          ],
        })
      );

      render(<LegalTextDetailPage legalTextVersionId="legal-1" />);

      await waitFor(() => {
        expect(
          (
            screen.getByLabelText('Veröffentlicht am', {
              selector: '#legal-text-edit-published',
            }) as HTMLInputElement
          ).value
        ).toBe('25.10.2026');
      });

      fireEvent.click(screen.getAllByRole('button', { name: 'Änderungen speichern' })[1]!);

      await waitFor(() => {
        expect(updateLegalText).toHaveBeenCalledWith(
          'legal-1',
          expect.objectContaining({
            publishedAt: expected,
          })
        );
      });
    }
  );

  it('renders not-found and mutation error states', async () => {
    useLegalTextsMock.mockReturnValue(
      createState({
        legalTexts: [],
        mutationError: { status: 404, code: 'not_found', message: 'fehlt' },
      })
    );

    render(<LegalTextDetailPage legalTextVersionId="missing" />);

    expect(
      screen.getAllByText('Die angeforderte Rechtstext-Version wurde nicht gefunden.')
    ).toHaveLength(2);
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('blocks updates when a non-empty publication date cannot be converted', async () => {
    const updateLegalText = vi.fn().mockResolvedValue(true);
    useLegalTextsMock.mockReturnValue(createState({ updateLegalText }));

    render(<LegalTextDetailPage legalTextVersionId="legal-1" />);

    await waitFor(() => {
      expect(
        screen.getByLabelText('Veröffentlicht am', { selector: '#legal-text-edit-published' })
      ).toBeTruthy();
    });

    fireEvent.change(
      screen.getByLabelText('Veröffentlicht am', { selector: '#legal-text-edit-published' }),
      { target: { value: '2026-03-29' } }
    );
    fireEvent.change(
      document.getElementById(
        (
          screen.getByLabelText('Veröffentlicht am', {
            selector: '#legal-text-edit-published',
          }) as HTMLInputElement
        ).id + '-time'
      ) as HTMLInputElement,
      { target: { value: '02:30' } }
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Änderungen speichern' })[1]!);

    await waitFor(() => {
      expect(updateLegalText).not.toHaveBeenCalled();
    });
    expect(screen.getByRole('alert').textContent).toContain(
      'Bitte geben Sie ein gültiges Veröffentlichungsdatum in der Fachzeitzone Europe/Berlin ein.'
    );
  });

  it('deletes the selected legal text after confirmation and navigates back to the list', async () => {
    const deleteLegalText = vi.fn().mockResolvedValue(true);
    useLegalTextsMock.mockReturnValue(createState({ deleteLegalText }));

    render(<LegalTextDetailPage legalTextVersionId="legal-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[1]!);

    await waitFor(() => {
      expect(deleteLegalText).toHaveBeenCalledWith('legal-1');
      expect(navigateMock).toHaveBeenCalledWith({ to: '/admin/legal-texts' });
    });
  });
});
