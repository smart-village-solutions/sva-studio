import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LegalTextCreatePage } from './-legal-text-create-page';

const useLegalTextsMock = vi.fn();
const navigateMock = vi.fn().mockResolvedValue(undefined);

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    search,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    params?: Record<string, string>;
    search?: Record<string, string>;
  }) => {
    const path = to.replace(/\$(\w+)/g, (_, key) => params?.[key] ?? '');
    const query = search ? `?${new URLSearchParams(search)}` : '';
    return (
      <a href={path + query} {...props}>
        {children}
      </a>
    );
  },
  useNavigate: () => navigateMock,
}));

vi.mock('../../../hooks/use-legal-texts', () => ({
  useLegalTexts: () => useLegalTextsMock(),
}));

vi.mock('./-legal-text-rich-text-editor', () => ({
  LegalTextRichTextEditor: ({
    id,
    value,
    onChange,
  }: {
    id: string;
    value: string;
    onChange: (value: string) => void;
  }) => <textarea id={id} value={value} onChange={(event) => onChange(event.target.value)} />,
}));

const createState = (overrides: Record<string, unknown> = {}) => ({
  legalTexts: [] as Array<Record<string, unknown>>,
  isLoading: false,
  error: null,
  mutationError: null,
  refetch: vi.fn(),
  clearMutationError: vi.fn(),
  createLegalText: vi.fn().mockResolvedValue({ id: 'legal-created' }),
  updateLegalText: vi.fn().mockResolvedValue(true),
  ...overrides,
});

describe('LegalTextCreatePage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    useLegalTextsMock.mockReset();
    navigateMock.mockClear();
  });

  it('creates a legal text and links to the created version without redirecting', async () => {
    const apiState = createState();
    const createLegalText = vi.fn().mockResolvedValue({
      id: 'legal-1',
      name: 'Datenschutzhinweise',
      legalTextVersion: '2026-04',
      locale: 'de-DE',
    });
    apiState.createLegalText = createLegalText;
    useLegalTextsMock.mockReturnValue(apiState);

    render(<LegalTextCreatePage />);

    fireEvent.change(screen.getByLabelText('Name', { selector: '#legal-text-create-name' }), {
      target: { value: ' Datenschutzhinweise ' },
    });
    fireEvent.change(screen.getByLabelText('Version', { selector: '#legal-text-create-version' }), {
      target: { value: ' 2026-04 ' },
    });
    fireEvent.change(screen.getByLabelText('Sprache', { selector: '#legal-text-create-locale' }), {
      target: { value: ' de-DE ' },
    });
    fireEvent.change(screen.getByLabelText('Status', { selector: '#legal-text-create-status' }), {
      target: { value: 'valid' },
    });
    fireEvent.change(
      screen.getByLabelText('Veröffentlicht am', { selector: '#legal-text-create-published' }),
      { target: { value: '2026-04-10' } }
    );
    fireEvent.change(
      document.getElementById(
        (
          screen.getByLabelText('Veröffentlicht am', {
            selector: '#legal-text-create-published',
          }) as HTMLInputElement
        ).id + '-time'
      ) as HTMLInputElement,
      { target: { value: '09:30' } }
    );
    fireEvent.change(
      screen.getByLabelText('Zielrollen-IDs', { selector: '#legal-text-create-role-targets' }),
      {
        target: {
          value:
            ' 11111111-1111-1111-1111-111111111111, 22222222-2222-2222-2222-222222222222 ,, 11111111-1111-1111-1111-111111111111 ',
        },
      }
    );
    fireEvent.change(
      screen.getByLabelText('Zielgruppen-IDs', { selector: '#legal-text-create-group-targets' }),
      {
        target: {
          value:
            ' aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa, bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb ,, aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa ',
        },
      }
    );
    fireEvent.change(screen.getByLabelText('Inhalt', { selector: '#legal-text-create-content' }), {
      target: { value: '<p> Rechtstext </p>' },
    });
    const createButtons = screen.getAllByRole('button', { name: 'Rechtstext anlegen' });
    expect(createButtons).toHaveLength(2);
    fireEvent.click(createButtons[1]!);

    await waitFor(() => {
      expect(createLegalText).toHaveBeenCalledWith({
        name: 'Datenschutzhinweise',
        legalTextVersion: '2026-04',
        locale: 'de-DE',
        contentHtml: '<p> Rechtstext </p>',
        status: 'valid',
        publishedAt: '2026-04-10T07:30:00.000Z',
        targetRoleIds: [
          '11111111-1111-1111-1111-111111111111',
          '22222222-2222-2222-2222-222222222222',
        ],
        targetGroupIds: [
          'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        ],
      });
    });
    expect(screen.getByRole('link', { name: 'Details öffnen' }).getAttribute('href')).toBe(
      '/admin/legal-texts/legal-1'
    );
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('links using the created legal text response even when the local list is still stale', async () => {
    const createLegalText = vi.fn().mockResolvedValue({ id: 'legal-2' });
    useLegalTextsMock.mockReturnValue(createState({ createLegalText }));

    render(<LegalTextCreatePage />);

    fireEvent.change(screen.getByLabelText('Name', { selector: '#legal-text-create-name' }), {
      target: { value: 'Nutzungsbedingungen' },
    });
    fireEvent.change(screen.getByLabelText('Version', { selector: '#legal-text-create-version' }), {
      target: { value: '2026-05' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Rechtstext anlegen' })[1]!);

    await waitFor(() => {
      expect(createLegalText).toHaveBeenCalled();
    });
    expect(screen.getByRole('link', { name: 'Details öffnen' }).getAttribute('href')).toBe(
      '/admin/legal-texts/legal-2'
    );
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('renders mutation errors', () => {
    useLegalTextsMock.mockReturnValue(
      createState({
        mutationError: { status: 400, code: 'invalid_request', message: 'Version fehlt' },
      })
    );

    render(<LegalTextCreatePage />);

    expect(screen.getByRole('alert').textContent).toContain('Version fehlt');
  });

  it('blocks submission when a non-empty publication date cannot be converted', async () => {
    const createLegalText = vi.fn().mockResolvedValue({ id: 'legal-3' });
    useLegalTextsMock.mockReturnValue(createState({ createLegalText }));

    render(<LegalTextCreatePage />);

    fireEvent.change(screen.getByLabelText('Name', { selector: '#legal-text-create-name' }), {
      target: { value: 'Datenschutzhinweise' },
    });
    fireEvent.change(screen.getByLabelText('Version', { selector: '#legal-text-create-version' }), {
      target: { value: '2026-04' },
    });
    fireEvent.change(screen.getByLabelText('Status', { selector: '#legal-text-create-status' }), {
      target: { value: 'valid' },
    });
    fireEvent.change(
      screen.getByLabelText('Veröffentlicht am', { selector: '#legal-text-create-published' }),
      { target: { value: '2026-03-29' } }
    );
    fireEvent.change(
      document.getElementById(
        (
          screen.getByLabelText('Veröffentlicht am', {
            selector: '#legal-text-create-published',
          }) as HTMLInputElement
        ).id + '-time'
      ) as HTMLInputElement,
      { target: { value: '02:30' } }
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Rechtstext anlegen' })[1]!);

    await waitFor(() => {
      expect(createLegalText).not.toHaveBeenCalled();
    });
    expect(screen.getByRole('alert').textContent).toContain(
      'Bitte geben Sie ein gültiges Veröffentlichungsdatum in der Fachzeitzone Europe/Berlin ein.'
    );
  });
});
