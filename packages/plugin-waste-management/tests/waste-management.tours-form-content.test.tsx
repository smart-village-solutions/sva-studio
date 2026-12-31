import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WasteToursFormContent } from '../src/waste-management.tours-form-content.js';
import { WasteToursFormView } from '../src/waste-management.tours-form-view.js';
import { createDefaultTourForm, mapTourToDuplicateForm, mapTourToForm } from '../src/waste-management.tours.shared.js';
import type { useWasteToursViewModel } from '../src/use-waste-tours-view-model.js';
import type { WasteManagementSearchParams } from '../src/search-params.js';

vi.mock('@sva/plugin-sdk', () => ({
  usePluginTranslation: () => (key: string, variables?: { value?: string }) =>
    variables?.value ? `${key} ${variables.value}` : key,
  formatCalendarDate: () => '08.12.2026',
}));

vi.mock('@sva/waste-management-contracts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/waste-management-contracts')>()),
  isWasteTourValidityApplicable: (tour: { recurrence?: string; customRecurrenceId?: string }) =>
    Boolean(tour.customRecurrenceId) ||
    ['weekly', 'biweekly', 'fourweekly', 'yearly'].includes(tour.recurrence ?? ''),
}));

vi.mock('@sva/studio-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/studio-ui-react')>()),
  Button: (props: React.ComponentProps<'button'>) => <button {...props} />,
  buttonVariants: () => 'button',
  StudioPageHeader: ({
    title,
    description,
    actions,
  }: {
    readonly title: React.ReactNode;
    readonly description: React.ReactNode;
    readonly actions?: React.ReactNode;
  }) => (
    <div>
      <h1>{title}</h1>
      <p>{description}</p>
      {actions}
    </div>
  ),
}));

const { useBlockerMock, navigateMock } = vi.hoisted(() => ({
  useBlockerMock: vi.fn(() => ({ status: 'idle' })),
  navigateMock: vi.fn(),
}));

vi.mock('@tanstack/react-router', () => ({
  useBlocker: useBlockerMock,
  useNavigate: () => navigateMock,
  Link: ({
    children,
    search,
    to,
    ...rest
  }: React.PropsWithChildren<{
    search?: unknown;
    to: string;
    target?: string;
    rel?: string;
    className?: string;
  }>) => {
    void search;
    return (
      <a href={to} {...rest}>
        {children}
      </a>
    );
  },
}));

vi.mock('../src/waste-management.tours-tour-fields.js', () => ({
  WasteToursTourFields: (props: {
    readonly customRecurrencePresets: readonly { readonly id: string }[];
    readonly schedulingAction?: React.ReactNode;
  }) => (
    <div>
      {`fields:${props.customRecurrencePresets.length}`}
      {props.schedulingAction}
    </div>
  ),
}));

vi.mock('../src/waste-management.tour-shift-create-link.js', () => ({
  WasteTourShiftCreateLink: ({
    label,
    disabled,
  }: {
    readonly label: string;
    readonly disabled?: boolean;
  }) =>
    disabled ? (
      <span aria-disabled="true">{label}</span>
    ) : (
      <a href="/plugins/waste-management">{label}</a>
    ),
}));

