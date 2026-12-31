import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Checkbox,
  StudioSwitch,
  Radio,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  StudioSelectLabelsProvider,
  StudioActionMenu,
  StudioConfirmDialog,
  StudioDataTable,
  StudioDestructiveActionDialog,
  type StudioDataTableLabels,
  StudioDetailTabs,
  StudioDetailPageTemplate,
  StudioEditSurface,
  StudioEmptyState,
  StudioErrorState,
  StudioField,
  type StudioFieldControlProps,
  StudioFieldGroup,
  StudioFormActionBar,
  StudioFormSummary,
  StudioJobSummaryCard,
  StudioListPageTemplate,
  StudioLoadingState,
  StudioOverviewPageTemplate,
  StudioPageHeader,
  StudioPageTitleAccessoryProvider,
  StudioPersistentActionResult,
  StudioResourceHeader,
  StudioSection,
  StudioStateBlock,
  StudioTechnicalStatusPanel,
  Textarea,
} from './index.js';
import { compareAlphabetically } from './studio-data-table.js';

const tableLabels: StudioDataTableLabels = {
  selectionColumn: 'Auswahl',
  actionsColumn: 'Aktionen',
  loading: 'Lädt.',
  selectAllRows: (label) => `Alle ${label} auswählen`,
  selectRow: ({ label, rowId }) => `${label} ${rowId} auswählen`,
  selectMobileRow: ({ label, rowId }) => `${label} ${rowId} in Kartenansicht auswählen`,
};

const sortingLabels = {
  field: 'Sortierfeld',
  direction: 'Sortierrichtung',
  none: 'Keine Sortierung',
  ascending: 'Aufsteigend',
  descending: 'Absteigend',
} as const;

const disabledSorting = { mode: 'disabled' } as const;
const clientSorting = { mode: 'client', labels: sortingLabels } as const;

