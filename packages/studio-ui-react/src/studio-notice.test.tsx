import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StudioConfirmDialog } from './studio-confirm-dialog.js';
import { StudioNotice } from './studio-notice.js';

describe('StudioNotice', () => {
  it('shows title, text and the actions inside the box', () => {
    render(
      <StudioNotice tone="warning" title="Ältere Version" actions={<button type="button">Bearbeiten</button>}>
        Gilt nur für ältere Apps.
      </StudioNotice>
    );
    const title = screen.getByText('Ältere Version');
    const box = title.closest('div.rounded-lg');
    expect(box?.className).toContain('bg-status-warning');
    expect(box?.textContent).toContain('Gilt nur für ältere Apps.');
    expect(box?.contains(screen.getByRole('button', { name: 'Bearbeiten' }))).toBe(true);
  });

  it('uses the info colours and an optional live role', () => {
    render(<StudioNotice tone="info" role="status" title="Hinweis" />);
    expect(screen.getByRole('status').className).toContain('bg-status-info');
  });
});

describe('StudioConfirmDialog', () => {
  it('renders a primary confirm action when asked', () => {
    render(
      <StudioConfirmDialog
        open
        title="Speichern?"
        description="Gilt nur für ältere Apps."
        confirmLabel="Speichern"
        cancelLabel="Abbrechen"
        confirmVariant="primary"
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />
    );
    expect(screen.getByRole('button', { name: 'Speichern' }).className).toContain('bg-action-primary');
  });
});
