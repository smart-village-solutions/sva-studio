import { StudioEditorLeaveGuardProvider } from '@sva/studio-ui-react';
import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render as testingRender,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishSessionAccessSnapshot, registerPluginTranslationResolver } from '@sva/plugin-sdk';

import {
  createGenericItem,
  deleteGenericItem,
  getGenericItemDetail,
  updateGenericItem,
} from '../src/generic-items.api.js';
import { GenericItemsDetailPage } from '../src/generic-items.detail-page.js';

const navigateMock = vi.fn();
const leaveChecks = new Set<() => boolean>();
const hasUnsavedChanges = () => [...leaveChecks].some((check) => check());
const registerLeaveCheck = (check: () => boolean) => {
  leaveChecks.add(check);
  return () => {
    leaveChecks.delete(check);
  };
};
const render = (element: React.ReactElement) =>
  testingRender(
    <StudioEditorLeaveGuardProvider register={registerLeaveCheck}>
      {element}
    </StudioEditorLeaveGuardProvider>
  );
const detailAccessState = vi.hoisted(() => ({
  access: {} as Readonly<Record<string, boolean>>,
}));

vi.mock('../src/generic-items.api.js', () => ({
  listGenericItemCategories: vi.fn(async () => [{ id: 'cat-1', name: 'Rathaus' }]),
  getGenericItem: vi.fn(async () => ({
    id: 'generic-1',
    title: 'Bestehender Eintrag',
    genericType: 'faq',
    payload: { answer: '42' },
    visible: true,
    categories: [],
    contacts: [],
    webUrls: [],
    addresses: [],
    contentBlocks: [],
    openingHours: [],
    mediaContents: [],
    locations: [],
    dates: [],
    accessibilityInformations: [],
    priceInformations: [],
    contentType: 'generic-items.generic-item',
    status: 'published',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  })),
  getGenericItemDetail: vi.fn(async () => ({
    data: {
      id: 'generic-1',
      title: 'Bestehender Eintrag',
      genericType: 'faq',
      payload: { answer: '42' },
      visible: true,
      categories: [],
      contacts: [],
      webUrls: [],
      addresses: [],
      contentBlocks: [],
      openingHours: [],
      mediaContents: [],
      locations: [],
      dates: [],
      accessibilityInformations: [],
      priceInformations: [],
      contentType: 'generic-items.generic-item',
      status: 'published',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
    deviations: [],
    access: detailAccessState.access,
  })),
  createGenericItem: vi.fn(async () => ({ id: 'created' })),
  updateGenericItem: vi.fn(async () => ({ id: 'generic-1' })),
  deleteGenericItem: vi.fn(async () => undefined),
  GenericItemsApiError: class GenericItemsApiError extends Error {},
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    search,
  }: {
    children: React.ReactNode;
    to: string;
    search?: Record<string, string>;
  }) => (
    <a href={search?.type ? `${to}?type=${encodeURIComponent(search.type)}` : to}>{children}</a>
  ),
  useNavigate: () => navigateMock,
  useLocation: () => ({ state: {} }),
}));

vi.mock('@sva/plugin-sdk', async () => {
  const actual = await vi.importActual<typeof import('@sva/plugin-sdk')>('@sva/plugin-sdk');
  return {
    ...actual,
    listHostMediaAssets: vi.fn(async () => []),
    uploadHostMediaFile: vi.fn(async () => ({
      assetId: 'uploaded-asset',
      uploadSessionId: 'upload-1',
    })),
  };
});

