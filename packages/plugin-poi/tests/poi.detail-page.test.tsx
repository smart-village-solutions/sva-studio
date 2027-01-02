import {
  ContentOwnershipSlotsProvider,
  StudioEditorLeaveGuardProvider,
} from '@sva/studio-ui-react';
import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render as testingRender,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  getHostMediaAsset,
  listHostMediaAssets,
  listHostMediaReferencesByTarget,
  publishSessionAccessSnapshot,
  registerPluginTranslationResolver,
  resetSessionAccessSnapshot,
  saveContentWithHostMediaReferences,
  updateHostMediaAsset,
  uploadHostMediaFile,
} from '@sva/plugin-sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPoi,
  PoiApiError,
  deletePoi,
  getPoi,
  getPoiDetail,
  listPoiCategories,
  setPoiVisibility,
  updatePoi,
} from '../src/poi.api.js';

import { PoiDetailPage } from '../src/poi.detail-page.js';

const navigateMock = vi.fn();
let locationState: Record<string, unknown> = {};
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

vi.mock('../src/poi.api.js', async () => ({
  ...(await vi.importActual<typeof import('../src/poi.api.js')>('../src/poi.api.js')),
  createPoi: vi.fn(),
  deletePoi: vi.fn(),
  getPoi: vi.fn(),
  getPoiDetail: vi.fn(),
  listPoiCategories: vi.fn(async () => []),
  setPoiVisibility: vi.fn(),
  updatePoi: vi.fn(),
}));

vi.mock('../src/poi.location-map.js', () => ({
  PoiLocationMap: () => <div data-testid="poi-location-map" />,
}));

vi.mock('@sva/plugin-sdk', async () => {
  const actual = await vi.importActual<typeof import('@sva/plugin-sdk')>('@sva/plugin-sdk');
  return {
    ...actual,
    listHostMediaReferencesByTarget: vi.fn(async () => []),
    replaceHostMediaReferences: vi.fn(async () => []),
    saveContentWithHostMediaReferences: vi.fn(),
    getHostMediaDelivery: vi.fn(async ({ assetId }: { assetId: string }) => {
      const asset = resolveMockMediaAsset(assetId);
      return {
        deliveryUrl: asset.previewUrl,
        expiresAt: '2099-01-01T00:00:00.000Z',
        isPublicUrl: true,
      };
    }),
    getHostMapGeocodingConfig: vi.fn(async () => ({
      provider: 'geoapify',
      styleUrl: 'https://tiles.example/styles/poi',
      autocompleteEnabled: false,
      geocodeEnabled: true,
      reverseGeocodeEnabled: true,
      killSwitchEnabled: false,
    })),
    getHostMediaAsset: vi.fn(async ({ assetId }: { assetId: string }) => {
      const asset = resolveMockMediaAsset(assetId);
      return {
        id: assetId,
        instanceId: 'instance-1',
        storageKey: `media/${asset.fileName}`,
        mediaType: 'image',
        mimeType: 'image/jpeg',
        byteSize: 2048,
        visibility: 'public',
        uploadStatus: 'processed',
        processingStatus: 'ready',
        metadata: {
          title: asset.title,
          copyright: 'Stadt Musterhausen',
        },
        technical: {},
        previewUrl: asset.previewUrl,
      };
    }),
    listHostMediaAssets: vi.fn(async () => []),
    updateHostMediaAsset: vi.fn(
      async ({ assetId, metadata }: { assetId: string; metadata: Record<string, string> }) => {
        const asset = resolveMockMediaAsset(assetId);
        return {
          id: assetId,
          instanceId: 'instance-1',
          storageKey: `media/${asset.fileName}`,
          mediaType: 'image',
          mimeType: 'image/jpeg',
          byteSize: 2048,
          visibility: 'public',
          uploadStatus: 'processed',
          processingStatus: 'ready',
          metadata: {
            title: metadata.title ?? asset.title,
            altText: metadata.altText ?? '',
            description: metadata.description ?? '',
            copyright: metadata.copyright ?? 'Stadt Musterhausen',
            license: metadata.license ?? '',
          },
          technical: {},
          previewUrl: asset.previewUrl,
        };
      }
    ),
    uploadHostMediaFile: vi.fn(async () => ({
      assetId: 'uploaded-asset',
      uploadSessionId: 'upload-1',
    })),
  };
});

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
  }: {
    children: React.ReactNode;
    to: string;
    params?: Record<string, string>;
    search?: Record<string, string>;
  }) => (
    <a
      href={
        Object.entries(params ?? {}).reduce(
          (path, [key, value]) => path.replace(`$${key}`, value),
          to
        ) + (search ? `?${new URLSearchParams(search)}` : '')
      }
    >
      {children}
    </a>
  ),
  useNavigate: () => navigateMock,
  useLocation: () => ({ state: locationState }),
}));

const resolveMockMediaAsset = (assetId: string) => {
  if (assetId === 'asset-2') {
    return {
      title: 'Stadtpark',
      previewUrl: 'https://cdn.example.test/stadtpark.jpg',
      fileName: 'stadtpark.jpg',
    };
  }
  if (assetId === 'asset-3') {
    return {
      title: 'Neu',
      previewUrl: 'https://cdn.example.test/neu.jpg',
      fileName: 'neu.jpg',
    };
  }
  if (assetId === 'asset-uploaded') {
    return {
      title: 'Upload Rathaus',
      previewUrl: 'https://cdn.example.test/upload-rathaus.webp',
      fileName: 'upload-rathaus.webp',
    };
  }

  return {
    title: 'Rathaus außen',
    previewUrl: 'https://cdn.example.test/rathaus-aussen.jpg',
    fileName: 'rathaus-aussen.jpg',
  };
};

