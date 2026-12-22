import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FractionRowActions } from '../src/waste-management.master-data-fraction-row-actions.js';
import { WasteSchedulingRowActions } from '../src/waste-management.scheduling-row-actions.js';

vi.mock('@sva/plugin-sdk', () => ({
  usePluginTranslation: () => (key: string) => key,
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href="/plugins/waste-management" {...props}>
      {children}
    </a>
  ),
}));

afterEach(() => cleanup());

describe('Waste navigation actions', () => {
  it('renders fraction editing as a link while delete remains a button', () => {
    render(
      <FractionRowActions
        fraction={{ id: 'paper' } as never}
        search={{ tab: 'fractions' } as never}
        onOpenEditFraction={vi.fn()}
        onRequestDeleteFraction={vi.fn()}
      />
    );

    expect(screen.getByRole('link', { name: 'masterData.fractions.actions.edit' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'masterData.fractions.actions.delete' })
    ).toBeTruthy();
  });

  it('renders scheduling editing as a link while delete remains a button', () => {
    render(
      <WasteSchedulingRowActions
        row={{ kind: 'holiday', id: 'holiday-1', canDelete: true } as never}
        search={{ tab: 'scheduling' } as never}
        onEditHolidayRule={vi.fn()}
        onEditGlobalShiftDialog={vi.fn()}
        onEditTourShiftDialog={vi.fn()}
        onRequestDeleteRows={vi.fn()}
      />
    );

    expect(screen.getByRole('link', { name: 'scheduling.holidayRules.editAction' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'scheduling.actions.delete' })).toBeTruthy();
  });
});