describe('WasteToursFormContent', () => {
  afterEach(() => {
    cleanup();
  });

  it('focuses the creation result and offers an explicit edit link', () => {
    const controller = {
      lastOutcome: 'create-success',
      selectedTour: { id: 'new-tour' },
      tourForm: createDefaultTourForm(),
    } as unknown as ReturnType<typeof useWasteToursViewModel>;
    const search = { toursView: 'create' } as WasteManagementSearchParams;
    render(<WasteToursFormView controller={controller} search={search} />);

    const notice = screen.getByRole('status');
    expect(document.activeElement).toBe(notice);
    expect(notice.textContent).toContain('tours.messages.createSuccess');
    expect(screen.getByRole('link', { name: 'tours.actions.edit' }).getAttribute('href')).toBe(
      '/plugins/waste-management'
    );
  });

  it('marks only the open tour from either action bar and reflects its persisted review date', () => {
    const tour = {
      id: 'tour-1',
      name: 'Bio Nord',
      wasteFractionIds: [],
      status: 'draft' as const,
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    };
    const form = mapTourToForm(tour);
    const onUpdateTourStatusBulk = vi.fn().mockResolvedValue({ ok: true });
    const onSubmitTour = vi.fn();
    const controller = {
      selectedTour: tour,
      tourForm: form,
      availableFractions: [],
      locationOptions: [],
      customRecurrencePresets: [],
      onUpdateTourStatusBulk,
      onSubmitTour,
      saving: false,
    } as unknown as ReturnType<typeof useWasteToursViewModel>;
    const search = { toursView: 'edit', tourId: tour.id } as WasteManagementSearchParams;
    const reviewButtons = () =>
      screen.getAllByRole('button', { name: 'tours.actions.markReviewed' });
    const { rerender } = render(<WasteToursFormView controller={controller} search={search} />);
    expect(screen.queryByRole('button', { name: 'tours.actions.markReviewed' })).toBeNull();

    rerender(<WasteToursFormView controller={controller} search={search} canManageTours />);
    const [top, bottom] = reviewButtons();
    expect(top.closest('form')).toBeNull();
    expect(bottom.closest('form')?.id).toBe('waste-tour-form');
    fireEvent.click(top);
    fireEvent.click(bottom);
    expect(onUpdateTourStatusBulk.mock.calls).toEqual([
      [{ tourIds: [tour.id], review: 'today' }],
      [{ tourIds: [tour.id], review: 'today' }],
    ]);
    expect(onSubmitTour).not.toHaveBeenCalled();

    rerender(
      <WasteToursFormView
        controller={{ ...controller, tourForm: { ...form, name: 'Edited' } }}
        search={search}
        canManageTours
      />
    );
    for (const button of reviewButtons()) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      fireEvent.click(button);
    }
    expect(onUpdateTourStatusBulk).toHaveBeenCalledTimes(2);

    rerender(
      <WasteToursFormView
        controller={{ ...controller, selectedTour: { ...tour, reviewedOn: '2026-12-08' } }}
        search={search}
        canManageTours
      />
    );
    expect(screen.queryByRole('button', { name: 'tours.actions.markReviewed' })).toBeNull();
    expect(screen.getAllByText('tours.actions.reviewedOn 08.12.2026')).toHaveLength(2);
  });

  it.each([false, true])('guards an edited new tour (duplicate: %s)', (duplicate) => {
    const source = {
      id: 'tour-1',
      name: 'Bio Nord',
      wasteFractionIds: [],
      status: 'draft' as const,
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    };
    const baseline = duplicate ? mapTourToDuplicateForm(source) : createDefaultTourForm();
    const search = {
      tab: 'tours',
      toursView: 'create',
      duplicateFromTourId: duplicate ? source.id : undefined,
    } as WasteManagementSearchParams;
    const controller = {
      tourForm: baseline,
      overview: { tours: [source] },
      availableFractions: [],
      locationOptions: [],
      customRecurrencePresets: [],
      setDialogOpen: vi.fn(),
      resetTourForm: vi.fn(),
      setSelectedTour: vi.fn(),
      setLastOutcome: vi.fn(),
      setMessage: vi.fn(),
      saving: false,
    } as unknown as ReturnType<typeof useWasteToursViewModel>;

    const { rerender } = render(<WasteToursFormView controller={controller} search={search} />);
    expect(useBlockerMock).toHaveBeenLastCalledWith(expect.objectContaining({ enableBeforeUnload: false }));

    rerender(
      <WasteToursFormView
        controller={{ ...controller, tourForm: { ...baseline, name: 'Geänderte Tour' } }}
        search={search}
      />
    );
    expect(useBlockerMock).toHaveBeenLastCalledWith(expect.objectContaining({ enableBeforeUnload: true }));
    fireEvent.click(screen.getAllByRole('button', { name: 'tours.actions.cancel' })[0]!);
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(controller.resetTourForm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'tours.actions.discardChanges' }));
    expect(controller.resetTourForm).toHaveBeenCalledOnce();
    expect(navigateMock).toHaveBeenLastCalledWith(expect.objectContaining({
      search: expect.objectContaining({ toursView: 'list' }),
    }));
  });

  it('renders duplication hint only when duplicateFromTourId is set', () => {
    const props = {
      mode: 'create' as const,
      form: {
        id: 'tour-copy-1',
        name: 'Bio Nord (Kopie)',
        description: '',
        wasteFractionIds: [],
        recurrence: 'custom' as const,
        customRecurrenceId: '',
        firstDate: '',
        endDate: '',
        customDates: [],
        dateLocationAssignments: [],
        status: 'draft',
      },
      fractions: [] as const,
      locations: [] as const,
      customRecurrencePresets: [] as const,
      saving: false,
      onChange: vi.fn(),
      onCancel: vi.fn(),
      onSubmit: vi.fn(),
    };

    const { rerender } = render(
      <WasteToursFormContent {...props} showDuplicationHint duplicateFromTourName="Bio Nord" />
    );

    expect(screen.getByText('tours.messages.duplicateHint')).toBeTruthy();

    rerender(
      <WasteToursFormContent
        {...props}
        showDuplicationHint={false}
        duplicateFromTourName={undefined}
      />
    );

    expect(screen.queryByText('tours.messages.duplicateHint')).toBeNull();
  });

  it('forwards submit through the form element', () => {
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault());

    render(
      <WasteToursFormContent
        mode="create"
        form={{
          id: 'tour-copy-1',
          name: 'Bio Nord (Kopie)',
          description: '',
          wasteFractionIds: [],
          recurrence: 'custom',
          customRecurrenceId: '',
          firstDate: '',
          endDate: '',
          customDates: [],
          dateLocationAssignments: [],
          status: 'draft',
        }}
        fractions={[]}
        locations={[]}
        customRecurrencePresets={[]}
        saving={false}
        onChange={vi.fn()}
        onCancel={vi.fn()}
        onSubmit={onSubmit}
        showDuplicationHint
        duplicateFromTourName="Bio Nord"
      />
    );

    const form = document.getElementById('waste-tour-form');
    expect(form).toBeTruthy();
    if (!form) {
      throw new Error('missing waste-tour-form');
    }
    fireEvent.submit(form);

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('offers shift creation only while editing a recurring tour with scheduling access', () => {
    const onOpenAssignments = vi.fn();
    const onOpenCalendar = vi.fn();
    const props = {
      form: {
        id: 'tour-1',
        name: 'Bio Nord',
        description: '',
        wasteFractionIds: [],
        recurrence: 'weekly' as const,
        customRecurrenceId: '',
        firstDate: '2026-01-01',
        endDate: '2026-12-31',
        customDates: [],
        dateLocationAssignments: [],
        status: 'published',
      },
      fractions: [] as const,
      locations: [] as const,
      customRecurrencePresets: [] as const,
      saving: false,
      canManageScheduling: true,
      persistedTour: {
        id: 'tour-1',
        recurrence: 'weekly',
        customRecurrenceId: undefined,
        firstDate: '2026-01-01',
        endDate: '2026-12-31',
      } as never,
      search: {
        tab: 'tours' as const,
        masterDataTab: 'locations' as const,
        fractionsView: 'list' as const,
        toursView: 'edit' as const,
        locationsView: 'list' as const,
        schedulingView: 'list' as const,
        q: '',
        page: 1,
        pageSize: 25,
        status: 'all' as const,
        tourValidityPeriod: 'all' as const,
        shiftContext: 'all' as const,
        fractionsSortBy: 'name' as const,
        fractionsSortDirection: 'asc' as const,
      },
      onChange: vi.fn(),
      onCancel: vi.fn(),
      onSubmit: vi.fn(),
      onOpenAssignments,
      onOpenCalendar,
    };

    const { rerender } = render(<WasteToursFormContent {...props} mode="edit" />);
    expect(screen.getByRole('link', { name: 'tours.actions.createShift' })).toBeTruthy();
    for (const name of ['tours.workspace.scheduling', 'tours.workspace.tourAssignments']) {
      expect(screen.getByRole('link', { name }).hasAttribute('target')).toBe(false);
    }
    fireEvent.click(screen.getByRole('button', { name: 'tours.workspace.assignments' }));
    fireEvent.click(screen.getByRole('button', { name: 'tours.workspace.calendar' }));
    expect(onOpenAssignments).toHaveBeenCalledOnce();
    expect(onOpenCalendar).toHaveBeenCalledOnce();

    rerender(<WasteToursFormContent {...props} mode="create" />);
    expect(screen.queryByRole('link', { name: 'tours.actions.createShift' })).toBeNull();

    rerender(
      <WasteToursFormContent
        {...props}
        mode="edit"
        form={{ ...props.form, recurrence: 'custom', firstDate: '', endDate: '' }}
      />
    );
    expect(screen.queryByRole('link', { name: 'tours.actions.createShift' })).toBeNull();
    expect(screen.getByText('tours.actions.createShift').getAttribute('aria-disabled')).toBe(
      'true'
    );
    expect(
      screen.getByRole('button', { name: 'tours.workspace.calendar' }).hasAttribute('disabled')
    ).toBe(true);
  });
});