describe('PoiDetailPage', () => {
  it('links to only the vouchers of the current location on the canonical content list', async () => {
    publishSessionAccessSnapshot({
      isResolved: true,
      assignedModules: ['poi', 'vouchers'],
      roles: [],
      permissionActions: ['poi.read', 'vouchers.read'],
      unscopedPermissionActions: ['poi.read', 'vouchers.read'],
    });
    vi.mocked(getPoi).mockResolvedValue({ id: '33394', name: 'Ort', payload: {} } as never);
    render(<PoiDetailPage mode="edit" contentId="33394" />);
    const link = await screen.findByRole('link', { name: 'poi.messages.vouchersForLocation' });
    expect(link.getAttribute('href')).toBe('/admin/content?type=vouchers.voucher&poiId=33394');
  });

  const switchSection = (value: string) => {
    const selector = screen.queryByLabelText('Bereich');
    if (selector) fireEvent.change(selector, { target: { value } });
    else
      document.querySelectorAll('details').forEach((element) => {
        if (!element.open) fireEvent.click(element.querySelector('summary')!);
      });
  };

  beforeEach(() => {
    locationState = {};
    leaveChecks.clear();
    publishSessionAccessSnapshot({
      isResolved: true,
      permissionActions: [
        'poi.read',
        'poi.create',
        'poi.update',
        'poi.delete',
        'media.read',
        'media.create',
        'media.update',
        'media.reference.manage',
      ],
      unscopedPermissionActions: ['poi.read', 'poi.create', 'poi.update', 'poi.delete'],
      assignedModules: ['poi'],
      roles: [],
    });
    navigateMock.mockReset();
    vi.mocked(createPoi).mockReset();
    vi.mocked(deletePoi).mockReset();
    vi.mocked(getPoi).mockReset();
    vi.mocked(getPoiDetail).mockReset();
    vi.mocked(getPoiDetail).mockImplementation(async (contentId) => ({
      data: await vi.mocked(getPoi)(contentId),
      deviations: [],
    }));
    vi.mocked(listPoiCategories).mockReset();
    vi.mocked(listPoiCategories).mockResolvedValue([] as never);
    vi.mocked(updatePoi).mockReset();
    vi.mocked(setPoiVisibility).mockReset();
    vi.mocked(listHostMediaAssets).mockReset();
    vi.mocked(listHostMediaAssets).mockResolvedValue([] as never);
    vi.mocked(listHostMediaReferencesByTarget).mockResolvedValue([]);
    vi.mocked(saveContentWithHostMediaReferences).mockImplementation(async (input) => ({
      status: 'complete',
      saved: await input.saveContent(),
    }));
    vi.mocked(getHostMediaAsset).mockReset();
    vi.mocked(updateHostMediaAsset).mockReset();
    vi.mocked(uploadHostMediaFile).mockReset();
    vi.mocked(uploadHostMediaFile).mockResolvedValue({
      assetId: 'uploaded-asset',
      uploadSessionId: 'upload-1',
    } as never);
    vi.unstubAllGlobals();
    // jsdom has no layout observer; focused icon tooltips use the browser API.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      }
    );
    registerPluginTranslationResolver((key) => {
      const labels: Record<string, string> = {
        'poi.create.createActive': 'Aktiv anlegen',
        'poi.create.createInactive': 'Inaktiv anlegen',
        'poi.detail.createTitle': 'Ort anlegen',
        'poi.detail.editTitle': 'Ort bearbeiten',
        'poi.detail.readTitle': 'Ort ansehen',
        'poi.actions.save': 'Speichern',
        'poi.actions.delete': 'Löschen',
        'poi.messages.mediaReferenceLoadError': 'Medienreferenzen konnten nicht geladen werden.',
        'poi.messages.degradedDataWarning':
          'Einige Datenbereiche konnten nicht vollständig gelesen werden.',
        'poi.messages.degradedField': 'Betroffener Bereich',
        'poi.detailTabs.basis.title': 'Basis',
        'poi.detailTabs.content.title': 'Inhalt',
        'poi.detailTabs.settings.title': 'Einstellungen',
        'poi.detailTabs.history.title': 'Historie',
        'poi.tabs.mobileLabel': 'Bereich',
        'poi.tabs.ariaLabel': 'Bereiche',
        'poi.cards.location.address.title': 'Lage und Adresse',
        'poi.cards.location.address.description': 'Adressdaten, Karte und Koordinaten',
        'poi.cards.description.text.title': 'Beschreibungen',
        'poi.cards.description.text.description': 'Texte',
        'poi.cards.contact.primary.title': 'Kontakt',
        'poi.cards.contact.primary.description': 'Kontaktfelder',
        'poi.cards.openingHours.entries.title': 'Öffnungszeiten',
        'poi.cards.openingHours.entries.description': 'Zeitfenster',
        'poi.cards.openingHours.entry.title': 'Öffnungszeit',
        'poi.cards.links.entries.title': 'Weblinks',
        'poi.cards.links.entries.description': 'Weblinks',
        'poi.cards.operator.details.title': 'Betreiber',
        'poi.cards.operator.details.description': 'Betriebsdaten',
        'poi.cards.prices.entries.title': 'Preise',
        'poi.cards.prices.entries.description': 'Preisangaben',
        'poi.cards.media.entries.title': 'Medieninhalte',
        'poi.cards.media.entries.description':
          'Quellen und Metadaten der übertragenen Medien pflegen.',
        'poi.cards.settings.media.title': 'Bilder',
        'poi.cards.settings.media.description': 'Bilder des Ortes verwalten',
        'poi.cards.advanced.payload.title': 'Zusatzdaten',
        'poi.cards.advanced.payload.description': 'Payload und Zusatzfelder',
        'poi.fields.active': 'Aktiv',
        'poi.fields.name': 'Name',
        'poi.fields.categories': 'Kategorien',
        'poi.fields.categoriesHelp':
          'Wählen Sie bei Bedarf eine oder mehrere bestehende Kategorien aus.',
        'poi.fields.categoriesSearch': 'Kategorien suchen',
        'poi.fields.categoriesSearchPlaceholder': 'Kategorie suchen oder auswählen',
        'poi.fields.operatorName': 'Name des Betreibers',
        'poi.fields.firstName': 'Vorname',
        'poi.fields.lastName': 'Nachname',
        'poi.fields.street': 'Straße',
        'poi.fields.city': 'Ort',
        'poi.fields.zip': 'PLZ',
        'poi.fields.locationName': 'Ortsbezeichnung',
        'poi.fields.latitude': 'Breitengrad',
        'poi.fields.longitude': 'Längengrad',
        'poi.fields.dateFrom': 'Startdatum',
        'poi.fields.dateTo': 'Enddatum',
        'poi.fields.description': 'Beschreibung',
        'poi.fields.mobileDescription': 'Mobile Beschreibung',
        'poi.fields.url': 'URL',
        'poi.fields.urlDescription': 'Link-Beschreibung',
        'poi.fields.email': 'E-Mail',
        'poi.fields.phone': 'Telefon',
        'poi.fields.fax': 'Fax',
        'poi.fields.weekday': 'Wochentag',
        'poi.fields.open': 'Geöffnet',
        'poi.fields.timeFrom': 'Startzeit',
        'poi.fields.timeTo': 'Endzeit',
        'poi.fields.priceCategory': 'Preiskategorie',
        'poi.fields.priceDescription': 'Preisbeschreibung',
        'poi.fields.mediaCaption': 'Medienbeschriftung',
        'poi.fields.mediaCopyright': 'Copyright',
        'poi.fields.mediaContentType': 'Medientyp',
        'poi.fields.externalId': 'Externe ID',
        'poi.fields.keywords': 'Schlagwörter',
        'poi.fields.payload': 'Payload',
        'poi.messages.validationError': 'Bitte Eingaben prüfen.',
        'poi.messages.categoryOptionsLoading': 'Kategorien werden geladen.',
        'poi.messages.categoryOptionsLoadError': 'Kategorien konnten nicht geladen werden.',
        'poi.validation.webUrls': 'URLs müssen mit https:// beginnen.',
        'poi.validation.geoLocation': 'Koordinaten müssen gültige Breiten- und Längengrade sein.',
        'poi.validation.categories': 'Kategorien benötigen einen Namen mit maximal 128 Zeichen.',
        'poi.history.empty.title': 'Noch keine Historie verfügbar.',
        'poi.history.createHint': 'Speichern Sie den Ort, bevor die Historie verfügbar ist.',
        'poi.messages.createSuccess': 'Ort erstellt.',
        'poi.messages.updateSuccess': 'Ort aktualisiert.',
        'poi.messages.deleteError': 'Ort konnte nicht gelöscht werden.',
        'poi.messages.locationGeocodeError': 'Geo-Koordinaten nicht verfügbar.',
        'poi.messages.locationGeocodeEmpty': 'Keine Geo-Koordinaten gefunden.',
        'poi.messages.locationMapUnavailable': 'Karte deaktiviert.',
        'poi.messages.locationMapError': 'Karte nicht verfügbar.',
        'poi.messages.mediaUploadInitializing': 'Upload wird vorbereitet.',
        'poi.messages.mediaUploadUploading': 'Medium wird hochgeladen.',
        'poi.messages.mediaUploadFinalizing': 'Upload wird abgeschlossen.',
        'poi.messages.mediaUploadSuccess': 'Medium wurde hochgeladen und zugeordnet.',
        'poi.messages.mediaUploadError': 'Das Medium konnte nicht hochgeladen werden.',
        'poi.messages.mediaUploadUnsupportedType':
          'Nur JPG, PNG und WebP können hochgeladen werden.',
        'poi.messages.mediaUploadUnavailableUrl':
          'Für dieses Medium ist keine öffentliche URL verfügbar.',
        'poi.messages.mediaPickerTitle': 'Medium hinzufügen',
        'poi.messages.mediaPickerLibraryAction': 'Medium aus der Bibliothek hinzufügen',
        'poi.messages.mediaPickerLinkAction': 'Medium per Link hinzufügen',
        'poi.messages.mediaPickerUseMedia': 'Medium übernehmen',
        'poi.messages.mediaPickerAssetLoadError': 'Das Medium konnte nicht geladen werden.',
        'poi.actions.deleteConfirmTitle': 'Ort löschen?',
        'poi.actions.deleteConfirm':
          'Der Ort „Rathaus“ wird dauerhaft gelöscht. Dieser Vorgang kann nicht rückgängig gemacht werden.',
        'poi.actions.geocodeAddress': 'Geo-Koordinaten ermitteln',
        'poi.actions.geocodingAddress': 'Geo-Koordinaten werden ermittelt',
        'poi.actions.addOpeningHour': 'Öffnungszeit hinzufügen',
        'poi.actions.addCategory': 'Kategorie hinzufügen',
        'poi.actions.addMediaManual': 'Manuell hinzufügen',
        'poi.actions.addImage': 'Aus Mediathek auswählen',
        'poi.actions.uploadMedia': 'Medium hochladen',
        'poi.actions.selectImage': 'Auswählen',
        'poi.actions.removeImage': 'Entfernen',
        'poi.actions.closeImagePicker': 'Schließen',
        'poi.actions.removeCategory': 'Kategorie {{name}} entfernen',
        'poi.fields.imageSearch': 'Dateiname filtern',
        'poi.fields.imageFileName': 'Dateiname',
        'poi.messages.imagePickerEmpty': 'Keine Bilder gefunden.',
        'poi.values.mediaContentTypes.unspecified': 'Nicht festgelegt',
        'poi.values.mediaContentTypes.image': 'Bild',
        'poi.values.mediaContentTypes.audio': 'Audio',
        'poi.values.mediaContentTypes.video': 'Video',
        'poi.values.mediaContentTypes.logo': 'Logo',
        'poi.values.mediaContentTypes.attachment': 'Anhang',
      };

      return labels[key] ?? key;
    });
  });

  it('returns to the filtered content list and its original page via the visible back link', async () => {
    locationState = {
      contentListReturn: {
        rowId: '33394',
        search: { type: 'poi.point-of-interest', status: 'published', page: 2 },
      },
    };
    vi.mocked(getPoi).mockResolvedValue({ id: '33394', name: 'Ort', payload: {} } as never);
    render(<PoiDetailPage mode="edit" contentId="33394" />);
    const back = await screen.findByRole('link', { name: 'poi.actions.back' });
    expect(back.getAttribute('href')).toBe(
      '/admin/content?type=poi.point-of-interest&status=published&page=2'
    );
  });

  afterEach(() => {
    cleanup();
    resetSessionAccessSnapshot();
  });

  it('leave guard returns to clean after adding and removing the initial medium', async () => {
    render(<PoiDetailPage mode="create" />);
    await screen.findByLabelText('Name');
    expect(hasUnsavedChanges()).toBe(false);
    fireEvent.click(document.getElementById('content-media-add')!);
    fireEvent.click(await screen.findByRole('button', { name: 'Medium per Link hinzufügen' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'media.picker.mediaUrl' }), {
      target: { value: 'https://example.test/image.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'media.picker.useMedia' }));
    await waitFor(() => expect(hasUnsavedChanges()).toBe(true));
    fireEvent.click(
      document.querySelector<HTMLButtonElement>('button[id^="content-media-"][id$="-remove"]')!
    );
    await waitFor(() => expect(hasUnsavedChanges()).toBe(false));
  });

  it('leave guard keeps failed creates protected', async () => {
    vi.mocked(createPoi).mockRejectedValueOnce(new Error('network timeout'));
    render(<PoiDetailPage mode="create" />);
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Unsaved draft' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);
    await waitFor(() => expect(createPoi).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText('poi.messages.saveError')).toBeTruthy());
    expect(hasUnsavedChanges()).toBe(true);
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Unsaved draft');
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'keeps the created POI after visibility failure, wrapped by media: %s',
    async (wrapped) => {
      const error = Object.assign(new PoiApiError('poi_visibility_failed'), {
        details: { contentId: 'poi-created' },
      });
      vi.mocked(createPoi).mockRejectedValueOnce(
        wrapped
          ? Object.assign(new Error('content_media_save_outcome_unknown'), { cause: error })
          : error
      );
      render(<PoiDetailPage mode="create" />);
      fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Saved place' } });
      fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);
      await screen.findByText('poi.messages.visibilityPartialFailure');
      expect(
        screen.getByRole('link', { name: 'poi.actions.openSavedContent' }).getAttribute('href')
      ).toBe('/admin/poi/poi-created');
      expect(navigateMock).not.toHaveBeenCalled();
      const calls = vi.mocked(createPoi).mock.calls.length;
      await act(async () => {
        fireEvent.submit(document.querySelector('form')!);
      });
      expect(createPoi).toHaveBeenCalledTimes(calls);
      expect(hasUnsavedChanges()).toBe(true);
    }
  );

  it('leave guard preserves changes made during create and prevents a second create', async () => {
    let finishSave!: (value: unknown) => void;
    vi.mocked(createPoi).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishSave = resolve as typeof finishSave;
        })
    );
    navigateMock.mockImplementation(async () => {
      expect(hasUnsavedChanges()).toBe(true);
      throw new Error('navigation failed');
    });
    render(<PoiDetailPage mode="create" />);
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Before save' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);
    await waitFor(() => expect(createPoi).toHaveBeenCalledTimes(1));
    expect(hasUnsavedChanges()).toBe(true);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'After save started' } });
    finishSave({ id: 'poi-created', title: 'Before save', name: 'Before save' });
    await waitFor(() => expect(navigateMock).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByText('poi.messages.createdNavigationError')).toBeTruthy()
    );
    expect(hasUnsavedChanges()).toBe(true);
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('After save started');
    expect(screen.getByRole('link', { name: 'poi.actions.openSavedContent' })).toBeTruthy();
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    await waitFor(() => expect(createPoi).toHaveBeenCalledTimes(1));
  });

  it('renders the fixed tab order for saved poi', async () => {
    vi.mocked(getPoi).mockResolvedValue({ id: 'poi-1', name: 'Ort', payload: {} } as never);
    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Basis' })).toBeTruthy();
    });

    expect(screen.getByRole('tab', { name: 'Inhalt' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Einstellungen' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Historie' })).toBeTruthy();
    expect(
      screen.getByRole('tab', { name: 'Basis' }).querySelector('svg')?.getAttribute('aria-hidden')
    ).toBe('true');
  });

  it('shows the content section cards inside the content tab', async () => {
    render(<PoiDetailPage mode="create" />);
    switchSection('content');

    await waitFor(() => {
      expect(screen.getAllByLabelText('Straße').length).toBeGreaterThan(1);
      expect(screen.getAllByLabelText('Breitengrad').length).toBeGreaterThan(1);
      expect(screen.getByLabelText('Name des Betreibers')).toBeTruthy();
      expect(screen.getAllByLabelText('Vorname').length).toBeGreaterThan(1);
      expect(screen.getAllByLabelText('Fax').length).toBeGreaterThan(1);
      expect(screen.getByLabelText('Startdatum')).toBeTruthy();
      expect(screen.getByLabelText('Enddatum')).toBeTruthy();
      expect(screen.getByLabelText('Wochentag')).toBeTruthy();
      expect(screen.getAllByLabelText('URL').length).toBeGreaterThan(1);
      expect(screen.getByText('Medieninhalte')).toBeTruthy();
      expect(
        screen.getByText('Quellen und Metadaten der übertragenen Medien pflegen.')
      ).toBeTruthy();
      expect(screen.getByLabelText('Preiskategorie')).toBeTruthy();
      expect(screen.getByLabelText('Preisbeschreibung')).toBeTruthy();
      expect(screen.queryByLabelText('Medienbeschriftung')).toBeNull();
    });
    const mediaSection = screen.getByText('Medieninhalte').closest('section');
    expect(mediaSection).toBeTruthy();
    const addAction = within(mediaSection as HTMLElement).getByRole('button', {
      name: 'Medium hinzufügen',
    });
    expect(within(mediaSection as HTMLElement).getAllByRole('button')).toEqual([addAction]);
    fireEvent.click(addAction);
    expect(screen.getByRole('button', { name: 'Medium hochladen' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Medium aus der Bibliothek hinzufügen' })
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Medium per Link hinzufügen' })).toBeTruthy();
  });

  it('manages poi mediaContents in the content tab through the media library overlay', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      payload: {},
      mediaContents: [
        {
          captionText: 'Rathaus außen',
          contentType: 'image/jpeg',
          sourceUrl: {
            url: 'https://cdn.example.test/rathaus-aussen.jpg',
            description: 'rathaus-aussen.jpg',
          },
        },
      ],
    } as never);
    vi.mocked(listHostMediaAssets).mockResolvedValue([
      {
        id: 'asset-1',
        fileName: 'rathaus-aussen.jpg',
        mimeType: 'image/jpeg',
        previewUrl: 'https://cdn.example.test/rathaus-aussen.jpg',
        visibility: 'public',
        metadata: { title: 'Rathaus außen' },
      },
      {
        id: 'asset-2',
        fileName: 'stadtpark.jpg',
        mimeType: 'image/jpeg',
        previewUrl: 'https://cdn.example.test/stadtpark.jpg',
        visibility: 'public',
        metadata: { title: 'Stadtpark' },
      },
      {
        id: 'asset-protected',
        fileName: 'intern.jpg',
        mimeType: 'image/jpeg',
        previewUrl: 'https://signed.example.test/intern.jpg',
        visibility: 'protected',
        metadata: { title: 'Intern' },
      },
      {
        id: 'asset-without-url',
        fileName: 'ohne-url.jpg',
        mimeType: 'image/jpeg',
        previewUrl: null,
        visibility: 'public',
        metadata: { title: 'Ohne URL' },
      },
    ] as never);
    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    switchSection('content');

    await waitFor(() => {
      expect(screen.getByText('Medieninhalte')).toBeTruthy();
      expect(screen.getByDisplayValue('https://cdn.example.test/rathaus-aussen.jpg')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Medium hinzufügen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Medium aus der Bibliothek hinzufügen' }));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByLabelText('Dateiname filtern')).toBeTruthy();
    });

    const searchFetch = vi.fn(async () =>
      Response.json({
        data: [
          {
            id: 'asset-2',
            fileName: 'stadtpark.jpg',
            mimeType: 'image/jpeg',
            previewUrl: 'https://cdn.example.test/stadtpark.jpg',
            visibility: 'public',
            metadata: { title: 'Stadtpark' },
            uploadStatus: 'processed',
            processingStatus: 'ready',
          },
        ],
      })
    );
    vi.stubGlobal('fetch', searchFetch);
    fireEvent.change(screen.getByLabelText('Dateiname filtern'), {
      target: { value: 'stadtpark' },
    });
    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(within(dialog).getByText('Stadtpark')).toBeTruthy());
    expect(searchFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/iam/media?search=stadtpark&visibility=public'),
      expect.anything()
    );
    expect(within(dialog).queryByText('Rathaus außen')).toBeNull();
    expect(within(dialog).queryByText('Intern')).toBeNull();
    expect(within(dialog).queryByText('Ohne URL')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Auswählen' }));

    await waitFor(() => {
      expect(vi.mocked(getHostMediaAsset)).toHaveBeenCalledWith({
        fetch: expect.any(Function),
        assetId: 'asset-2',
        instanceId: undefined,
      });
      expect(screen.getByRole('button', { name: 'Medium übernehmen' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'media.editor.editImage' }));
    await waitFor(() =>
      expect(searchFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/iam/media/asset-2/editing?instanceId=instance-1'),
        expect.anything()
      )
    );
    fireEvent.click(screen.getByRole('button', { name: 'media.editor.cancelEditing' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Medium hinzufügen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Medium aus der Bibliothek hinzufügen' }));
    const reopened = screen.getByRole('dialog');
    fireEvent.change(within(reopened).getByLabelText('Dateiname filtern'), {
      target: { value: 'stadtpark' },
    });
    await waitFor(() =>
      expect(within(reopened).getAllByRole('button', { name: 'Auswählen' })).toHaveLength(1)
    );
    fireEvent.click(within(reopened).getByRole('button', { name: 'Auswählen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Medium übernehmen' }));

    await waitFor(() => {
      expect(vi.mocked(updateHostMediaAsset)).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByDisplayValue('https://cdn.example.test/stadtpark.jpg')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Medium hinzufügen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Medium aus der Bibliothek hinzufügen' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });
    expect(within(screen.getByRole('dialog')).getByText('Stadtpark')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    const removeButtons = screen.getAllByRole('button', { name: 'media.picker.removeFromContent' });
    expect(removeButtons[0]).toBeTruthy();
    fireEvent.click(removeButtons[0] as HTMLButtonElement);

    await waitFor(() => {
      expect(screen.queryByDisplayValue('https://cdn.example.test/rathaus-aussen.jpg')).toBeNull();
      expect(screen.getByDisplayValue('https://cdn.example.test/stadtpark.jpg')).toBeTruthy();
    });
  }, 30_000);

  it.each(['missing_credentials', 'organization_mainserver_credentials_missing'])(
    'explains credential failures without backend details: %s',
    async (code) => {
      vi.mocked(createPoi).mockRejectedValueOnce(
        new PoiApiError(code, 'API-Key or API-Secret missing')
      );
      render(<PoiDetailPage mode="create" />);
      fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'New content' } });
      fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);
      await waitFor(() => expect(screen.getByText('poi.create.saveUnavailable')).toBeTruthy());
      expect(screen.queryByText(/API-Key/)).toBeNull();
      expect(screen.getByDisplayValue('New content')).toBeTruthy();
    }
  );

  it.each([false, true])('confirms the saved visibility after creating content: %s', async (visible) => {
    vi.mocked(createPoi).mockResolvedValueOnce({ id: 'created-1', name: 'New content', visible: !visible } as never);
    render(<PoiDetailPage mode="create" />);
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'New content' } });
    if (visible) fireEvent.click(screen.getByLabelText('Aktiv'));
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);
    expect(await screen.findByText(`poi.messages.${!visible ? 'savedVisible' : 'savedHidden'}`)).toBeTruthy();
  });

  it('renders Create without tabs or history and keeps a single ordered form', async () => {
    render(<PoiDetailPage mode="create" />);
    await screen.findByLabelText('Name');
    expect(hasUnsavedChanges()).toBe(false);
    expect(screen.queryByLabelText('Externe ID')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Historie' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /Speichern|anlegen/ })).toHaveLength(1);
    const ids = [...document.querySelectorAll('[id^="poi-create-"]')].map((element) => element.id);
    expect(ids).toEqual(
      [
        'name',
        'location',
        'description',
        'media',
        'categories',
        'openingHours',
        'contact',
        'links',
        'prices',
        'operator',
        'active',
      ].map((id) => `poi-create-${id}`)
    );
    expect(document.querySelectorAll('form')).toHaveLength(1);
    expect(document.querySelector('details')?.open).toBe(false);
    expect(screen.getAllByRole('button', { name: 'Inaktiv anlegen' })).toHaveLength(1);
    fireEvent.click(screen.getByLabelText('Aktiv'));
    expect(screen.getAllByRole('button', { name: 'Aktiv anlegen' })).toHaveLength(1);
    expect(screen.getByText('poi.create.activeEffect')).toBeTruthy();
    expect(document.querySelector('nav')).toBeNull();
    expect(hasUnsavedChanges()).toBe(true);
  });

  it.each([false, true])(
    'honors scoped POI update access (%s) independently of transfer',
    async (canUpdate) => {
      publishSessionAccessSnapshot({
        isResolved: true,
        permissionActions: ['poi.read', 'poi.update', 'content.transferOwnership'],
        unscopedPermissionActions: ['poi.read', 'content.transferOwnership'],
        assignedModules: ['poi'],
        roles: [],
      });
      vi.mocked(getPoiDetail).mockResolvedValueOnce({
        data: {
          id: 'poi-1',
          name: 'Rathaus',
          contentType: 'poi.point-of-interest',
          status: 'draft',
          visible: false,
          createdAt: '2027-01-01T10:00:00Z',
          updatedAt: '2027-01-01T10:00:00Z',
        },
        access: { 'poi.update': canUpdate, 'content.publish': canUpdate },
        deviations: [],
      });
      render(
        <ContentOwnershipSlotsProvider value={{ panel: <button type="button">Übertragen</button> }}>
          <PoiDetailPage mode="edit" contentId="poi-1" />
        </ContentOwnershipSlotsProvider>
      );

      const name = await screen.findByDisplayValue('Rathaus');
      await waitFor(() => expect(name.matches(':disabled')).toBe(!canUpdate));
      expect(screen.getByLabelText('Aktiv').matches(':disabled')).toBe(!canUpdate);
      expect(screen.getByRole('button', { name: 'Übertragen' }).matches(':disabled')).toBe(false);
      expect(screen.queryAllByRole('button', { name: 'Speichern' }).length > 0).toBe(canUpdate);
    }
  );

  it('keeps read-only poi editors from saving or deleting', async () => {
    publishSessionAccessSnapshot({
      isResolved: true,
      permissionActions: ['poi.read'],
      assignedModules: ['poi'],
      roles: [],
    });
    vi.mocked(getPoi).mockResolvedValueOnce({ id: 'poi-read-only', name: 'Nur lesen' } as never);

    const { container } = render(<PoiDetailPage mode="edit" contentId="poi-read-only" />);

    const name = await screen.findByDisplayValue('Nur lesen');
    expect(name.matches(':disabled')).toBe(true);
    expect(screen.getByLabelText('Aktiv').matches(':disabled')).toBe(true);
    expect(screen.getByRole('heading', { name: 'Ort ansehen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Speichern|anlegen/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Löschen' })).toBeNull();

    switchSection('content');
    expect(document.getElementById('poi-mobile-description')?.matches(':disabled')).toBe(true);
    const form = container.querySelector('form');
    if (!form) throw new Error('poi_form_missing');
    fireEvent.submit(form);

    await waitFor(() => {
      expect(vi.mocked(updatePoi)).not.toHaveBeenCalled();
    });
  });

  it('loads the poi editor from GraphQL content and keeps missing legacy media references optional', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      description: 'Zentraler Servicepunkt',
      active: true,
      categoryName: 'Verwaltung',
      addresses: [{ street: 'Marktplatz 1', city: 'Musterhausen' }],
      webUrls: [{ url: 'https://example.com/poi' }],
      payload: { source: 'test' },
    } as never);

    render(<PoiDetailPage mode="edit" contentId="poi-1" instanceId="de-musterhausen" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });
  });

  it('keeps edit loading stable when legacy host references are absent and graphQL mediaContents are empty', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      payload: {},
    } as never);

    render(<PoiDetailPage mode="edit" contentId="poi-1" instanceId="de-musterhausen" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    switchSection('content');
    await waitFor(() => {
      expect(screen.queryByDisplayValue('https://cdn.example.test/teaser.jpg')).toBeNull();
      expect(screen.queryByDisplayValue('https://cdn.example.test/anhang.jpg')).toBeNull();
    });
  });

  it('hides advanced fields and still blocks submission on invalid https links', async () => {
    render(<PoiDetailPage mode="create" />);

    switchSection('content');
    fireEvent.change(document.getElementById('poi-link-url-0') as HTMLInputElement, {
      target: { value: 'http://example.com/poi' },
    });
    switchSection('settings');
    expect(screen.queryByLabelText('Externe ID')).toBeNull();
    expect(screen.queryByLabelText('Schlagwörter')).toBeNull();
    expect(screen.queryByLabelText('Tags')).toBeNull();
    expect(screen.queryByLabelText('Barrierefreiheit')).toBeNull();
    expect(screen.queryByLabelText('Barrierefreiheits-Typen')).toBeNull();
    expect(screen.queryByLabelText('Zertifikat')).toBeNull();
    expect(screen.queryByLabelText('Payload')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).not.toHaveBeenCalled();
    });
  });

  it('keeps the missing name reachable in Create', async () => {
    render(<PoiDetailPage mode="create" />);

    fireEvent.click((await screen.findAllByRole('button', { name: /Speichern|anlegen/ }))[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).not.toHaveBeenCalled();
      expect(screen.getByLabelText('Name')).toBeTruthy();
    });
  });

  it('creates poi with news-style category multiselect selections', async () => {
    vi.mocked(listPoiCategories).mockResolvedValueOnce([
      { id: 'cat-1', name: 'Verwaltung' },
      { id: 'cat-2', name: 'Service' },
    ] as never);

    render(<PoiDetailPage mode="create" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kategorie suchen oder auswählen' }));
    fireEvent.click(screen.getByLabelText('Verwaltung'));
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Neuer POI',
          categoryName: 'Verwaltung',
          categories: [{ name: 'Verwaltung' }],
        }),
        'user'
      );
    });
  });

  it('keeps the invalid web url reachable in Create', async () => {
    render(<PoiDetailPage mode="create" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    switchSection('content');
    fireEvent.change(document.getElementById('poi-link-url-0') as HTMLInputElement, {
      target: { value: 'http://invalid.example' },
    });
    switchSection('basis');
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).not.toHaveBeenCalled();
      expect(screen.getAllByLabelText('URL').length).toBeGreaterThan(1);
    });
  });

  it('focuses the operator url field when the operator web url is invalid', async () => {
    render(<PoiDetailPage mode="create" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    switchSection('content');
    fireEvent.change(screen.getByLabelText('Name des Betreibers'), {
      target: { value: 'Stadtwerke' },
    });
    fireEvent.change(document.getElementById('poi-operator-url') as HTMLInputElement, {
      target: { value: 'http://invalid.example/operator' },
    });
    switchSection('basis');
    const section = document.getElementById('poi-create-operator')!.closest('details')!;
    fireEvent.click(section.querySelector('summary')!);
    expect(section.open).toBe(false);
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).not.toHaveBeenCalled();
      expect(section.open).toBe(true);
      expect(document.activeElement).toBe(document.getElementById('poi-operator-url'));
      expect(screen.getByText('URLs müssen mit https:// beginnen.')).toBeTruthy();
      expect(document.getElementById('poi-operator-url')?.getAttribute('aria-invalid')).toBe(
        'true'
      );
    });
  });

  it('focuses the primary contact url field when the primary contact web url is invalid', async () => {
    render(<PoiDetailPage mode="create" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    switchSection('content');
    fireEvent.change(document.getElementById('poi-contact-url') as HTMLInputElement, {
      target: { value: 'http://invalid.example/contact' },
    });
    switchSection('basis');
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(document.getElementById('poi-contact-url'));
      expect(screen.getByText('URLs müssen mit https:// beginnen.')).toBeTruthy();
      expect(document.getElementById('poi-contact-url')?.getAttribute('aria-invalid')).toBe('true');
    });
  });

  it('focuses the first media source url when a media url is invalid', async () => {
    render(<PoiDetailPage mode="create" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    switchSection('content');
    fireEvent.click(screen.getByRole('button', { name: 'Medium hinzufügen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Medium per Link hinzufügen' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'media.picker.mediaUrl' }), {
      target: { value: 'https://example.test/image.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'media.picker.useMedia' }));
    const mediaUrl = screen.getAllByLabelText('URL').at(-1)!;
    fireEvent.change(mediaUrl, {
      target: { value: 'ftp://invalid.example/media.jpg' },
    });
    switchSection('basis');
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(mediaUrl);
      expect(screen.getByText('URLs müssen mit https:// beginnen.')).toBeTruthy();
      expect(mediaUrl.getAttribute('aria-invalid')).toBe('true');
    });
  });

  it('sends a direct audio link with its metadata when creating a POI', async () => {
    render(<PoiDetailPage mode="create" />);
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Stadtpark' } });
    switchSection('content');
    fireEvent.click(screen.getByRole('button', { name: 'Medium hinzufügen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Medium per Link hinzufügen' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'media.picker.mediaUrl' }), {
      target: { value: 'https://example.test/stadtpark.mp3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'media.picker.useMedia' }));
    fireEvent.change(screen.getByLabelText('Medientyp'), { target: { value: 'audio' } });
    fireEvent.change(screen.getByLabelText('Medienbeschriftung'), {
      target: { value: 'Stadtpark entdecken' },
    });
    fireEvent.change(screen.getByLabelText('Copyright'), { target: { value: 'Stadtarchiv' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() =>
      expect(vi.mocked(createPoi).mock.calls[0]?.[0].mediaContents).toMatchObject([
        {
          contentType: 'audio',
          captionText: 'Stadtpark entdecken',
          copyright: 'Stadtarchiv',
          sourceUrl: { url: 'https://example.test/stadtpark.mp3' },
        },
      ])
    );
  });

  it('focuses the invalid media source url row when later media entries are invalid', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      payload: {},
      mediaContents: [
        { captionText: 'Erstes Bild', sourceUrl: { url: 'https://example.test/one.jpg' } },
        { captionText: 'Zweites Bild', sourceUrl: { url: 'ftp://invalid.example/two.jpg' } },
      ],
    } as never);

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    switchSection('content');
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(updatePoi)).not.toHaveBeenCalled();
      const mediaUrls = screen.getAllByLabelText('URL').slice(-2);
      expect(document.activeElement).toBe(mediaUrls[1]);
      expect(mediaUrls[0]?.getAttribute('aria-invalid')).toBeNull();
      expect(mediaUrls[1]?.getAttribute('aria-invalid')).toBe('true');
    });
  });

  it('focuses the operator latitude field when operator coordinates are invalid', async () => {
    render(<PoiDetailPage mode="create" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    switchSection('content');
    fireEvent.change(screen.getByLabelText('Name des Betreibers'), {
      target: { value: 'Stadtwerke' },
    });
    fireEvent.change(document.getElementById('poi-operator-latitude') as HTMLInputElement, {
      target: { value: '91' },
    });
    fireEvent.change(document.getElementById('poi-operator-longitude') as HTMLInputElement, {
      target: { value: '13' },
    });
    switchSection('basis');
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(document.getElementById('poi-operator-latitude'));
      expect(
        screen.getAllByText('Koordinaten müssen gültige Breiten- und Längengrade sein.')
      ).toHaveLength(2);
      expect(document.getElementById('poi-operator-latitude')?.getAttribute('aria-invalid')).toBe(
        'true'
      );
      expect(document.getElementById('poi-operator-longitude')?.getAttribute('aria-invalid')).toBe(
        'true'
      );
    });
  });

  it('renders and persists the mobile description field in the content section', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      description: 'Lang',
      mobileDescription: 'Kurz mobil',
      payload: {},
    } as never);

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    switchSection('content');

    await waitFor(() => {
      expect(screen.getByDisplayValue('Kurz mobil')).toBeTruthy();
    });
  });

  it.each([false, true])(
    'uses a visibility-only write when no other POI fields changed (content edited: %s)',
    async (contentEdited) => {
      vi.mocked(getPoiDetail).mockResolvedValue({
        data: { id: 'poi-1', name: 'Rathaus', visible: false, payload: {} },
        access: { 'poi.update': true, 'content.publish': true },
        deviations: [],
      } as never);
      vi.mocked(updatePoi).mockResolvedValue({ id: 'poi-1', name: 'Rathaus' } as never);
      render(<PoiDetailPage mode="edit" contentId="poi-1" instanceId="de-musterhausen" />);

      fireEvent.click(await screen.findByLabelText('Aktiv'));
      if (contentEdited) {
        fireEvent.change(screen.getByDisplayValue('Rathaus'), { target: { value: 'Neuer Name' } });
      }
      fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

      if (contentEdited) {
        await waitFor(() =>
          expect(updatePoi).toHaveBeenCalledWith(
            'poi-1',
            expect.objectContaining({ name: 'Neuer Name', visible: true }),
            'user'
          )
        );
        expect(setPoiVisibility).not.toHaveBeenCalled();
      } else {
        await waitFor(() =>
          expect(setPoiVisibility).toHaveBeenCalledExactlyOnceWith('poi-1', true, 'user')
        );
        expect(updatePoi).not.toHaveBeenCalled();
      }
    }
  );

  it('reflects loaded opening hours as checked checkboxes', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      openingHours: [{ weekday: 'MO', open: true }],
      payload: {},
    } as never);

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    switchSection('content');

    await waitFor(() => {
      expect(screen.getByLabelText('Geöffnet')).toBeTruthy();
    });

    expect((screen.getByLabelText('Geöffnet') as HTMLInputElement).checked).toBe(true);
  });

  it('updates poi items and preserves loaded mediaContents on save', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      description: 'Zentraler Servicepunkt',
      active: true,
      categoryName: 'Verwaltung',
      addresses: [{ street: 'Marktplatz 1', city: 'Musterhausen' }],
      webUrls: [{ url: 'https://example.com/poi' }],
      mediaContents: [
        {
          captionText: 'Rathaus außen',
          contentType: 'image/jpeg',
          sourceUrl: {
            url: 'https://cdn.example.test/rathaus-aussen.jpg',
            description: 'rathaus-aussen.jpg',
          },
        },
      ],
      payload: { source: 'test' },
    } as never);
    vi.mocked(updatePoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
    } as never);

    render(<PoiDetailPage mode="edit" contentId="poi-1" instanceId="de-musterhausen" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(updatePoi)).toHaveBeenCalledWith(
        'poi-1',
        expect.objectContaining({
          mediaContents: [
            expect.objectContaining({
              captionText: 'Rathaus außen',
              contentType: 'image',
              sourceUrl: {
                url: 'https://cdn.example.test/rathaus-aussen.jpg',
                description: 'rathaus-aussen.jpg',
              },
            }),
          ],
        }),
        'user'
      );
      expect(screen.getAllByRole('button', { name: 'poi.actions.saved' })).toHaveLength(2);
    });
  });

  it('surfaces repeated media-reference failures and completes the retry', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      payload: {},
      mediaContents: [{ sourceUrl: { url: 'https://cdn.example.test/rathaus.jpg' } }],
    } as never);
    vi.mocked(listHostMediaReferencesByTarget).mockResolvedValueOnce([
      { assetId: 'asset-1', role: 'gallery_item', sortOrder: 0 },
    ]);
    vi.mocked(updatePoi).mockResolvedValueOnce({ id: 'poi-1', name: 'Rathaus' } as never);
    const retry = vi
      .fn()
      .mockRejectedValueOnce(new Error('again'))
      .mockResolvedValueOnce(undefined);
    vi.mocked(saveContentWithHostMediaReferences).mockImplementationOnce(async (input) => ({
      status: 'reference_failed',
      saved: await input.saveContent(),
      retryReferenceSync: retry,
    }));
    render(<PoiDetailPage mode="edit" contentId="poi-1" />);
    await screen.findByDisplayValue('Rathaus');
    vi.mocked(getHostMediaAsset).mockResolvedValueOnce({ metadata: {} } as never);
    switchSection('content');
    fireEvent.click(screen.getByRole('button', { name: 'poi.messages.mediaRefreshMetadata' }));
    await screen.findByText('poi.messages.mediaRefreshTitle');
    fireEvent.click(screen.getByRole('button', { name: 'poi.actions.back' }));
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);
    await screen.findByText('poi.messages.mediaReferencePartialFailure');
    fireEvent.click(screen.getByRole('button', { name: 'poi.messages.mediaReferenceRetry' }));
    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'poi.messages.mediaReferenceRetry' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'poi.messages.mediaReferenceRetry' })).toBeNull()
    );
  });

  it('preserves loaded hidden fields on save', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      externalId: 'poi-ext-7',
      keywords: 'service,amt',
      tags: ['service', 'amt'],
      certificates: [{ name: 'Reisen für Alle' }],
      accessibilityInformation: { description: 'Stufenlos', types: 'wheelchair' },
      payload: ['legacy', { source: 'mainserver' }],
    } as never);
    vi.mocked(updatePoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
    } as never);

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    switchSection('settings');

    await waitFor(() => {
      expect(screen.getByDisplayValue('poi-ext-7')).toBeTruthy();
    });
    expect(screen.queryByDisplayValue('service,amt')).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(updatePoi)).toHaveBeenCalledWith(
        'poi-1',
        expect.objectContaining({
          externalId: 'poi-ext-7',
          keywords: 'service,amt',
          tags: ['service', 'amt'],
          certificates: [{ name: 'Reisen für Alle' }],
          accessibilityInformation: { description: 'Stufenlos', types: 'wheelchair' },
          payload: ['legacy', { source: 'mainserver' }],
        }),
        'user'
      );
    });
  });

  it('passes the explicit instance context into media asset requests when available', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: '1517831',
      name: 'Rathaus',
      payload: {},
    } as never);

    render(<PoiDetailPage mode="edit" contentId="1517831" instanceId="de-musterhausen" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    expect(vi.mocked(listHostMediaAssets)).toHaveBeenCalledWith({
      fetch: expect.any(Function),
      instanceId: 'de-musterhausen',
      visibility: 'public',
    });
  });

  it('persists selected library images as poi mediaContents on save', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      payload: {},
    } as never);
    vi.mocked(listHostMediaAssets).mockResolvedValue([
      {
        id: 'asset-3',
        fileName: 'neu.jpg',
        mimeType: 'image/jpeg',
        previewUrl: 'https://cdn.example.test/neu.jpg',
        metadata: { title: 'Neu' },
      },
    ] as never);
    vi.mocked(updatePoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
    } as never);

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    switchSection('content');
    fireEvent.click(screen.getByRole('button', { name: 'Medium hinzufügen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Medium aus der Bibliothek hinzufügen' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Auswählen' }));

    await waitFor(() => {
      expect(vi.mocked(getHostMediaAsset)).toHaveBeenCalledWith({
        fetch: expect.any(Function),
        assetId: 'asset-3',
        instanceId: undefined,
      });
      expect(screen.getByRole('button', { name: 'Medium übernehmen' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Medium übernehmen' }));

    await waitFor(() => {
      expect(vi.mocked(updateHostMediaAsset)).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(updatePoi)).toHaveBeenCalledWith(
        'poi-1',
        expect.objectContaining({
          mediaContents: [
            expect.objectContaining({
              captionText: 'Neu',
              contentType: 'image',
              sourceUrl: { url: 'https://cdn.example.test/neu.jpg', description: 'neu.jpg' },
            }),
          ],
        }),
        'user'
      );
    });
  });

  it('saves an empty mediaContents list when all loaded poi images are removed', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      mediaContents: [
        {
          captionText: 'Rathaus außen',
          sourceUrl: { url: 'https://cdn.example.test/rathaus.jpg', description: 'rathaus.jpg' },
        },
      ],
      payload: {},
    } as never);
    vi.mocked(updatePoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
    } as never);

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    switchSection('content');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'media.picker.removeFromContent' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'media.picker.removeFromContent' }));
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(updatePoi)).toHaveBeenCalledWith(
        'poi-1',
        expect.objectContaining({ mediaContents: [] }),
        'user'
      );
    });
  });

  it('creates poi items and navigates to the new detail page', async () => {
    navigateMock.mockImplementation(async () => {
      expect(hasUnsavedChanges()).toBe(false);
    });
    vi.mocked(createPoi).mockResolvedValueOnce({
      id: 'poi-created',
      name: 'Neuer POI',
    } as never);

    render(<PoiDetailPage mode="create" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).toHaveBeenCalledTimes(1);
      expect(navigateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          to: '/admin/poi/$id',
          params: { id: 'poi-created' },
          state: expect.any(Function),
        })
      );
    });
  });

  it('creates poi items with selected library images in mediaContents', async () => {
    vi.mocked(listHostMediaAssets).mockResolvedValue([
      {
        id: 'asset-rathaus',
        fileName: 'rathaus-aussen.jpg',
        mimeType: 'image/jpeg',
        previewUrl: 'https://cdn.example.test/rathaus-aussen.jpg',
        metadata: { title: 'Rathaus außen', copyright: 'Stadt Musterhausen' },
      },
    ] as never);
    vi.mocked(createPoi).mockResolvedValueOnce({
      id: 'poi-created',
      name: 'Neuer POI',
    } as never);

    render(<PoiDetailPage mode="create" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    switchSection('content');
    fireEvent.click(screen.getByRole('button', { name: 'Medium hinzufügen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Medium aus der Bibliothek hinzufügen' }));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByText('Rathaus außen')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Auswählen' }));

    await waitFor(() => {
      expect(vi.mocked(getHostMediaAsset)).toHaveBeenCalledWith({
        fetch: expect.any(Function),
        assetId: 'asset-rathaus',
        instanceId: undefined,
      });
      expect(screen.getByRole('button', { name: 'Medium übernehmen' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Medium übernehmen' }));

    await waitFor(() => {
      expect(vi.mocked(updateHostMediaAsset)).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByDisplayValue('https://cdn.example.test/rathaus-aussen.jpg')).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).toHaveBeenCalledWith(
        expect.objectContaining({
          mediaContents: [
            expect.objectContaining({
              captionText: 'Rathaus außen',
              copyright: 'Stadt Musterhausen',
              contentType: 'image',
              sourceUrl: {
                url: 'https://cdn.example.test/rathaus-aussen.jpg',
                description: 'rathaus-aussen.jpg',
              },
            }),
          ],
        }),
        'user'
      );
    });
  });

  it.each([
    { fileName: 'upload-rathaus.webp', mimeType: 'image/webp', contentType: 'image' },
    { fileName: 'upload-rathaus.mp3', mimeType: 'application/octet-stream', contentType: 'audio' },
  ])('uploads local $contentType only while saving and assigns it to the created POI', async ({
    fileName,
    mimeType,
    contentType,
  }) => {
    const persistentUrl = `https://cdn.example.test/${fileName}`;
    const uploadedFile = new File(['file-bytes'], fileName, { type: mimeType });

    vi.mocked(createPoi).mockResolvedValueOnce({
      id: 'poi-created',
      name: 'Neuer POI',
    } as never);
    vi.mocked(saveContentWithHostMediaReferences).mockImplementationOnce(async (input) => {
      expect(input.drafts).toHaveLength(1);
      expect(input.drafts?.[0]).toMatchObject({
        file: uploadedFile,
        role: 'gallery_item',
        sortOrder: 0,
      });
      const draftId = input.drafts?.[0]?.draftId;
      if (!draftId) throw new Error('missing test draft');
      return {
        status: 'complete',
        saved: await input.saveContent([
          {
            draftId,
            assetId: 'asset-uploaded',
            persistentUrl,
          },
        ]),
      };
    });

    render(<PoiDetailPage mode="create" instanceId="de-musterhausen" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    switchSection('content');
    fireEvent.click(screen.getByRole('button', { name: 'Medium hinzufügen' }));
    fireEvent.change(screen.getByTestId('media-upload-input'), {
      target: { files: [uploadedFile] },
    });

    await screen.findByRole('button', { name: 'Medium übernehmen' });
    expect(vi.mocked(uploadHostMediaFile)).not.toHaveBeenCalled();
    expect(vi.mocked(getHostMediaAsset)).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Medium übernehmen' }));

    if (contentType === 'image') {
      await waitFor(() =>
        expect(document.querySelector<HTMLImageElement>('article img')?.src).toMatch(/^blob:/)
      );
    } else {
      expect((await screen.findByLabelText<HTMLSelectElement>('Medientyp')).value).toBe('audio');
    }

    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(vi.mocked(createPoi)).toHaveBeenCalledWith(
        expect.objectContaining({
          mediaContents: [
            expect.objectContaining({
              captionText: fileName,
              contentType,
              sourceUrl: {
                url: persistentUrl,
                description: fileName,
              },
            }),
          ],
        }),
        'user'
      );
    });
  });

  it('rejects unsupported local media before creating a draft', async () => {
    const unsupportedFile = new File(['document'], 'rathaus.pdf', { type: 'application/pdf' });

    render(<PoiDetailPage mode="create" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    switchSection('content');
    fireEvent.click(screen.getByRole('button', { name: 'Medium hinzufügen' }));
    fireEvent.change(screen.getByTestId('media-upload-input'), {
      target: { files: [unsupportedFile] },
    });

    await waitFor(() => {
      expect(screen.getByText('Nur JPG, PNG und WebP können hochgeladen werden.')).toBeTruthy();
    });

    expect(screen.queryByDisplayValue('rathaus.pdf')).toBeNull();
    expect(vi.mocked(uploadHostMediaFile)).not.toHaveBeenCalled();
  });

  it('shows translated fallback errors when loading or saving fails unexpectedly', async () => {
    vi.mocked(getPoi).mockRejectedValueOnce(new Error('load boom'));

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByText('poi.messages.missingContent')).toBeTruthy();
    });

    cleanup();
    vi.mocked(createPoi).mockRejectedValueOnce(new Error('save boom'));

    render(<PoiDetailPage mode="create" />);

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Neuer POI' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(screen.getByText('poi.messages.saveError')).toBeTruthy();
    });
  });

  it('keeps the POI editable when media references fail to load', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      mediaContents: [],
      payload: {},
    } as never);
    vi.mocked(listHostMediaReferencesByTarget).mockRejectedValueOnce(
      new Error('reference load failed')
    );

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    expect(await screen.findByDisplayValue('Rathaus')).toBeTruthy();
    expect(screen.getByText('Medienreferenzen konnten nicht geladen werden.')).toBeTruthy();
    expect(screen.queryByText('poi.messages.missingContent')).toBeNull();
  });

  it('does not delete or navigate away when deletion is cancelled', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      payload: {},
    } as never);
    const nativeConfirm = vi.fn();
    vi.stubGlobal('confirm', nativeConfirm);

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/Rathaus/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'poi.actions.back' }));

    expect(vi.mocked(deletePoi)).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
    expect(nativeConfirm).not.toHaveBeenCalled();
  });

  it('shows the delete fallback error when deleting fails unexpectedly', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      payload: {},
    } as never);
    vi.mocked(deletePoi).mockRejectedValueOnce(new Error('delete boom'));
    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Löschen' })
    );

    await waitFor(() => {
      expect(screen.getByText('Ort konnte nicht gelöscht werden.')).toBeTruthy();
      expect(navigateMock).not.toHaveBeenCalled();
    });
  });

  it('shows a localized summary for degraded Mainserver field groups', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({ id: 'poi-1', name: 'Rathaus', payload: {} } as never);
    vi.mocked(getPoiDetail).mockImplementationOnce(async (contentId) => ({
      data: await vi.mocked(getPoi)(contentId),
      deviations: [{ fieldGroup: 'addresses' }] as never,
    }));

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    expect(
      await screen.findByText('Einige Datenbereiche konnten nicht vollständig gelesen werden.')
    ).toBeTruthy();
    expect(screen.getByText('Betroffener Bereich')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);
    await waitFor(() => {
      expect(updatePoi).toHaveBeenCalledWith(
        'poi-1',
        expect.not.objectContaining({ addresses: expect.anything() }),
        'user'
      );
    });
  });

  it('returns the save action to idle when a degraded-field correction is cancelled', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({ id: 'poi-1', name: 'Rathaus', payload: {} } as never);
    vi.mocked(getPoiDetail).mockImplementationOnce(async (contentId) => ({
      data: await vi.mocked(getPoi)(contentId),
      deviations: [{ fieldGroup: 'name' }] as never,
    }));
    vi.stubGlobal(
      'confirm',
      vi.fn(() => false)
    );

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    expect(await screen.findByDisplayValue('Rathaus')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Neues Rathaus' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Speichern|anlegen/ })[0]!);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Speichern|anlegen/ })).toHaveLength(2);
    });
    expect(updatePoi).not.toHaveBeenCalled();
  });

  it('deletes poi items after confirmation and returns to the content overview', async () => {
    vi.mocked(getPoi).mockResolvedValueOnce({
      id: 'poi-1',
      name: 'Rathaus',
      payload: {},
    } as never);
    const nativeConfirm = vi.fn();
    vi.stubGlobal('confirm', nativeConfirm);

    render(<PoiDetailPage mode="edit" contentId="poi-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rathaus')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Löschen' })
    );

    await waitFor(() => {
      expect(vi.mocked(deletePoi)).toHaveBeenCalledWith('poi-1', 'user');
      expect(navigateMock).toHaveBeenCalledWith({
        to: '/admin/content',
        state: expect.any(Function),
      });
    });
    const navigationState = navigateMock.mock.calls[0]?.[0]?.state({ preserved: true });
    expect(navigationState).toEqual({
      preserved: true,
      studioActionFeedback: {
        kind: 'destructive-complete',
        resourceType: 'poi',
        resourceId: 'poi-1',
      },
    });
    expect(nativeConfirm).not.toHaveBeenCalled();
  });
});