describe('StudioSwitch', () => {
  afterEach(cleanup);
  it('exposes its state, respects disabled and does not submit the enclosing form', () => {
    const change = vi.fn();
    const submit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const { rerender } = render(
      <form onSubmit={submit}>
        <StudioSwitch aria-label="Aktiv" checked={false} onCheckedChange={change} />
      </form>
    );
    const control = screen.getByRole('switch', { name: 'Aktiv' });
    expect(control.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(control);
    expect(change).toHaveBeenCalledWith(true);
    expect(submit).not.toHaveBeenCalled();
    rerender(
      <form onSubmit={submit}>
        <StudioSwitch aria-label="Aktiv" checked onCheckedChange={change} disabled />
      </form>
    );
    expect(control.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(control);
    expect(change).toHaveBeenCalledTimes(1);
  });
});

describe('studio-ui-react primitives', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders overview pages with header, action and content regions', () => {
    render(
      <StudioOverviewPageTemplate
        title="News"
        description="Verwalten"
        primaryAction={<button type="button">Anlegen</button>}
        toolbar={<span>Werkzeuge</span>}
      >
        <p>Inhalt</p>
      </StudioOverviewPageTemplate>
    );

    expect(screen.getByRole('heading', { name: 'News' })).toBeTruthy();
    expect(screen.getByText('Verwalten')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Anlegen' })).toBeTruthy();
    expect(screen.getByText('Werkzeuge')).toBeTruthy();
    expect(screen.getByText('Inhalt')).toBeTruthy();
  });

  it('renders a page-title accessory beside the heading without changing its accessible name', () => {
    render(
      <StudioPageTitleAccessoryProvider
        accessory={<button type="button" aria-label="Hilfe öffnen" />}
      >
        <StudioOverviewPageTemplate title="FAQ bearbeiten">
          <p>Inhalt</p>
        </StudioOverviewPageTemplate>
      </StudioPageTitleAccessoryProvider>
    );

    const heading = screen.getByRole('heading', { name: 'FAQ bearbeiten', level: 1 });
    const trigger = screen.getByRole('button', { name: 'Hilfe öffnen' });

    expect(heading.parentElement?.className).toContain('inline-flex');
    expect(heading.parentElement?.firstElementChild).toBe(heading);
    expect(heading.parentElement?.lastElementChild?.contains(trigger)).toBe(true);
  });

  it('renders the page-title accessory only for the primary template heading', () => {
    render(
      <StudioPageTitleAccessoryProvider
        accessory={<button type="button" aria-label="Hilfe öffnen" />}
      >
        <StudioOverviewPageTemplate title="Abfallwirtschaft">
          <StudioPageHeader title="Tour bearbeiten" />
        </StudioOverviewPageTemplate>
      </StudioPageTitleAccessoryProvider>
    );

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Hilfe öffnen' })).toHaveLength(1);
  });

  it('renders list page templates with a primary action callback', () => {
    const onClick = vi.fn();

    render(
      <StudioListPageTemplate
        title="Abholorte"
        description="Hierarchische Verwaltung der Abholorte."
        primaryAction={{ label: 'Neu erstellen', onClick }}
      >
        <div>Tabelleninhalt</div>
      </StudioListPageTemplate>
    );

    expect(screen.getByRole('heading', { name: 'Abholorte' })).toBeTruthy();
    expect(screen.getByText('Hierarchische Verwaltung der Abholorte.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Neu erstellen' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Tabelleninhalt')).toBeTruthy();
  });

  it('renders list page templates with tabbed content', () => {
    render(
      <StudioListPageTemplate
        title="Abfallkalender"
        tabs={[
          { id: 'pickup', label: 'Abholorte', content: <div>Abholorte-Inhalt</div> },
          { id: 'dates', label: 'Ausweichtermine', content: <div>Ausweichtermine-Inhalt</div> },
        ]}
      />
    );

    expect(screen.getByRole('tab', { name: 'Abholorte' }).getAttribute('data-state')).toBe(
      'active'
    );
    expect(screen.getByText('Abholorte-Inhalt')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Ausweichtermine' }).getAttribute('data-state')).toBe(
      'inactive'
    );
  });

  it('renders tab lists with an explicit accessible name when the title is not a plain string', () => {
    render(
      <StudioListPageTemplate
        title={
          <span>
            <strong>Abfall</strong> kalender
          </span>
        }
        tabsAriaLabel="Inhaltsbereiche"
        tabs={[
          { id: 'pickup', label: 'Abholorte', content: <div>Abholorte-Inhalt</div> },
          { id: 'dates', label: 'Ausweichtermine', content: <div>Ausweichtermine-Inhalt</div> },
        ]}
      />
    );

    expect(screen.getByRole('tablist', { name: 'Inhaltsbereiche' })).toBeTruthy();
  });

  it('links tab lists to the rendered page heading when no explicit tabs aria label is provided', () => {
    render(
      <StudioListPageTemplate
        title={
          <span>
            <strong>Abfall</strong> kalender
          </span>
        }
        tabs={[
          { id: 'pickup', label: 'Abholorte', content: <div>Abholorte-Inhalt</div> },
          { id: 'dates', label: 'Ausweichtermine', content: <div>Ausweichtermine-Inhalt</div> },
        ]}
      />
    );

    expect(screen.getByRole('tablist', { name: 'Abfall kalender' })).toBeTruthy();
  });

  it('treats a null custom list page action render as intentionally empty', () => {
    render(
      <StudioListPageTemplate
        title="Abholorte"
        primaryAction={{ label: 'Neu erstellen', render: null }}
      >
        <div>Tabelleninhalt</div>
      </StudioListPageTemplate>
    );

    expect(screen.getByRole('heading', { name: 'Abholorte' })).toBeTruthy();
    expect(screen.getByText('Tabelleninhalt')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Neu erstellen' })).toBeNull();
  });

  it('renders detail pages, grouped fields and form summaries', () => {
    render(
      <StudioDetailPageTemplate
        title="Detail"
        description="Beschreibung"
        actions={<Button>Speichern</Button>}
      >
        <StudioFieldGroup columns={2}>
          <StudioField id="summary-title" label="Titel">
            <Input id="summary-title" />
          </StudioField>
          <StudioField id="summary-body" label="Text">
            <Textarea id="summary-body" />
          </StudioField>
        </StudioFieldGroup>
        <StudioFormSummary kind="success">Gespeichert</StudioFormSummary>
        <StudioFormSummary kind="error">Fehler</StudioFormSummary>
      </StudioDetailPageTemplate>
    );

    expect(screen.getByRole('heading', { name: 'Detail' })).toBeTruthy();
    expect(screen.getByText('Beschreibung')).toBeTruthy();
    expect(screen.getByLabelText('Titel')).toBeTruthy();
    expect(screen.getByLabelText('Text')).toBeTruthy();
    expect(screen.getByText('Gespeichert')).toBeTruthy();
    expect(screen.getByText('Fehler')).toBeTruthy();
  });

  it('keeps a single create submit action outside the header and reveals native validation errors', () => {
    render(
      <StudioDetailPageTemplate
        stickyActions
        title="Create"
        primaryAction={
          <Button type="submit" form="create-form">
            Save draft
          </Button>
        }
      >
        <form id="create-form">
          <details>
            <summary>Additional details</summary>
            <Input id="optional-field" required />
          </details>
        </form>
      </StudioDetailPageTemplate>
    );
    const action = screen.getByRole('button', { name: 'Save draft' });
    expect(action.closest('header')).toBeNull();
    expect(action.closest('.sticky')).toBeTruthy();
    const field = document.getElementById('optional-field')!;
    fireEvent.invalid(field);
    expect(field.closest('details')?.open).toBe(true);
  });

  it('renders the same detail-page primary action in the header and after the content', () => {
    render(
      <StudioDetailPageTemplate
        title="Langer Editor"
        actions={<Button variant="secondary">Zurück</Button>}
        primaryAction={<Button disabled>Speichern</Button>}
      >
        <p>Editorinhalt</p>
      </StudioDetailPageTemplate>
    );

    expect(screen.getByRole('button', { name: 'Zurück' })).toBeTruthy();
    const saveActions = screen.getAllByRole('button', { name: 'Speichern' });
    expect(saveActions).toHaveLength(2);
    expect(saveActions.every((action) => (action as HTMLButtonElement).disabled)).toBe(true);
  });

  it('renders form action bars at the requested boundary positions', () => {
    render(
      <div>
        <StudioFormActionBar position="start">
          <Button>Oben speichern</Button>
        </StudioFormActionBar>
        <p>Bearbeitungsfläche</p>
        <StudioFormActionBar>
          <Button>Unten speichern</Button>
        </StudioFormActionBar>
      </div>
    );

    expect(screen.getByRole('button', { name: 'Oben speichern' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unten speichern' })).toBeTruthy();
  });

  it('keeps field label, description and error relationships explicit', () => {
    render(
      <StudioField
        id="title"
        label="Titel"
        description="Pflichtfeld"
        descriptionId="title-help"
        error="Titel fehlt"
        errorId="title-error"
        required
      >
        <Input id="title" aria-describedby="title-help title-error" aria-invalid="true" />
      </StudioField>
    );

    const input = screen.getByLabelText('Titel');
    expect(input.getAttribute('aria-describedby')).toBe('title-help title-error');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Pflichtfeld').id).toBe('title-help');
    expect(screen.getByText('Titel fehlt').id).toBe('title-error');
  });

  it('applies StudioField control props to child inputs and merges described-by values', () => {
    const controlProps: StudioFieldControlProps = {
      id: 'title',
      'aria-invalid': true,
      'aria-describedby': 'title-description title-error',
    };

    render(
      <StudioField
        id="title"
        label="Titel"
        description="Pflichtfeld"
        error="Titel fehlt"
        controlProps={controlProps}
      >
        <Input {...controlProps} aria-describedby="hint-extra" />
      </StudioField>
    );

    const input = screen.getByLabelText('Titel');
    expect(input.getAttribute('id')).toBe('title');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('hint-extra title-description title-error');
    expect(screen.getByText('Pflichtfeld').id).toBe('title-description');
    expect(screen.getByText('Titel fehlt').id).toBe('title-error');
  });

  it('binds the label to the effective control id when controlProps override the child id', () => {
    render(
      <StudioField id="base-id" label="Titel" controlProps={{ id: 'resolved-id' }}>
        <Input id="base-id" />
      </StudioField>
    );

    const input = screen.getByLabelText('Titel');
    const label = screen.getByText('Titel').closest('label');

    expect(input.getAttribute('id')).toBe('resolved-id');
    expect(label?.getAttribute('for')).toBe('resolved-id');
  });

  it('renders checkbox fields with horizontal label alignment and a fixed gap', () => {
    render(
      <StudioField id="active" label="Aktiv">
        <Checkbox id="active" checked onChange={() => undefined} />
      </StudioField>
    );

    const label = screen.getByText('Aktiv').closest('label');
    const row = label?.parentElement;

    expect(label).toBeTruthy();
    expect(row?.className).toContain('items-center');
    expect(row?.className).toContain('gap-3');
    expect(label?.className).toContain('leading-none');
  });

  it('derives default description and error ids from the effective control id', () => {
    render(
      <StudioField
        id="base-id"
        label="Titel"
        description="Pflichtfeld"
        error="Titel fehlt"
        controlProps={{
          id: 'resolved-id',
          'aria-describedby': 'resolved-id-description resolved-id-error',
        }}
      >
        <Input id="base-id" />
      </StudioField>
    );

    expect(screen.getByText('Pflichtfeld').id).toBe('resolved-id-description');
    expect(screen.getByText('Titel fehlt').id).toBe('resolved-id-error');
  });

  it('keeps label htmlFor on base id when children cannot be cloned', () => {
    render(
      <StudioField id="fallback-id" label="Titel" controlProps={{ id: 'overridden-id' }}>
        {'plain-text-child'}
      </StudioField>
    );

    const label = screen.getByText('Titel').closest('label');
    expect(label?.getAttribute('for')).toBe('fallback-id');
  });

  it('renders state blocks with polite live status semantics', () => {
    render(
      <>
        <StudioStateBlock title="Keine Daten" description="Es gibt noch keine Einträge.">
          <Button>Neu laden</Button>
        </StudioStateBlock>
        <StudioLoadingState>Lädt</StudioLoadingState>
        <StudioEmptyState>Leer</StudioEmptyState>
        <StudioErrorState>Kaputt</StudioErrorState>
      </>
    );

    const block = screen.getAllByRole('status')[0];
    expect(block.getAttribute('aria-live')).toBe('polite');
    expect(screen.getByRole('heading', { name: 'Keine Daten' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Neu laden' })).toBeTruthy();
    expect(screen.getByText('Lädt')).toBeTruthy();
    expect(screen.getByText('Leer')).toBeTruthy();
    expect(screen.getByText('Kaputt')).toBeTruthy();
  });

  it('uses assertive live semantics for alert state blocks', () => {
    render(<StudioStateBlock role="alert" title="Fehler" />);

    expect(screen.getByRole('alert').getAttribute('aria-live')).toBe('assertive');
  });

  it('renders resource headers with status, metadata and actions', () => {
    render(
      <StudioResourceHeader
        title="News A"
        description="Beschreibung"
        status={<span>Entwurf</span>}
        metadata={[{ id: 'updated', label: 'Geändert', value: 'Heute' }]}
        actions={<Button>Speichern</Button>}
      />
    );

    expect(screen.getByRole('heading', { name: 'News A' })).toBeTruthy();
    expect(screen.getByText('Entwurf')).toBeTruthy();
    expect(screen.getByText('Geändert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeTruthy();
  });

  it('renders detail tabs with accessible tab labels', () => {
    render(
      <StudioDetailTabs
        ariaLabel="Detailbereiche"
        defaultValue="history"
        tabs={[
          { id: 'base', label: 'Basis', content: <p>Basisdaten</p> },
          { id: 'history', label: 'Historie', description: 'Änderungen', content: <p>Historie</p> },
        ]}
      />
    );

    expect(screen.getByRole('tab', { name: 'Basis' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Historie' })).toBeTruthy();
    expect(screen.getByText('Änderungen')).toBeTruthy();
    expect(screen.getAllByText('Historie')).toHaveLength(2);
  });

  it('renders surfaces and action menu items with custom renders and disabled actions', () => {
    const onSelect = vi.fn();

    render(
      <StudioSection title="Abschnitt" description="Beschreibung" actions={<Button>Aktion</Button>}>
        <StudioEditSurface footer={<Button>Footer</Button>}>
          <StudioActionMenu
            items={[
              { id: 'save', label: 'Speichern', onSelect },
              { id: 'disabled', label: 'Gesperrt', disabled: true, onSelect },
              {
                id: 'custom',
                label: 'Custom',
                render: <button type="button">Eigene Aktion</button>,
              },
            ]}
          />
        </StudioEditSurface>
      </StudioSection>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gesperrt' }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'Abschnitt' })).toBeTruthy();
    expect(screen.getByText('Beschreibung')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Aktion' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Footer' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Eigene Aktion' })).toBeTruthy();
  });

  it('renders data table rows and forwards selected rows to bulk actions', () => {
    const onBulk = vi.fn();
    const data = [
      { id: 'a', title: 'Alpha' },
      { id: 'b', title: 'Beta' },
    ];

    render(
      <StudioDataTable
        ariaLabel="News"
        sorting={clientSorting}
        labels={tableLabels}
        data={data}
        getRowId={(row) => row.id}
        columns={[
          {
            id: 'title',
            header: 'Titel',
            cell: (row) => row.title,
            sortable: true,
            sortLabel: 'Titel',
            sortValue: (row) => row.title,
          },
        ]}
        emptyState={<p>Keine Daten</p>}
        bulkActions={[
          {
            id: 'archive',
            label: 'Archivieren',
            onClick: ({ selectedRows }) => onBulk(selectedRows),
          },
        ]}
      />
    );

    fireEvent.click(screen.getByLabelText('News a auswählen'));
    expect((screen.getByLabelText('Alle News auswählen') as HTMLInputElement).indeterminate).toBe(
      true
    );
    fireEvent.click(screen.getByRole('button', { name: 'Archivieren' }));

    expect(screen.getAllByText('Alpha')).toHaveLength(2);
    expect(screen.getAllByRole('cell').every((cell) => cell.className.includes('align-top'))).toBe(
      true
    );
    expect(onBulk).toHaveBeenCalledWith([{ id: 'a', title: 'Alpha' }]);
  });

  it('limits row selection to eligible rows and keeps bulk selection scoped to them', () => {
    const onBulk = vi.fn();
    const data = [
      { id: 'holiday-1', title: 'Feiertag', selectable: false },
      { id: 'global-1', title: 'Global', selectable: true },
      { id: 'tour-1', title: 'Tour', selectable: true },
    ];

    render(
      <StudioDataTable
        ariaLabel="Ausweichtermine"
        sorting={disabledSorting}
        labels={tableLabels}
        data={data}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.title }]}
        emptyState={<p>Keine Daten</p>}
        canSelectRow={(row) => row.selectable}
        bulkActions={[
          { id: 'delete', label: 'Löschen', onClick: ({ selectedRows }) => onBulk(selectedRows) },
        ]}
      />
    );

    const holidayCheckbox = screen.getByLabelText(
      'Ausweichtermine holiday-1 auswählen'
    ) as HTMLInputElement;
    const globalCheckbox = screen.getByLabelText(
      'Ausweichtermine global-1 auswählen'
    ) as HTMLInputElement;
    const tourCheckbox = screen.getByLabelText(
      'Ausweichtermine tour-1 auswählen'
    ) as HTMLInputElement;

    expect(holidayCheckbox.disabled).toBe(true);
    expect(globalCheckbox.disabled).toBe(false);
    expect(tourCheckbox.disabled).toBe(false);

    fireEvent.click(globalCheckbox);
    expect(globalCheckbox.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    expect(onBulk).toHaveBeenCalledWith([{ id: 'global-1', title: 'Global', selectable: true }]);

    fireEvent.click(screen.getByLabelText('Alle Ausweichtermine auswählen'));
    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    expect(onBulk).toHaveBeenLastCalledWith([
      { id: 'global-1', title: 'Global', selectable: true },
      { id: 'tour-1', title: 'Tour', selectable: true },
    ]);
  });

  it('keeps selected rows when the parent rerenders with the same row ids', () => {
    const data = [
      { id: 'global-1', title: 'Global' },
      { id: 'tour-1', title: 'Tour' },
    ];

    const { rerender } = render(
      <StudioDataTable
        ariaLabel="Ausweichtermine"
        sorting={disabledSorting}
        labels={tableLabels}
        data={data}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.title }]}
        emptyState={<p>Keine Daten</p>}
      />
    );

    const globalCheckbox = screen.getByLabelText(
      'Ausweichtermine global-1 auswählen'
    ) as HTMLInputElement;
    fireEvent.click(globalCheckbox);
    expect(globalCheckbox.checked).toBe(true);

    rerender(
      <StudioDataTable
        ariaLabel="Ausweichtermine"
        sorting={disabledSorting}
        labels={tableLabels}
        data={[...data]}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.title }]}
        emptyState={<p>Keine Daten</p>}
      />
    );

    expect(
      (screen.getByLabelText('Ausweichtermine global-1 auswählen') as HTMLInputElement).checked
    ).toBe(true);
  });

  it('prunes selected rows when an unchanged row id becomes non-selectable', () => {
    const data = [
      { id: 'global-1', title: 'Global', selectable: true },
      { id: 'tour-1', title: 'Tour', selectable: true },
    ];

    const { rerender } = render(
      <StudioDataTable
        ariaLabel="Ausweichtermine"
        sorting={disabledSorting}
        labels={tableLabels}
        data={data}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.title }]}
        emptyState={<p>Keine Daten</p>}
        canSelectRow={(row) => row.selectable}
      />
    );

    const globalCheckbox = screen.getByLabelText(
      'Ausweichtermine global-1 auswählen'
    ) as HTMLInputElement;
    fireEvent.click(globalCheckbox);
    expect(globalCheckbox.checked).toBe(true);

    rerender(
      <StudioDataTable
        ariaLabel="Ausweichtermine"
        sorting={disabledSorting}
        labels={tableLabels}
        data={[
          { id: 'global-1', title: 'Global', selectable: false },
          { id: 'tour-1', title: 'Tour', selectable: true },
        ]}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.title }]}
        emptyState={<p>Keine Daten</p>}
        canSelectRow={(row) => row.selectable}
      />
    );

    const updatedGlobalCheckbox = screen.getByLabelText(
      'Ausweichtermine global-1 auswählen'
    ) as HTMLInputElement;
    expect(updatedGlobalCheckbox.checked).toBe(false);
    expect(updatedGlobalCheckbox.disabled).toBe(true);
  });

  it('renders table sorting, row actions, toolbar content and clearable bulk actions', () => {
    const onBulk = vi.fn();
    const data = [
      { id: 'a', title: 'Alpha', priority: 2 },
      { id: 'b', title: 'Beta', priority: 1 },
    ];

    render(
      <StudioDataTable
        ariaLabel="News"
        sorting={clientSorting}
        labels={tableLabels}
        caption="News-Tabelle"
        data={data}
        getRowId={(row) => row.id}
        columns={[
          {
            id: 'title',
            header: 'Titel',
            mobileLabel: 'Mobiler Titel',
            mobileClassName: 'mobile-title',
            className: 'title-cell',
            headerClassName: 'title-header',
            cell: (row) => row.title,
            sortable: true,
            sortLabel: 'Titel',
            sortValue: (row) => row.priority,
          },
          { id: 'priority', header: 'Priorität', cell: (row) => row.priority },
        ]}
        emptyState={<p>Keine Daten</p>}
        toolbarStart={<span>Start</span>}
        toolbarCenter={<span>Mitte</span>}
        toolbarEnd={<span>Ende</span>}
        footer={<span>Seitenfuß</span>}
        rowActions={(row) => <Button>Öffnen {row.title}</Button>}
        bulkActions={[
          {
            id: 'custom',
            label: 'Custom',
            render: <button type="button">Sonderaktion</button>,
            onClick: vi.fn(),
          },
          {
            id: 'archive',
            label: 'Archivieren',
            onClick: ({ selectedRows, clearSelection }) => {
              onBulk(selectedRows);
              clearSelection();
            },
          },
        ]}
      />
    );

    expect(screen.getByText('Start')).toBeTruthy();
    expect(screen.getByText('Mitte')).toBeTruthy();
    expect(screen.getByText('Ende')).toBeTruthy();
    expect(screen.getByText('Seitenfuß')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sonderaktion' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Archivieren' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getAllByRole('button', { name: 'Öffnen Alpha' })).toHaveLength(2);
    expect(screen.getAllByText('Mobiler Titel')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /Titel/ }));
    const titleHeader = screen.getByRole('columnheader', { name: /Titel/ });
    expect(titleHeader.getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(screen.getByRole('button', { name: /Titel/ }));
    expect(titleHeader.getAttribute('aria-sort')).toBe('ascending');

    fireEvent.click(screen.getByLabelText('Alle News auswählen'));
    fireEvent.click(screen.getByRole('button', { name: 'Archivieren' }));
    expect(onBulk).toHaveBeenCalledWith(data);
    expect(screen.getByRole('button', { name: 'Archivieren' }).hasAttribute('disabled')).toBe(true);
    const table = screen.getByRole('table', { name: 'News' });
    const footer = screen.getByText('Seitenfuß');
    expect(Boolean(table.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(
      true
    );
  });

  it('keeps client sorting limited to one active field after a modified click', () => {
    render(
      <StudioDataTable
        ariaLabel="News"
        sorting={clientSorting}
        labels={tableLabels}
        data={[
          { id: 'a', title: 'Alpha', priority: 2 },
          { id: 'b', title: 'Beta', priority: 1 },
        ]}
        getRowId={(row) => row.id}
        columns={[
          {
            id: 'title',
            header: 'Titel',
            cell: (row) => row.title,
            sortable: true,
            sortLabel: 'Titel',
            sortValue: (row) => row.title,
          },
          {
            id: 'priority',
            header: 'Priorität',
            cell: (row) => row.priority,
            sortable: true,
            sortLabel: 'Priorität',
            sortValue: (row) => row.priority,
          },
        ]}
        emptyState={<p>Keine Daten</p>}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Titel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Priorität' }), { shiftKey: true });

    expect(screen.getByRole('columnheader', { name: 'Titel' }).getAttribute('aria-sort')).toBe(
      'none'
    );
    expect(
      screen.getByRole('columnheader', { name: 'Priorität' }).getAttribute('aria-sort')
    ).not.toBe('none');
  });

  it('enables client sorting when the sorting mode changes after mount', () => {
    const data = [
      { id: 'b', title: 'Beta' },
      { id: 'a', title: 'Alpha' },
    ];
    const baseProps = {
      ariaLabel: 'News',
      labels: tableLabels,
      data,
      getRowId: (row: (typeof data)[number]) => row.id,
      emptyState: <p>Keine Daten</p>,
      selectionMode: 'none' as const,
    };
    const { container, rerender } = render(
      <StudioDataTable
        {...baseProps}
        sorting={disabledSorting}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.title }]}
      />
    );

    rerender(
      <StudioDataTable
        {...baseProps}
        sorting={clientSorting}
        columns={[
          {
            id: 'title',
            header: 'Titel',
            cell: (row) => row.title,
            sortable: true,
            sortLabel: 'Titel',
            sortValue: (row) => row.title,
          },
        ]}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Titel' }));

    expect([...container.querySelectorAll('tbody tr')].map((row) => row.textContent)).toEqual([
      expect.stringContaining('Alpha'),
      expect.stringContaining('Beta'),
    ]);
  });

  it('keeps externally sorted rows in server order and emits one non-empty sort field', () => {
    const onChange = vi.fn();
    const { container } = render(
      <StudioDataTable
        ariaLabel="News"
        sorting={{
          mode: 'external',
          labels: sortingLabels,
          state: [{ id: 'title', desc: false }],
          onChange,
        }}
        labels={tableLabels}
        data={[
          { id: 'b', title: 'Beta' },
          { id: 'a', title: 'Alpha' },
        ]}
        getRowId={(row) => row.id}
        columns={[
          {
            id: 'title',
            header: 'Titel',
            cell: (row) => row.title,
            sortable: true,
            sortLabel: 'Titel',
            sortValue: (row) => row.title,
          },
        ]}
        emptyState={<p>Keine Daten</p>}
      />
    );

    expect([...container.querySelectorAll('tbody tr')].map((row) => row.textContent)).toEqual([
      expect.stringContaining('Beta'),
      expect.stringContaining('Alpha'),
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Titel' }));
    expect(onChange).toHaveBeenCalledWith([{ id: 'title', desc: true }]);
  });

  it('keeps the toolbar focused and reobserves its container across empty table states', () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    const observedNodes: Element[] = [];
    const disconnect = vi.fn();

    globalThis.ResizeObserver = class {
      constructor(private readonly callback: ResizeObserverCallback) {}

      observe(node: Element) {
        observedNodes.push(node);
        this.callback(
          [
            { contentRect: { width: observedNodes.length === 1 ? 900 : 320 } as DOMRectReadOnly },
          ] as ResizeObserverEntry[],
          this as ResizeObserver
        );
      }

      unobserve = vi.fn();
      disconnect = disconnect;
    } as typeof ResizeObserver;

    const columns = [
      { id: 'title', header: 'Titel', cell: (row: { id: string; title: string }) => row.title },
    ];
    const renderTable = (data: readonly { id: string; title: string }[]) => (
      <StudioDataTable
        ariaLabel="News"
        sorting={disabledSorting}
        labels={tableLabels}
        data={data}
        getRowId={(row) => row.id}
        columns={columns}
        emptyState={<p>Keine Daten</p>}
        toolbarStart={<input aria-label="Suchen" />}
      />
    );

    try {
      const { container, rerender } = render(renderTable([{ id: 'a', title: 'Alpha' }]));
      const search = screen.getByRole('textbox', { name: 'Suchen' });
      search.focus();

      rerender(renderTable([]));
      expect(screen.getByRole('textbox', { name: 'Suchen' })).toBe(search);
      expect(document.activeElement).toBe(search);
      expect(disconnect).toHaveBeenCalledTimes(1);

      rerender(renderTable([{ id: 'b', title: 'Beta' }]));
      expect(screen.getByRole('textbox', { name: 'Suchen' })).toBe(search);
      expect(document.activeElement).toBe(search);
      expect(observedNodes).toHaveLength(2);
      expect(observedNodes[1]).toBe(observedNodes[0]);
      expect(container.querySelector('[data-layout]')?.getAttribute('data-layout')).toBe('compact');
    } finally {
      globalThis.ResizeObserver = originalResizeObserver;
    }
  });

  it('renders external sorting controls in compact mode and forwards their changes', () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    const onChange = vi.fn();

    globalThis.ResizeObserver = class {
      constructor(private readonly callback: ResizeObserverCallback) {}

      observe() {
        this.callback(
          [{ contentRect: { width: 320 } as DOMRectReadOnly }] as ResizeObserverEntry[],
          this as ResizeObserver
        );
      }

      unobserve = vi.fn();
      disconnect = vi.fn();
    } as typeof ResizeObserver;

    try {
      render(
        <StudioDataTable
          ariaLabel="News"
          sorting={{
            mode: 'external',
            labels: sortingLabels,
            state: [{ id: 'title', desc: false }],
            onChange,
          }}
          labels={tableLabels}
          data={[{ id: 'a', title: 'Alpha', priority: 1 }]}
          getRowId={(row) => row.id}
          columns={[
            {
              id: 'title',
              header: 'Titel',
              cell: (row) => row.title,
              sortable: true,
              sortLabel: 'Titel',
              sortValue: (row) => row.title,
            },
            {
              id: 'priority',
              header: 'Priorität',
              cell: (row) => row.priority,
              sortable: true,
              sortLabel: 'Priorität',
              sortValue: (row) => row.priority,
            },
          ]}
          emptyState={<p>Keine Daten</p>}
        />
      );

      fireEvent.change(screen.getByLabelText('Sortierfeld'), { target: { value: 'priority' } });
      expect(onChange).toHaveBeenCalledWith([{ id: 'priority', desc: false }]);

      fireEvent.click(screen.getByRole('button', { name: 'Sortierrichtung: Aufsteigend' }));
      expect(onChange).toHaveBeenCalledWith([{ id: 'title', desc: true }]);
    } finally {
      globalThis.ResizeObserver = originalResizeObserver;
    }
  });

  it('rejects contradictory and invalid sorting configurations', () => {
    const baseProps = {
      ariaLabel: 'News',
      labels: tableLabels,
      data: [{ id: 'a', title: 'Alpha' }],
      getRowId: (row: { id: string; title: string }) => row.id,
      emptyState: <p>Keine Daten</p>,
    };
    const sortableColumns = [
      {
        id: 'title',
        header: 'Titel',
        cell: (row: { title: string }) => row.title,
        sortable: true as const,
        sortLabel: 'Titel',
        sortValue: (row: { title: string }) => row.title,
      },
    ];

    expect(() =>
      render(<StudioDataTable {...baseProps} columns={sortableColumns} sorting={disabledSorting} />)
    ).toThrow('studio_data_table_disabled_sorting_has_sortable_columns');
    expect(() =>
      render(
        <StudioDataTable
          {...baseProps}
          columns={sortableColumns}
          sorting={{
            mode: 'external',
            labels: sortingLabels,
            state: [],
            onChange: vi.fn(),
          }}
        />
      )
    ).toThrow('studio_data_table_external_sorting_requires_one_supported_field');
  });

  it('keeps desktop table rows height-stable on hover', () => {
    render(
      <StudioDataTable
        ariaLabel="News"
        sorting={disabledSorting}
        labels={tableLabels}
        data={[{ id: 'a', title: 'Alpha' }]}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.title }]}
        emptyState={<p>Keine Daten</p>}
        selectionMode="none"
      />
    );

    const bodyRow = screen.getByRole('cell', { name: 'Alpha' }).closest('tr');
    expect(bodyRow).toBeTruthy();
    expect(bodyRow?.className).not.toContain('animate-row-hover');
    expect(bodyRow?.className).toContain('transition-colors');
  });

  it('renders table loading, empty and no-selection variants', () => {
    const { rerender } = render(
      <StudioDataTable
        ariaLabel="News"
        sorting={disabledSorting}
        labels={tableLabels}
        data={[]}
        getRowId={(row: { id: string }) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row: { id: string }) => row.id }]}
        emptyState={<p>Keine Daten</p>}
        isLoading
      />
    );

    expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite');
    expect(screen.getByText('Lädt.')).toBeTruthy();

    rerender(
      <StudioDataTable
        ariaLabel="News"
        sorting={disabledSorting}
        labels={tableLabels}
        data={[]}
        getRowId={(row: { id: string }) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row: { id: string }) => row.id }]}
        emptyState={<p>Keine Daten</p>}
      />
    );

    expect(screen.getByText('Keine Daten')).toBeTruthy();

    rerender(
      <StudioDataTable
        ariaLabel="News"
        sorting={disabledSorting}
        labels={tableLabels}
        data={[]}
        getRowId={(row: { id: string }) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row: { id: string }) => row.id }]}
        emptyState={<p>Keine Daten</p>}
        toolbarEnd={<Button>Neu anlegen</Button>}
      />
    );

    expect(screen.getByRole('button', { name: 'Neu anlegen' })).toBeTruthy();

    rerender(
      <StudioDataTable
        ariaLabel="News"
        sorting={disabledSorting}
        labels={tableLabels}
        data={[{ id: 'a' }]}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.id }]}
        emptyState={<p>Keine Daten</p>}
        selectionMode="none"
      />
    );

    expect(screen.queryByLabelText('News a auswählen')).toBeNull();
    expect(screen.getAllByText('a')).toHaveLength(2);
  });

  it('replaces the whole table with the loading state unless the toolbar is kept', () => {
    render(
      <StudioDataTable
        ariaLabel="News"
        sorting={disabledSorting}
        labels={tableLabels}
        data={[{ id: 'a' }]}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.id }]}
        emptyState={<p>Keine Daten</p>}
        toolbarStart={<Input aria-label="Suche" />}
        footer={<p>Seite 1</p>}
        isLoading
      />
    );

    expect(screen.getByRole('status').textContent).toBe('Lädt.');
    expect(screen.getByRole('status').parentElement?.getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByRole('textbox', { name: 'Suche' })).toBeNull();
    expect(screen.queryByText('Seite 1')).toBeNull();
  });

  it('keeps toolbar controls, focus and selection while rows reload when requested', () => {
    const rows = [{ id: 'a' }, { id: 'b' }];
    const renderTable = (isLoading: boolean) => (
      <StudioDataTable
        ariaLabel="News"
        sorting={disabledSorting}
        labels={tableLabels}
        data={rows}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.id }]}
        emptyState={<p>Keine Daten</p>}
        bulkActions={[{ id: 'archive', label: 'Archivieren', onClick: vi.fn() }]}
        toolbarStart={<Input aria-label="Suche" />}
        footer={<p>Seite 1</p>}
        isLoading={isLoading}
        keepToolbarWhileLoading
      />
    );
    const { container, rerender } = render(renderTable(false));
    const status = container.querySelector('[aria-live="polite"]');
    const search = screen.getByRole<HTMLInputElement>('textbox', { name: 'Suche' });
    fireEvent.click(screen.getByLabelText('News a auswählen'));
    search.focus();
    fireEvent.change(search, { target: { value: 'Ma' } });

    expect(status?.textContent).toBe('');
    expect(screen.queryByRole('status')).toBeNull();

    rerender(renderTable(true));

    expect(screen.getByRole('textbox', { name: 'Suche' })).toBe(search);
    expect(document.activeElement).toBe(search);
    expect(search.value).toBe('Ma');
    expect(screen.getByRole('status')).toBe(status);
    expect(status?.textContent).toBe('Lädt.');
    const busyResultArea = container.querySelector('[aria-busy="true"]');
    expect(busyResultArea).not.toBeNull();
    expect(busyResultArea?.contains(search)).toBe(false);
    expect(busyResultArea?.contains(status)).toBe(false);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Archivieren' }).disabled).toBe(
      true
    );
    expect(screen.getByText('Seite 1')).toBeTruthy();

    rerender(renderTable(false));

    expect(document.activeElement).toBe(search);
    expect(status?.textContent).toBe('');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('table', { name: 'News' })).toBeTruthy();
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('News a auswählen').checked).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Archivieren' }).disabled).toBe(
      false
    );
  });

  it('makes custom-rendered bulk actions inert while rows reload with a kept toolbar', () => {
    const renderTable = (isLoading: boolean) => (
      <StudioDataTable
        ariaLabel="News"
        sorting={disabledSorting}
        labels={tableLabels}
        data={[{ id: 'a' }]}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.id }]}
        emptyState={<p>Keine Daten</p>}
        bulkActions={[
          {
            id: 'custom',
            label: 'Custom',
            render: <button type="button">Sonderaktion</button>,
            onClick: vi.fn(),
          },
        ]}
        isLoading={isLoading}
        keepToolbarWhileLoading
      />
    );
    const { rerender } = render(renderTable(false));
    fireEvent.click(screen.getByLabelText('News a auswählen'));
    const customAction = screen.getByRole('button', { name: 'Sonderaktion' });

    expect(customAction.closest('[inert]')).toBeNull();

    rerender(renderTable(true));

    // Same node (not remounted), but no longer operable while the selection's rows are hidden.
    expect(screen.getByText('Sonderaktion')).toBe(customAction);
    expect(customAction.closest('[inert]')).not.toBeNull();

    rerender(renderTable(false));

    expect(screen.getByRole('button', { name: 'Sonderaktion' })).toBe(customAction);
    expect(customAction.closest('[inert]')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('News a auswählen').checked).toBe(true);
  });

  it('sorts strings with a fixed locale and a deterministic tie-breaker', () => {
    const localeCompareSpy = vi
      .spyOn(String.prototype, 'localeCompare')
      .mockImplementation(function mockLocaleCompare(
        this: string,
        _other: string,
        _locales?: string | readonly string[],
        _options?: Intl.CollatorOptions
      ) {
        return 0;
      });

    try {
      expect(compareAlphabetically('a', 'b')).toBeLessThan(0);
      expect(localeCompareSpy).toHaveBeenCalledWith('b', 'de');
    } finally {
      localeCompareSpy.mockRestore();
    }
  });

  it('keeps a bulk action enabled without selection when disabled is explicitly false', () => {
    const onBulk = vi.fn();

    render(
      <StudioDataTable
        ariaLabel="News"
        sorting={disabledSorting}
        labels={tableLabels}
        data={[{ id: 'a', title: 'Alpha' }]}
        getRowId={(row) => row.id}
        columns={[{ id: 'title', header: 'Titel', cell: (row) => row.title }]}
        emptyState={<p>Keine Daten</p>}
        bulkActions={[
          {
            id: 'import',
            label: 'Importieren',
            disabled: false,
            onClick: ({ selectedRows }) => onBulk(selectedRows),
          },
        ]}
      />
    );

    const importButton = screen.getByRole('button', { name: 'Importieren' });
    expect(importButton.hasAttribute('disabled')).toBe(false);

    fireEvent.click(importButton);
    expect(onBulk).toHaveBeenCalledWith([]);
  });

  it('renders the compact card layout and handles mobile row selection', () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    const disconnect = vi.fn();

    globalThis.ResizeObserver = class {
      constructor(private readonly callback: ResizeObserverCallback) {}

      observe() {
        this.callback(
          [{ contentRect: { width: 320 } as DOMRectReadOnly }] as ResizeObserverEntry[],
          this as ResizeObserver
        );
      }

      unobserve = vi.fn();

      disconnect = disconnect;
    } as typeof ResizeObserver;

    try {
      const { unmount } = render(
        <StudioDataTable
          ariaLabel="News"
          sorting={disabledSorting}
          labels={tableLabels}
          data={[{ id: 'a', title: 'Alpha' }]}
          getRowId={(row) => row.id}
          columns={[{ id: 'title', header: 'Titel', cell: (row) => row.title }]}
          emptyState={<p>Keine Daten</p>}
        />
      );

      fireEvent.click(screen.getByLabelText('News a in Kartenansicht auswählen'));
      expect(
        (screen.getByLabelText('News a in Kartenansicht auswählen') as HTMLInputElement).checked
      ).toBe(true);
      unmount();
    } finally {
      globalThis.ResizeObserver = originalResizeObserver;
    }

    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('disables non-selectable rows in the compact card layout', () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    const disconnect = vi.fn();

    globalThis.ResizeObserver = class {
      constructor(private readonly callback: ResizeObserverCallback) {}

      observe() {
        this.callback(
          [{ contentRect: { width: 320 } as DOMRectReadOnly }] as ResizeObserverEntry[],
          this as ResizeObserver
        );
      }

      unobserve = vi.fn();

      disconnect = disconnect;
    } as typeof ResizeObserver;

    try {
      const { unmount } = render(
        <StudioDataTable
          ariaLabel="Ausweichtermine"
          sorting={disabledSorting}
          labels={tableLabels}
          data={[
            { id: 'holiday-1', title: 'Feiertag', selectable: false },
            { id: 'tour-1', title: 'Tour', selectable: true },
          ]}
          getRowId={(row) => row.id}
          columns={[{ id: 'title', header: 'Titel', cell: (row) => row.title }]}
          emptyState={<p>Keine Daten</p>}
          canSelectRow={(row) => row.selectable}
        />
      );

      expect(
        (
          screen.getByLabelText(
            'Ausweichtermine holiday-1 in Kartenansicht auswählen'
          ) as HTMLInputElement
        ).disabled
      ).toBe(true);
      expect(
        (
          screen.getByLabelText(
            'Ausweichtermine tour-1 in Kartenansicht auswählen'
          ) as HTMLInputElement
        ).disabled
      ).toBe(false);
      unmount();
    } finally {
      globalThis.ResizeObserver = originalResizeObserver;
    }

    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('renders base controls', () => {
    render(
      <>
        <Alert>
          <AlertDescription>Hinweis</AlertDescription>
        </Alert>
        <Badge>Aktiv</Badge>
        <Select aria-label="Status" defaultValue="draft">
          <option value="draft">Entwurf</option>
        </Select>
      </>
    );

    expect(screen.getByText('Hinweis')).toBeTruthy();
    expect(screen.getByText('Aktiv')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeTruthy();
  });

  it('searches a longer native select while preserving form values, refs and change events', () => {
    const ref = { current: null as HTMLSelectElement | null };
    const onChange = vi.fn();
    render(
      <StudioSelectLabelsProvider
        value={{ empty: 'Keine Treffer', options: 'Optionen', search: 'Optionen suchen' }}
      >
        <form aria-label="Adresse">
          <label htmlFor="street">Straße</label>
          <Select id="street" name="street" ref={ref} required defaultValue="" onChange={onChange}>
            <option value="">Bitte wählen</option>
            <optgroup label="Perleberg">
              {['Bäckerstraße', 'Markt', 'Mühlenstraße', 'Schulstraße', 'Wallstraße'].map(
                (street) => (
                  <option key={street} value={street}>
                    {street}
                  </option>
                )
              )}
            </optgroup>
            <optgroup label="Nicht verfügbar" disabled>
              <option value="hidden-street">Verborgene Straße</option>
            </optgroup>
          </Select>
        </form>
      </StudioSelectLabelsProvider>
    );

    const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Straße' });
    expect(select).toBe(ref.current);
    expect(select.validity.valueMissing).toBe(true);
    fireEvent.keyDown(select, { key: 'ArrowDown' });

    const search = screen.getByRole('combobox', { name: 'Optionen suchen' });
    const options = within(screen.getByRole('listbox', { name: 'Straße' }));
    expect(
      options.getByRole<HTMLButtonElement>('option', { name: /Verborgene Straße/ }).disabled
    ).toBe(true);
    fireEvent.change(search, { target: { value: 'mühlen' } });
    expect(options.getAllByRole('option')).toEqual([
      options.getByRole('option', { name: /Mühlenstraße/ }),
    ]);
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(select.value).toBe('Mühlenstraße');
    expect(document.activeElement).toBe(select);
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Adresse' });
    expect(new FormData(form).get('street')).toBe('Mühlenstraße');
    form.reset();
    expect(select.value).toBe('');
  });

  it('forwards checkbox refs to callback and object refs', () => {
    const callbackRef = vi.fn();
    const objectRef = { current: null as HTMLInputElement | null };

    render(
      <>
        <Checkbox aria-label="Callback-Checkbox" ref={callbackRef} />
        <Checkbox aria-label="Objekt-Checkbox" ref={objectRef} indeterminate />
      </>
    );

    expect(callbackRef).toHaveBeenCalledWith(
      screen.getByRole('checkbox', { name: 'Callback-Checkbox' })
    );
    expect(objectRef.current).toBe(screen.getByRole('checkbox', { name: 'Objekt-Checkbox' }));
    expect(objectRef.current?.indeterminate).toBe(true);
  });

  it('renders dialog wrappers', () => {
    render(
      <>
        <Dialog open>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Dialogtitel</DialogTitle>
              <DialogDescription>Dialogbeschreibung</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button>Schließen</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <AlertDialog open>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Bestätigen</AlertDialogTitle>
              <AlertDialogDescription>Wirklich ausführen?</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Abbrechen</AlertDialogCancel>
              <AlertDialogAction>OK</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    );

    expect(screen.getByRole('dialog', { hidden: true })).toBeTruthy();
    expect(screen.getByRole('alertdialog', { hidden: true })).toBeTruthy();
    expect(screen.getByText('Dialogtitel')).toBeTruthy();
    expect(screen.getByText('Bestätigen')).toBeTruthy();
  });

  it('returns focus to the element that opened a shared confirm dialog', async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Speichern
          </button>
          <StudioConfirmDialog
            open={open}
            title="Ältere Version"
            description="Wirklich speichern?"
            confirmLabel="Ja"
            cancelLabel="Nein"
            onConfirm={() => setOpen(false)}
            onCancel={() => setOpen(false)}
          />
        </>
      );
    }
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Speichern' });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.click(await screen.findByRole('button', { name: 'Nein' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('renders shared confirm dialogs with embedded custom content', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <StudioConfirmDialog
        open
        title="Reset"
        description="Wirklich ausführen?"
        confirmLabel="Ja"
        cancelLabel="Nein"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        <StudioField id="token" label="Token">
          <Input id="token" defaultValue="RESET" />
        </StudioField>
      </StudioConfirmDialog>
    );

    expect(screen.getByRole('alertdialog', { hidden: true })).toBeTruthy();
    expect(screen.getByLabelText('Token')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ja' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nein' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalled();
  });

  it('keeps destructive dialogs open while pending and renders persistent errors', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = render(
      <StudioDestructiveActionDialog
        open
        title="Schnittstelle löschen?"
        description="Die Schnittstelle wird endgültig entfernt."
        confirmLabel="Endgültig löschen"
        pendingLabel="Wird gelöscht…"
        cancelLabel="Abbrechen"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();

    rerender(
      <StudioDestructiveActionDialog
        open
        pending
        title="Schnittstelle löschen?"
        description="Die Schnittstelle wird endgültig entfernt."
        confirmLabel="Endgültig löschen"
        pendingLabel="Wird gelöscht…"
        cancelLabel="Abbrechen"
        errorMessage="Löschen fehlgeschlagen."
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByRole('alert').textContent).toContain('Löschen fehlgeschlagen.');
    const pendingAction = screen.getByRole('button', { name: 'Wird gelöscht…' });
    expect(pendingAction).toHaveProperty('disabled', true);
    fireEvent.click(pendingAction);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toHaveProperty('disabled', true);
  });

  it('only lets Escape cancel confirmation dialogs while cancellation is allowed', () => {
    const onCancel = vi.fn();
    const renderConfirm = (cancelDisabled: boolean) => (
      <StudioConfirmDialog
        open
        title="Reset"
        description="Wirklich ausführen?"
        confirmLabel="Ja"
        cancelLabel="Nein"
        cancelDisabled={cancelDisabled}
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />
    );
    const { rerender } = render(renderConfirm(true));

    fireEvent.keyDown(screen.getByRole('alertdialog', { name: 'Reset' }), { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();

    rerender(renderConfirm(false));
    fireEvent.keyDown(screen.getByRole('alertdialog', { name: 'Reset' }), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('calls the destructive dialog cancel handler exactly once on cancel and never on confirm', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <StudioDestructiveActionDialog
        open
        title="Schnittstelle löschen?"
        description="Die Schnittstelle wird endgültig entfernt."
        confirmLabel="Endgültig löschen"
        pendingLabel="Wird gelöscht…"
        cancelLabel="Abbrechen"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('ignores Escape on destructive dialogs while the action is pending', () => {
    const onCancel = vi.fn();
    const renderDestructive = (pending: boolean) => (
      <StudioDestructiveActionDialog
        open
        pending={pending}
        title="Schnittstelle löschen?"
        description="Die Schnittstelle wird endgültig entfernt."
        confirmLabel="Endgültig löschen"
        pendingLabel="Wird gelöscht…"
        cancelLabel="Abbrechen"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />
    );
    const { rerender } = render(renderDestructive(true));
    const dialog = screen.getByRole('alertdialog', { name: 'Schnittstelle löschen?' });

    expect(dialog.getAttribute('aria-busy')).toBe('true');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();

    rerender(renderDestructive(false));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('returns focus to the destructive action trigger after cancellation', async () => {
    const Harness = () => {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button type="button" onClick={() => setOpen(true)}>
            Schnittstelle löschen
          </Button>
          <StudioDestructiveActionDialog
            open={open}
            title="Schnittstelle löschen?"
            description="Die Schnittstelle wird endgültig entfernt."
            confirmLabel="Endgültig löschen"
            pendingLabel="Wird gelöscht…"
            cancelLabel="Abbrechen"
            onConfirm={vi.fn()}
            onCancel={() => setOpen(false)}
          />
        </>
      );
    };

    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Schnittstelle löschen' });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole('button', { name: 'Abbrechen' }));

    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('returns focus to a stable fallback when deletion removes the trigger', async () => {
    const Harness = () => {
      const [open, setOpen] = useState(false);
      const [showTrigger, setShowTrigger] = useState(true);
      const fallbackFocusRef = useRef<HTMLElement | null>(null);
      return (
        <section ref={fallbackFocusRef} tabIndex={-1} aria-label="Schnittstellenliste">
          {showTrigger ? (
            <Button type="button" onClick={() => setOpen(true)}>
              Schnittstelle löschen
            </Button>
          ) : null}
          <StudioDestructiveActionDialog
            open={open}
            title="Schnittstelle löschen?"
            description="Die Schnittstelle wird endgültig entfernt."
            confirmLabel="Endgültig löschen"
            pendingLabel="Wird gelöscht…"
            cancelLabel="Abbrechen"
            fallbackFocusRef={fallbackFocusRef}
            onConfirm={() => {
              setShowTrigger(false);
              setOpen(false);
            }}
            onCancel={() => setOpen(false)}
          />
        </section>
      );
    };

    render(<Harness />);
    const fallback = screen.getByRole('region', { name: 'Schnittstellenliste' });
    const trigger = screen.getByRole('button', { name: 'Schnittstelle löschen' });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole('button', { name: 'Endgültig löschen' }));

    await waitFor(() => expect(document.activeElement).toBe(fallback));
  });

  it('keeps destructive confirmation disabled until its domain prerequisite is satisfied', () => {
    const onConfirm = vi.fn();
    const { rerender } = render(
      <StudioDestructiveActionDialog
        open
        confirmDisabled
        title="Datenbestand zurücksetzen?"
        description="Der Datenbestand wird vollständig entfernt."
        confirmLabel="Zurücksetzen"
        pendingLabel="Wird zurückgesetzt…"
        cancelLabel="Abbrechen"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'Zurücksetzen' })).toHaveProperty('disabled', true);

    rerender(
      <StudioDestructiveActionDialog
        open
        title="Datenbestand zurücksetzen?"
        description="Der Datenbestand wird vollständig entfernt."
        confirmLabel="Zurücksetzen"
        pendingLabel="Wird zurückgesetzt…"
        cancelLabel="Abbrechen"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Zurücksetzen' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders persistent action results until explicitly dismissed', () => {
    const onDismiss = vi.fn();
    render(
      <>
        <StudioPersistentActionResult
          kind="success"
          title="Veranstaltung gelöscht"
          description="Die Liste wurde aktualisiert."
          dismissLabel="Schließen"
          onDismiss={onDismiss}
        />
        <StudioPersistentActionResult kind="error" title="Löschen fehlgeschlagen" />
      </>
    );

    expect(screen.getByRole('status').textContent).toContain('Veranstaltung gelöscht');
    expect(screen.getByRole('alert').textContent).toContain('Löschen fehlgeschlagen');
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders technical status panels and generic job summary cards', () => {
    render(
      <>
        <StudioTechnicalStatusPanel
          title="Datenquelle"
          description="Host-Status"
          statusLabel="ok"
          statusTone="success"
          metadata={[
            { id: 'checkedAt', label: 'Geprüft', value: 'Heute' },
            { id: 'secret', label: 'Secret', value: 'Ja' },
          ]}
          actions={<Button>Neu prüfen</Button>}
        />
        <StudioJobSummaryCard
          title="Letzter Job"
          description="Host-Jobstatus"
          statusLabel="running"
          statusTone="warning"
          metadata={[{ id: 'jobId', label: 'Job', value: 'job-1' }]}
          actions={<Button>Öffnen</Button>}
        />
      </>
    );

    expect(screen.getByRole('heading', { name: 'Datenquelle' })).toBeTruthy();
    expect(screen.getByText('Geprüft: Heute')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Neu prüfen' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Letzter Job' })).toBeTruthy();
    expect(screen.getByText('Job: job-1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Öffnen' })).toBeTruthy();
  });

  it('renders optional primitive variants without auxiliary content', () => {
    render(
      <>
        <StudioOverviewPageTemplate
          title="Minimal"
          primaryAction={
            <Button asChild>
              <a href="/new">Neu</a>
            </Button>
          }
        >
          <p>Minimaler Inhalt</p>
        </StudioOverviewPageTemplate>
        <StudioDetailPageTemplate title="Detail minimal">
          <StudioFieldGroup>
            <StudioField id="plain" label="Plain">
              <Input id="plain" />
            </StudioField>
          </StudioFieldGroup>
        </StudioDetailPageTemplate>
        <StudioResourceHeader title="Ressource" media={<span aria-label="Icon">I</span>} />
        <StudioSection>
          <StudioEditSurface>
            <p>Nur Inhalt</p>
          </StudioEditSurface>
        </StudioSection>
        <StudioStateBlock role="alert" />
        <Alert>
          <AlertTitle>Titel</AlertTitle>
          <AlertDescription>Beschreibung</AlertDescription>
        </Alert>
        <Button variant="destructive" size="sm">
          Löschen
        </Button>
      </>
    );

    expect(screen.getByRole('heading', { name: 'Minimal' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Neu' })).toBeTruthy();
    expect(screen.getByLabelText('Plain')).toBeTruthy();
    expect(screen.getByLabelText('Icon')).toBeTruthy();
    expect(screen.getByText('Nur Inhalt')).toBeTruthy();
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Titel' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Löschen' })).toBeTruthy();
  });
});

describe('Radio', () => {
  afterEach(cleanup);
  it('retains native exclusive selection, labels, disabled and form behavior', () => {
    const submit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <form onSubmit={submit}>
        <fieldset>
          <legend>Veröffentlichung</legend>
          <label>
            <Radio name="mode" value="draft" defaultChecked />
            Entwurf
          </label>
          <label>
            <Radio name="mode" value="published" />
            Veröffentlichen
          </label>
          <label>
            <Radio name="mode" value="scheduled" disabled />
            Planen
          </label>
        </fieldset>
      </form>
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Veröffentlichen' }));
    expect((screen.getByRole('radio', { name: 'Entwurf' }) as HTMLInputElement).checked).toBe(
      false
    );
    expect(
      (screen.getByRole('radio', { name: 'Veröffentlichen' }) as HTMLInputElement).checked
    ).toBe(true);
    expect((screen.getByRole('radio', { name: 'Planen' }) as HTMLInputElement).disabled).toBe(true);
    expect(submit).not.toHaveBeenCalled();
  });
});

it('calls exactly one decision callback per confirmation or cancellation', () => {
  const confirm = vi.fn();
  const cancel = vi.fn();
  const props = {
    open: true,
    title: 'Decision',
    description: 'Choose',
    confirmLabel: 'Confirm',
    cancelLabel: 'Cancel',
    onConfirm: confirm,
    onCancel: cancel,
  };
  const view = render(<StudioConfirmDialog {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(cancel).not.toHaveBeenCalled();
  view.unmount();
  render(<StudioConfirmDialog {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(cancel).toHaveBeenCalledTimes(1);
});