describe('GenericItemsDetailPage', () => {
  beforeEach(() => {
    leaveChecks.clear();
    vi.clearAllMocks();
    detailAccessState.access = {};
    publishSessionAccessSnapshot({
      isResolved: true,
      assignedModules: ['generic-items'],
      permissionActions: [
        'categories.read',
        'generic-items.read',
        'generic-items.create',
        'generic-items.update',
        'generic-items.delete',
      ],
      unscopedPermissionActions: [
        'generic-items.read',
        'generic-items.create',
        'generic-items.update',
        'generic-items.delete',
      ],
      roles: [],
    });
    navigateMock.mockReset();
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true)
    );
    registerPluginTranslationResolver((key) => {
      const map: Record<string, string> = {
        'genericItems.editor.createTitle': 'Generic Item anlegen',
        'genericItems.editor.createDescription': 'Erstellen',
        'genericItems.editor.editTitle': 'Generic Item bearbeiten',
        'genericItems.editor.editDescription': 'Bearbeiten',
        'genericItems.messages.loading': 'Lädt',
        'genericItems.messages.missingContent': 'Fehlt',
        'genericItems.messages.mediaPickerTitle': 'Medium hinzufügen',
        'genericItems.messages.saveError': 'Fehler',
        'genericItems.messages.deleteError': 'Löschen fehlgeschlagen',
        'genericItems.messages.createSuccess': 'Erstellt',
        'genericItems.messages.updateSuccess': 'Aktualisiert',
        'genericItems.actions.back': 'Zurück',
        'genericItems.actions.create': 'Generic Item anlegen',
        'genericItems.actions.update': 'Änderungen speichern',
        'genericItems.actions.delete': 'Löschen',
        'genericItems.actions.deleteConfirm': 'Bestätigen',
        'genericItems.tabs.ariaLabel': 'Detailbereiche',
        'genericItems.tabs.basis.label': 'Basis',
        'genericItems.tabs.basis.title': 'Basis',
        'genericItems.tabs.basis.description': 'Basisbeschreibung',
        'genericItems.tabs.content.label': 'Inhalt',
        'genericItems.tabs.content.title': 'Inhalt',
        'genericItems.tabs.content.description': 'Inhaltsbeschreibung',
        'genericItems.tabs.settings.label': 'Einstellungen',
        'genericItems.tabs.settings.title': 'Einstellungen',
        'genericItems.tabs.settings.description': 'Einstellungsbeschreibung',
        'genericItems.tabs.history.label': 'Historie',
        'genericItems.tabs.history.title': 'Historie',
        'genericItems.tabs.history.description': 'Historienbeschreibung',
        'genericItems.cards.basis.identity.title': 'Identität',
        'genericItems.cards.basis.identity.description': 'Identität Beschreibung',
        'genericItems.cards.basis.meta.title': 'Metadaten',
        'genericItems.cards.basis.meta.description': 'Metadaten Beschreibung',
        'genericItems.cards.content.text.title': 'Text',
        'genericItems.cards.content.text.description': 'Text Beschreibung',
        'genericItems.cards.content.classification.title': 'Klassifikation',
        'genericItems.cards.content.classification.description': 'Klassifikation Beschreibung',
        'genericItems.cards.content.relations.title': 'Relationen',
        'genericItems.cards.content.relations.description': 'Relationen Beschreibung',
        'genericItems.cards.content.linksMedia.title': 'Links & Medien',
        'genericItems.cards.content.linksMedia.description': 'Links & Medien Beschreibung',
        'genericItems.cards.content.schedule.title': 'Planung',
        'genericItems.cards.content.schedule.description': 'Planung Beschreibung',
        'genericItems.cards.settings.payload.title': 'Payload',
        'genericItems.cards.settings.payload.description': 'Payload Beschreibung',
        'genericItems.cards.settings.secondary.title': 'Sekundär',
        'genericItems.cards.settings.secondary.description': 'Sekundär Beschreibung',
        'genericItems.fields.title': 'Titel',
        'genericItems.fields.titleHelp': 'Titelhilfe',
        'genericItems.fields.genericType': 'Generic-Type',
        'genericItems.fields.genericTypeHelp': 'Typhilfe',
        'genericItems.fields.visible': 'Sichtbar',
        'genericItems.fields.visibleHelp': 'Sichtbarkeitshilfe',
        'genericItems.fields.author': 'Autor',
        'genericItems.fields.keywords': 'Schlagwörter',
        'genericItems.fields.keywordsHelp': 'Schlagwort-Hilfe',
        'genericItems.fields.externalId': 'Externe ID',
        'genericItems.fields.publicationDate': 'Publikationsdatum',
        'genericItems.fields.publicationDateHelp': 'Publikationshilfe',
        'genericItems.fields.publishedAt': 'Veröffentlicht am',
        'genericItems.fields.publishedAtHelp': 'Veröffentlichungshilfe',
        'genericItems.fields.categoryName': 'Primärkategorie',
        'genericItems.fields.categories': 'Kategorien',
        'genericItems.fields.categoriesHelp':
          'Wählen Sie bei Bedarf eine oder mehrere bestehende Kategorien aus.',
        'genericItems.fields.categoriesSearch': 'Kategorien suchen',
        'genericItems.fields.categoriesSearchPlaceholder': 'Kategorie suchen oder auswählen',
        'genericItems.fields.contacts': 'Kontakte',
        'genericItems.fields.contactsHelp': 'Kontakthilfe',
        'genericItems.fields.webUrls': 'Web-Links',
        'genericItems.fields.webUrlsHelp': 'Weblink-Hilfe',
        'genericItems.fields.addresses': 'Adressen',
        'genericItems.fields.addressesHelp': 'Adresshilfe',
        'genericItems.fields.addressAddition': 'Adresszusatz',
        'genericItems.fields.addressKind': 'Adressart',
        'genericItems.fields.street': 'Straße',
        'genericItems.fields.zip': 'PLZ',
        'genericItems.fields.city': 'Ort',
        'genericItems.fields.latitude': 'Breitengrad',
        'genericItems.fields.longitude': 'Längengrad',
        'genericItems.fields.contentBlocks': 'Content-Blocks',
        'genericItems.fields.contentBlocksHelp': 'Blockhilfe',
        'genericItems.fields.openingHours': 'Öffnungszeiten',
        'genericItems.fields.openingHoursHelp': 'Öffnungszeit-Hilfe',
        'genericItems.fields.mediaContents': 'Medien',
        'genericItems.fields.mediaCaption': 'Bildunterschrift',
        'genericItems.fields.mediaCopyright': 'Copyright',
        'genericItems.fields.mediaContentType': 'Medientyp',
        'genericItems.fields.imageSearch': 'Bildsuche',
        'genericItems.fields.locations': 'Orte',
        'genericItems.fields.locationsHelp': 'Orte-Hilfe',
        'genericItems.fields.locationName': 'Ortsname',
        'genericItems.fields.department': 'Bereich',
        'genericItems.fields.district': 'Bezirk',
        'genericItems.fields.regionName': 'Region',
        'genericItems.fields.state': 'Bundesland/Land',
        'genericItems.fields.dates': 'Termine',
        'genericItems.fields.datesHelp': 'Terminhilfe',
        'genericItems.fields.dateStart': 'Start',
        'genericItems.fields.dateEnd': 'Ende',
        'genericItems.fields.timeStart': 'Beginn',
        'genericItems.fields.timeEnd': 'Ende Uhrzeit',
        'genericItems.fields.dateFrom': 'Datum von',
        'genericItems.fields.dateTo': 'Datum bis',
        'genericItems.fields.timeFrom': 'Uhrzeit von',
        'genericItems.fields.timeTo': 'Uhrzeit bis',
        'genericItems.fields.weekday': 'Wochentag',
        'genericItems.fields.timeDescription': 'Zeitbeschreibung',
        'genericItems.fields.useOnlyTimeDescription': 'Nur Zeitbeschreibung verwenden',
        'genericItems.fields.description': 'Beschreibung',
        'genericItems.fields.open': 'Geöffnet',
        'genericItems.fields.accessibilityInformations': 'Barrierefreiheit',
        'genericItems.fields.accessibilityInformationsHelp': 'Barrierefreiheits-Hilfe',
        'genericItems.fields.accessibilityTypes': 'Barrierefreiheits-Typen',
        'genericItems.fields.accessibilityLinks': 'Weiterführende Links',
        'genericItems.fields.priceInformations': 'Preise',
        'genericItems.fields.priceInformationsHelp': 'Preishilfe',
        'genericItems.fields.priceName': 'Preisname',
        'genericItems.fields.priceAmount': 'Betrag',
        'genericItems.fields.priceCategory': 'Preiskategorie',
        'genericItems.fields.priceDescription': 'Preisbeschreibung',
        'genericItems.fields.groupPrice': 'Gruppenpreis',
        'genericItems.fields.ageFrom': 'Alter von',
        'genericItems.fields.ageTo': 'Alter bis',
        'genericItems.fields.minAdultCount': 'Erwachsene mindestens',
        'genericItems.fields.maxAdultCount': 'Erwachsene höchstens',
        'genericItems.fields.minChildrenCount': 'Kinder mindestens',
        'genericItems.fields.maxChildrenCount': 'Kinder höchstens',
        'genericItems.fields.payload': 'Payload',
        'genericItems.fields.payloadHelp': 'Payload-Hilfe',
        'genericItems.fields.firstName': 'Vorname',
        'genericItems.fields.lastName': 'Nachname',
        'genericItems.fields.email': 'E-Mail',
        'genericItems.fields.phone': 'Telefon',
        'genericItems.fields.url': 'URL',
        'genericItems.fields.urlDescription': 'Linkbeschreibung',
        'genericItems.history.placeholder': 'Später',
        'genericItems.actions.addAddress': 'Adresse hinzufügen',
        'genericItems.actions.addOpeningHour': 'Öffnungszeit hinzufügen',
        'genericItems.actions.addImage': 'Aus Medienbibliothek wählen',
        'genericItems.actions.addLocation': 'Ort hinzufügen',
        'genericItems.actions.addAccessibilityInformation': 'Barrierefreiheit hinzufügen',
        'genericItems.actions.addPriceInformation': 'Preis hinzufügen',
        'genericItems.actions.uploadMedia': 'Bild hochladen',
        'genericItems.actions.uploadingMedia': 'Bild wird hochgeladen',
        'genericItems.actions.addMediaManual': 'Medium manuell ergänzen',
        'genericItems.actions.selectImage': 'Bild auswählen',
        'genericItems.actions.addCategory': 'Kategorie hinzufügen',
        'genericItems.actions.addLink': 'Link hinzufügen',
        'genericItems.actions.addContact': 'Kontakt hinzufügen',
        'genericItems.actions.addDate': 'Termin hinzufügen',
        'genericItems.actions.removeImage': 'Bild entfernen',
        'genericItems.actions.removeCategory': 'Kategorie {{name}} entfernen',
        'genericItems.actions.remove': 'Entfernen',
        'genericItems.content.addressItem': 'Adresse',
        'genericItems.content.blockItem': 'Inhaltsblock',
        'genericItems.content.contactItem': 'Kontakt',
        'genericItems.content.linkItem': 'Link',
        'genericItems.content.openingHourItem': 'Öffnungszeit',
        'genericItems.content.locationItem': 'Ort',
        'genericItems.content.accessibilityInformationItem': 'Barrierefreiheitsangabe',
        'genericItems.content.priceInformationItem': 'Preiseintrag',
        'genericItems.content.dateItem': 'Termin',
        'genericItems.fields.intro': 'Intro',
        'genericItems.fields.body': 'Inhalt',
        'genericItems.actions.addContentBlock': 'Block hinzufügen',
        'genericItems.values.notAvailable': 'Nicht verfügbar',
        'genericItems.values.mediaContentTypes.unspecified': 'Nicht festgelegt',
        'genericItems.values.mediaContentTypes.image': 'Bild',
        'genericItems.values.mediaContentTypes.audio': 'Audio',
        'genericItems.values.mediaContentTypes.video': 'Video',
        'genericItems.values.mediaContentTypes.logo': 'Logo',
        'genericItems.values.mediaContentTypes.attachment': 'Anhang',
        'genericItems.values.weekdays.MO': 'Montag',
        'genericItems.values.weekdays.TU': 'Dienstag',
        'genericItems.values.weekdays.WE': 'Mittwoch',
        'genericItems.values.weekdays.TH': 'Donnerstag',
        'genericItems.values.weekdays.FR': 'Freitag',
        'genericItems.values.weekdays.SA': 'Samstag',
        'genericItems.values.weekdays.SU': 'Sonntag',
        'genericItems.richText.blockType': 'Textformat',
        'genericItems.richText.paragraph': 'Absatz',
        'genericItems.richText.heading2': 'Überschrift 2',
        'genericItems.richText.heading3': 'Überschrift 3',
        'genericItems.richText.blockquote': 'Zitat',
        'genericItems.richText.bulletList': 'Aufzählung',
        'genericItems.richText.orderedList': 'Nummerierung',
        'genericItems.richText.bold': 'Fett',
        'genericItems.richText.italic': 'Kursiv',
        'genericItems.richText.undo': 'Zurück',
        'genericItems.richText.redo': 'Vorwärts',
        'genericItems.richText.applyLink': 'Link setzen',
        'genericItems.richText.linkInput': 'Link-URL',
        'genericItems.messages.imagePickerEmpty': 'Keine passenden Bilder gefunden.',
        'genericItems.messages.categoryOptionsLoading': 'Kategorien werden geladen.',
        'genericItems.messages.categoryOptionsLoadError':
          'Kategorien konnten nicht geladen werden.',
        'genericItems.messages.mediaUploadInitializing': 'Upload wird vorbereitet.',
        'genericItems.messages.mediaUploadUploading': 'Bild wird hochgeladen.',
        'genericItems.messages.mediaUploadFinalizing': 'Bild wird eingebunden.',
        'genericItems.messages.mediaUploadSuccess': 'Bild wurde hinzugefügt.',
        'genericItems.messages.mediaUploadError': 'Bild konnte nicht hochgeladen werden.',
        'genericItems.messages.mediaUploadUnsupportedType':
          'Dieser Dateityp wird nicht unterstützt.',
        'genericItems.messages.mediaUploadUnavailableUrl':
          'Dieses Medium hat keine öffentliche URL.',
        'genericItems.validation.categories':
          'Kategorien benötigen einen Namen mit maximal 128 Zeichen.',
        'genericItems.validation.priceInformations': 'Preisangaben müssen valide Zahlen enthalten.',
        'genericItems.validation.webUrls': 'URLs müssen mit https:// beginnen.',
      };
      return map[key] ?? key;
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('leave guard returns to clean after adding and removing the initial medium', async () => {
    render(<GenericItemsDetailPage mode="create" />);
    await screen.findByLabelText('Titel');
    expect(hasUnsavedChanges()).toBe(false);
    fireEvent.click(document.getElementById('content-media-add')!);
    await waitFor(() => expect(hasUnsavedChanges()).toBe(true));
    fireEvent.click(
      document.querySelector<HTMLButtonElement>('button[id^="content-media-"][id$="-remove"]')!
    );
    await waitFor(() => expect(hasUnsavedChanges()).toBe(false));
  });

  it('leave guard keeps failed creates protected', async () => {
    vi.mocked(createGenericItem).mockRejectedValueOnce(new Error('network timeout'));
    render(<GenericItemsDetailPage mode="create" />);
    fireEvent.change(await screen.findByLabelText('Titel'), { target: { value: 'Unsaved draft' } });
    fireEvent.change(screen.getByLabelText('Generic-Type'), { target: { value: 'custom' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generic Item anlegen' }));
    await waitFor(() => expect(createGenericItem).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText('Fehler')).toBeTruthy());
    expect(hasUnsavedChanges()).toBe(true);
    expect((screen.getByLabelText('Titel') as HTMLInputElement).value).toBe('Unsaved draft');
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('leave guard preserves changes made during create and prevents a second create', async () => {
    let finishSave!: (value: unknown) => void;
    vi.mocked(createGenericItem).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishSave = resolve as typeof finishSave;
        })
    );
    navigateMock.mockImplementation(async () => {
      expect(hasUnsavedChanges()).toBe(true);
      throw new Error('navigation failed');
    });
    render(<GenericItemsDetailPage mode="create" />);
    fireEvent.change(await screen.findByLabelText('Titel'), { target: { value: 'Before save' } });
    fireEvent.change(screen.getByLabelText('Generic-Type'), { target: { value: 'custom' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generic Item anlegen' }));
    await waitFor(() => expect(createGenericItem).toHaveBeenCalledTimes(1));
    expect(hasUnsavedChanges()).toBe(true);
    fireEvent.change(screen.getByLabelText('Titel'), { target: { value: 'After save started' } });
    finishSave({ id: 'generic-created', title: 'Before save', name: 'Before save' });
    await waitFor(() => expect(navigateMock).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByText('genericItems.messages.createdNavigationError')).toBeTruthy()
    );
    expect(hasUnsavedChanges()).toBe(true);
    expect((screen.getByLabelText('Titel') as HTMLInputElement).value).toBe('After save started');
    expect(
      screen.getByRole('link', { name: 'genericItems.actions.openSavedContent' })
    ).toBeTruthy();
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    await waitFor(() => expect(createGenericItem).toHaveBeenCalledTimes(1));
  });

  it('creates a generic item', async () => {
    navigateMock.mockImplementation(async () => {
      expect(hasUnsavedChanges()).toBe(false);
    });
    render(<GenericItemsDetailPage mode="create" />);

    expect(hasUnsavedChanges()).toBe(false);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(document.querySelectorAll('form')).toHaveLength(1);
    const typeInput = screen.getByLabelText('Generic-Type');
    const titleInput = screen.getByLabelText('Titel');
    expect(
      typeInput.compareDocumentPosition(titleInput) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(screen.getByLabelText('Payload').closest('details')?.open).toBe(false);

    expect(screen.getByRole('link', { name: 'Zurück' }).getAttribute('href')).toBe(
      '/admin/content?type=generic-items.generic-item'
    );

    fireEvent.change(screen.getByLabelText('Titel'), { target: { value: 'Freier Eintrag' } });
    fireEvent.change(screen.getByLabelText('Generic-Type'), { target: { value: 'faq' } });
    expect(hasUnsavedChanges()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Generic Item anlegen' }));

    await waitFor(() => {
      expect(createGenericItem).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Freier Eintrag', genericType: 'faq', visible: false }),
        'user'
      );
    });

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          to: '/admin/generic-items/$id',
          params: { id: 'created' },
          state: expect.any(Function),
        })
      );
    });
  });

  it('opens technical details before focusing invalid JSON and keeps entered values', async () => {
    render(<GenericItemsDetailPage mode="create" />);
    fireEvent.change(screen.getByLabelText('Titel'), { target: { value: 'Technik' } });
    fireEvent.change(screen.getByLabelText('Generic-Type'), { target: { value: 'custom' } });
    const payload = screen.getByLabelText('Payload');
    const details = payload.closest('details')!;
    details.open = true;
    fireEvent.change(payload, { target: { value: '{invalid' } });
    details.open = false;
    fireEvent.click(screen.getByRole('button', { name: 'Generic Item anlegen' }));
    await waitFor(() => expect(details.open).toBe(true));
    expect((payload as HTMLTextAreaElement).value).toBe('{invalid');
    expect(createGenericItem).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(payload));
  });

  it('selects categories directly in the generic item create flow', async () => {
    render(<GenericItemsDetailPage mode="create" />);

    fireEvent.change(screen.getByLabelText('Titel'), { target: { value: 'Freier Eintrag' } });
    fireEvent.change(screen.getByLabelText('Generic-Type'), { target: { value: 'faq' } });
    const categoryTrigger = screen.getByRole('button', { name: 'Kategorie suchen oder auswählen' });
    await waitFor(() => {
      expect(categoryTrigger.hasAttribute('disabled')).toBe(false);
    });
    fireEvent.click(categoryTrigger);
    fireEvent.click(screen.getByLabelText('Rathaus'));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Kategorie Rathaus entfernen' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generic Item anlegen' }));

    await waitFor(() => {
      expect(createGenericItem).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Freier Eintrag',
          genericType: 'faq',
          categoryName: 'Rathaus',
          categories: [{ name: 'Rathaus' }],
        }),
        'user'
      );
    });
  });

  it('creates a new generic date with local date and time components', async () => {
    render(<GenericItemsDetailPage mode="create" />);
    fireEvent.change(screen.getByLabelText('Titel'), { target: { value: 'Termin' } });
    fireEvent.change(screen.getByLabelText('Generic-Type'), { target: { value: 'custom' } });
    screen.getByText(/^Termine/, { selector: 'summary' }).closest('details')!.open = true;
    fireEvent.click(screen.getByRole('button', { name: 'Termin hinzufügen' }));
    fireEvent.change(document.getElementById('generic-item-date-start-1')!, {
      target: { value: '10.07.2026' },
    });
    fireEvent.change(document.getElementById('generic-item-date-start-1-time')!, {
      target: { value: '09:00' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generic Item anlegen' }));
    await waitFor(() =>
      expect(createGenericItem).toHaveBeenCalledWith(
        expect.objectContaining({
          dates: [expect.objectContaining({ dateStart: '2026-07-10T09:00' })],
        }),
        'user'
      )
    );
  });

  it('updates a generic item', async () => {
    render(<GenericItemsDetailPage mode="edit" contentId="generic-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Bestehender Eintrag')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Titel'), { target: { value: 'Aktualisiert' } });
    fireEvent.click(screen.getAllByText('Änderungen speichern')[1]!);

    await waitFor(() => {
      expect(updateGenericItem).toHaveBeenCalledWith(
        'generic-1',
        expect.objectContaining({ title: 'Aktualisiert', genericType: 'faq' }),
        'user'
      );
    });
  });

  it('keeps visibility-changing saves disabled without the required lifecycle grant', async () => {
    detailAccessState.access = { 'generic-items.update': true };
    publishSessionAccessSnapshot({
      isResolved: true,
      assignedModules: ['generic-items'],
      permissionActions: ['generic-items.read', 'generic-items.update'],
      unscopedPermissionActions: ['generic-items.read'],
      roles: [],
    });

    render(<GenericItemsDetailPage mode="edit" contentId="generic-1" />);

    await screen.findByDisplayValue('Bestehender Eintrag');
    const saveButton = screen.getAllByRole('button', { name: 'Änderungen speichern' }).at(-1)!;
    expect(saveButton.disabled).toBe(false);

    fireEvent.click(screen.getByLabelText('Sichtbar'));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Änderungen speichern' })).toBeNull()
    );
    expect(updateGenericItem).not.toHaveBeenCalled();
  });

  it('adds manual media without invalidating existing media dimensions', async () => {
    vi.mocked(getGenericItemDetail).mockResolvedValueOnce({
      data: {
        id: 'generic-1',
        title: 'Bestehender Eintrag',
        genericType: 'faq',
        payload: { answer: '42' },
        visible: true,
        categories: [],
        contacts: [],
        webUrls: [],
        addresses: [],
        contentBlocks: [],
        openingHours: [],
        mediaContents: [{ sourceUrl: { url: 'https://cdn.example.test/existing.jpg' } }],
        locations: [],
        dates: [],
        accessibilityInformations: [],
        priceInformations: [],
        contentType: 'generic-items.generic-item',
        status: 'published',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
      deviations: [],
      access: {},
    });

    render(<GenericItemsDetailPage mode="edit" contentId="generic-1" />);

    await screen.findByDisplayValue('Bestehender Eintrag');
    fireEvent.click(screen.getByRole('tab', { name: 'Inhalt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Medium hinzufügen' }));
    fireEvent.click(screen.getAllByText('Änderungen speichern')[1]!);

    await waitFor(() => {
      expect(updateGenericItem).toHaveBeenCalledWith(
        'generic-1',
        expect.objectContaining({
          mediaContents: expect.arrayContaining([
            expect.objectContaining({
              sourceUrl: expect.objectContaining({
                url: 'https://cdn.example.test/existing.jpg',
              }),
            }),
          ]),
        }),
        'user'
      );
    });
  });

  it('disables delete while a delete request is in flight', async () => {
    let resolveDelete: (() => void) | null = null;
    vi.mocked(deleteGenericItem).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        })
    );

    render(<GenericItemsDetailPage mode="edit" contentId="generic-1" />);

    const deleteButton = await screen.findByRole('button', { name: 'Löschen' });
    fireEvent.click(deleteButton);
    const confirmButton = screen.getAllByRole('button', { name: 'Löschen' }).at(-1)!;
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(deleteButton).toHaveProperty('disabled', true);
      expect(confirmButton).toHaveProperty('disabled', true);
    });

    resolveDelete?.();

    await waitFor(() => {
      expect(deleteGenericItem).toHaveBeenCalledWith('generic-1', 'user');
    });

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          to: '/admin/content',
          search: { type: 'generic-items.generic-item' },
          state: expect.any(Function),
        })
      );
    });
  });
});
