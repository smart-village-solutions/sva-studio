import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { WasteManagementSearchParams } from '../src/search-params.js';
import {
  WasteTourCancellationEditLink,
  WasteTourShiftCreateLink,
} from '../src/waste-management.tour-shift-create-link.js';

const linkSpy = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, search, to, ...props }: Record<string, unknown>) => {
    linkSpy({ search, to, ...props });
    return (
      <a href={String(to)} {...props}>
        {children as React.ReactNode}
      </a>
    );
  },
}));

vi.mock('@sva/plugin-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/plugin-sdk')>()),
  usePluginTranslation: () => (key: string) => key,
}));

vi.mock('@sva/studio-ui-react', () => ({
  buttonVariants: ({ variant, size }: { readonly variant?: string; readonly size?: string }) =>
    `${variant ?? 'default'} ${size ?? 'default'}`,
  cn: (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' '),
}));

const search: WasteManagementSearchParams = {
  tab: 'tours',
  masterDataTab: 'locations',
  fractionsView: 'list',
  toursView: 'list',
  locationsView: 'list',
  schedulingView: 'list',
  q: '',
  page: 1,
  pageSize: 25,
  status: 'all',
  tourValidityPeriod: 'all',
  shiftContext: 'all',
  fractionsSortBy: 'name',
  fractionsSortDirection: 'asc',
};

describe('WasteTourShiftCreateLink', () => {
  afterEach(() => {
    cleanup();
    linkSpy.mockReset();
  });

  it('opens the typed prefilled creation route in the current tab', () => {
    render(
      <WasteTourShiftCreateLink
        search={search}
        tourId="tour-42"
        originalDate="2026-12-24"
        label="tours.actions.shiftDate"
      />
    );

    const link = screen.getByRole('link', {
      name: 'tours.actions.shiftDate',
    });
    expect(link.hasAttribute('target')).toBe(false);
    expect(linkSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '/plugins/waste-management',
        search: expect.objectContaining({
          tab: 'scheduling',
          schedulingView: 'create',
          schedulingEntryType: 'tour-shift',
          schedulingTourId: 'tour-42',
          schedulingOriginalDate: '2026-12-24',
        }),
      })
    );
  });

  it('opens the cancellation editor in the current tab', () => {
    render(
      <WasteTourCancellationEditLink
        id="shift-42"
        search={search}
        tourName="Restmüll Nord"
        date="24.12.2026"
        pt={(key) => key}
      />
    );

    const link = screen.getByRole('link', { name: 'tours.yearCalendar.actions.editCancellation' });
    expect(link.hasAttribute('target')).toBe(false);
    expect(linkSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '/plugins/waste-management',
        search: expect.objectContaining({
          tab: 'scheduling',
          schedulingView: 'edit',
          schedulingEntryType: 'tour-shift',
          schedulingEntryId: 'shift-42',
        }),
      })
    );
  });

  it('closes the originating dialog only for an unmodified primary click', () => {
    const onNavigate = vi.fn();
    render(
      <div onClick={(event) => event.preventDefault()}>
        <WasteTourShiftCreateLink
          search={search}
          tourId="tour-42"
          label="Ausweichtermin anlegen"
          onNavigate={onNavigate}
        />
      </div>
    );

    const link = screen.getByRole('link', { name: 'Ausweichtermin anlegen' });
    for (const modifiers of [
      { altKey: true },
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { button: 1 },
    ]) {
      fireEvent.click(link, modifiers);
    }
    expect(onNavigate).not.toHaveBeenCalled();

    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledOnce();
  });

  it('keeps a compact visible label while exposing the complete accessible action', () => {
    render(
      <WasteTourShiftCreateLink
        search={search}
        tourId="tour-42"
        label="Anlegen"
        accessibleLabel="Ausweichtermin für die Tour Restmüll Nord anlegen"
      />
    );

    expect(screen.getByText('Anlegen')).toBeTruthy();
    expect(
      screen.getByRole('link', {
        name: 'Ausweichtermin für die Tour Restmüll Nord anlegen',
      })
    ).toBeTruthy();
  });

  it('renders a non-navigating disabled action with its reason in the accessible name', () => {
    render(
      <WasteTourShiftCreateLink
        search={search}
        tourId="tour-42"
        label="Ausweichtermin anlegen"
        disabled
        disabledDescription="Speichern Sie zuerst die Terminänderungen."
      />
    );

    expect(screen.queryByRole('link')).toBeNull();
    expect(
      screen
        .getByLabelText('Ausweichtermin anlegen. Speichern Sie zuerst die Terminänderungen.')
        .getAttribute('aria-disabled')
    ).toBe('true');
  });
});
