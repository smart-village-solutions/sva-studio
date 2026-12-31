import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StudioDetailCard, StudioPagination } from './studio-content-editor-primitives.js';

afterEach(cleanup);

describe('studio content editor primitives', () => {
  it('renders a semantic detail card with optional actions', () => {
    render(
      <StudioDetailCard
        title="Bilder"
        description="Medien der Kachel"
        actions={<button type="button">Hinzufügen</button>}
      >
        <p>Inhalt</p>
      </StudioDetailCard>
    );
    expect(screen.getByRole('heading', { name: 'Bilder' })).toBeTruthy();
    expect(screen.getByText('Medien der Kachel')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hinzufügen' })).toBeTruthy();
  });

  it('keeps the live region mounted when the page changes', () => {
    const pagination = (page: number) => (
      <StudioPagination
        page={page}
        hasNextPage
        ariaLabel="Seitennavigation"
        pageLabel={`Seite ${page}`}
        previousLabel="Zurück"
        nextLabel="Weiter"
        onPageChange={vi.fn()}
      />
    );

    const { rerender } = render(pagination(1));
    const liveRegion = screen.getByText('Seite 1').closest('[aria-live="polite"]');

    rerender(pagination(2));

    expect(liveRegion).not.toBeNull();
    expect(liveRegion?.textContent).toBe('Seite 2');
  });

  it('navigates within valid pagination bounds', () => {
    const onPageChange = vi.fn();
    render(
      <StudioPagination
        page={2}
        hasNextPage
        ariaLabel="Seitennavigation"
        pageLabel="Seite 2"
        previousLabel="Zurück"
        nextLabel="Weiter"
        onPageChange={onPageChange}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(onPageChange.mock.calls).toEqual([[1], [3]]);
  });
});
