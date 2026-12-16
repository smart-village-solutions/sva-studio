import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StudioDisclosure } from './studio-disclosure.js';

afterEach(cleanup);

describe('StudioDisclosure', () => {
  it('names its state on the header button and shows the content only when open', () => {
    const onOpenChange = vi.fn();
    const props = { title: '1 · Nachrichten', onOpenChange, children: <p>Inhalt</p> };
    const { rerender } = render(<StudioDisclosure {...props} open={false} />);
    const header = screen.getByRole('button', { name: '1 · Nachrichten' });
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(header.closest('h3')).toBeTruthy();
    expect(screen.queryByText('Inhalt')).toBeNull();
    fireEvent.click(header);
    expect(onOpenChange).toHaveBeenCalledWith(true);
    rerender(<StudioDisclosure {...props} open />);
    expect(header.getAttribute('aria-expanded')).toBe('true');
    const region = screen.getByRole('region', { name: '1 · Nachrichten' });
    expect(header.getAttribute('aria-controls')).toBe(region.id);
    expect(region.textContent).toBe('Inhalt');
  });

  it('reads a badge with the header and hands out the header for focus', () => {
    const ref = { current: null as HTMLButtonElement | null };
    render(
      <StudioDisclosure title="A" badge="Fehler" open={false} onOpenChange={vi.fn()} headerRef={ref} />
    );
    ref.current?.focus();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /A.*Fehler/ }));
  });
});
