import { StudioTableQueryProvider } from '@sva/studio-ui-react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InterfacesPage } from './-interfaces-page';

const state = vi.hoisted(() => {
  const listToken = () => undefined;
  const saveToken = () => undefined;
  const upsertToken = () => undefined;
  const deleteToken = () => undefined;
  const testMailToken = () => undefined;
  const deepLToken = () => undefined;

  return {
    checkDeepL: vi.fn(),
    deepLToken,
    deleteInterface: vi.fn(),
    deleteToken,
    testMailInterface: vi.fn(),
    testMailToken,
    listInterfaces: vi.fn(),
    listToken,
    saveMainserver: vi.fn(),
    saveToken,
    upsertInterface: vi.fn(),
    upsertToken,
  };
});

vi.mock('@tanstack/react-start', () => ({
  useServerFn: (serverFn: unknown) => {
    if (serverFn === state.deepLToken) return state.checkDeepL;
    if (serverFn === state.listToken) return state.listInterfaces;
    if (serverFn === state.saveToken) return state.saveMainserver;
    if (serverFn === state.upsertToken) return state.upsertInterface;
    if (serverFn === state.deleteToken) return state.deleteInterface;
    if (serverFn === state.testMailToken) return state.testMailInterface;
    throw new Error('Unexpected server function token');
  },
}));

vi.mock('../../lib/interfaces-api', () => ({
  checkDeepLInterfaceServerFn: state.deepLToken,
  deleteInstanceInterfaceServerFn: state.deleteToken,
  testMailInterfaceServerFn: state.testMailToken,
  listInstanceInterfacesServerFn: state.listToken,
  saveSvaMainserverInterfaceSettings: state.saveToken,
  upsertInstanceInterfaceServerFn: state.upsertToken,
}));

const mainserverEntry = {
  id: 'mainserver:de-musterhausen',
  instanceId: 'de-musterhausen',
  type: 'mainserver',
  name: 'SVA Mainserver',
  enabled: true,
  status: 'connected',
  lastCheckedAt: '2026-03-15T20:00:00.000Z',
  createdAt: '2026-03-15T20:00:00.000Z',
  updatedAt: '2026-03-15T20:00:00.000Z',
  config: {
    graphqlBaseUrl: 'https://mainserver.example/graphql',
    oauthTokenUrl: 'https://mainserver.example/oauth/token',
  },
} as const;

const s3Entry = {
  id: 's3-1',
  instanceId: 'de-musterhausen',
  type: 's3',
  name: 'Uploads',
  enabled: true,
  status: 'unknown',
  statusMessage: 'Pending health check',
  lastCheckedAt: '2026-03-15T20:01:00.000Z',
  createdAt: '2026-03-15T20:01:00.000Z',
  updatedAt: '2026-03-15T20:01:00.000Z',
  config: {
    endpoint: 'https://s3.example',
    region: 'eu-central-1',
    bucket: 'uploads',
    accessKeyId: 'key-1',
    secretAccessKey: '',
    forcePathStyle: false,
  },
} as const;

const supabaseEntry = {
  id: 'supabase-1',
  instanceId: 'de-musterhausen',
  type: 'supabase',
  name: 'Abfallkalender',
  enabled: true,
  status: 'unknown',
  statusMessage: 'Pending health check',
  lastCheckedAt: '2026-03-15T20:02:00.000Z',
  createdAt: '2026-03-15T20:02:00.000Z',
  updatedAt: '2026-03-15T20:02:00.000Z',
  config: {
    projectUrl: 'https://tenant.supabase.co',
    schemaName: 'public',
    databaseUrl: '',
    serviceRoleKey: '',
  },
} as const;

const mailTransportEntry = {
  id: 'mail-transport-1',
  instanceId: 'de-musterhausen',
  type: 'mailTransport',
  name: 'Zentraler Mailversand',
  enabled: true,
  status: 'unknown',
  statusMessage: 'Pending health check',
  lastCheckedAt: '2026-03-15T20:03:00.000Z',
  createdAt: '2026-03-15T20:03:00.000Z',
  updatedAt: '2026-03-15T20:03:00.000Z',
  config: {
    transportId: 'mail-transport-1',
    transportType: 'smtp',
    host: 'smtp.example.org',
    port: '587',
    securityMode: 'starttls',
    authMode: 'basic',
    username: 'mailer',
    defaultFromEmail: 'noreply@example.org',
    defaultFromName: 'Abfallservice',
    defaultReplyToEmail: 'service@example.org',
    maxBatchSize: '50',
    rateLimitPerMinute: '120',
  },
} as const;

const mapGeocodingEntry = {
  id: 'map-geocoding-1',
  instanceId: 'de-musterhausen',
  type: 'mapGeocoding',
  name: 'POI-Karte',
  enabled: true,
  status: 'unknown',
  apiKeyConfigured: true,
  statusMessage: 'Konfiguration gespeichert',
  lastCheckedAt: '2026-03-15T20:04:00.000Z',
  createdAt: '2026-03-15T20:04:00.000Z',
  updatedAt: '2026-03-15T20:04:00.000Z',
  config: {
    provider: 'geoapify',
    styleUrl: 'https://tiles.example/styles/osm-bright',
    autocompleteEnabled: true,
    geocodeEnabled: true,
    reverseGeocodeEnabled: true,
    suggestEndpoint: 'https://host.example/suggest',
    geocodeEndpoint: 'https://host.example/geocode',
    reverseGeocodeEndpoint: 'https://host.example/reverse',
    requestTimeoutMs: '3000',
    rateLimitPerMinute: '60',
    killSwitchEnabled: false,
  },
} as const;

const createListResponse = (
  entries: readonly unknown[],
  availableTypes: readonly (
    'deepl' | 'mainserver' | 's3' | 'supabase' | 'mailTransport' | 'mapGeocoding' | 'meilisearch'
  )[] = ['mainserver', 's3', 'supabase', 'mailTransport', 'mapGeocoding']
) => ({
  instanceId: 'de-musterhausen',
  availableTypes,
  entries,
});

describe('InterfacesPage', () => {
  beforeEach(() => {
    state.checkDeepL.mockReset();
    state.deleteInterface.mockReset();
    state.testMailInterface.mockReset();
    state.listInterfaces.mockReset();
    state.saveMainserver.mockReset();
    state.upsertInterface.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('retries the DeepL check without saving, preserves a changed name and reports a failed result refresh', async () => {
    const entry = {
      id: 'deepl-a',
      instanceId: 'de-musterhausen',
      type: 'deepl',
      name: 'DeepL',
      enabled: true,
      status: 'connected',
      apiKeyConfigured: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      config: {
        revision: 'r1',
        credentialRevision: 'k1',
        verifiedCredentialRevision: 'k1',
        plan: 'pro',
        englishVariant: 'en-GB',
        selectedLocales: [],
        availableLanguages: [
          { code: 'fr-FR', name: 'French', tagHandling: true },
          { code: 'fr-CA', name: 'French (Canadian)', tagHandling: true },
        ],
      },
    };
    state.listInterfaces.mockResolvedValue(createListResponse([entry], ['deepl']));
    state.checkDeepL
      .mockResolvedValueOnce({ ok: false, errorCode: 'deepl_rate_limited' })
      .mockResolvedValue({ ok: true });
    render(<InterfacesPage />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Bearbeiten' }))[0]!);
    const name = screen.getByLabelText('Anzeigename');
    fireEvent.change(name, { target: { value: 'Own DeepL' } });
    expect(
      (
        screen.getByRole('button', {
          name: /Verbindung (erneut )?prüfen/,
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
    fireEvent.click(screen.getByLabelText('Französisch'));
    fireEvent.change(screen.getByLabelText('Variante für Französisch'), {
      target: { value: 'fr-CA' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Verbindung (erneut )?prüfen/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Erneut versuchen' }));
    await waitFor(() => expect(state.checkDeepL).toHaveBeenCalledTimes(2));
    expect(state.upsertInterface).not.toHaveBeenCalled();
    expect((screen.getByLabelText('Anzeigename') as HTMLInputElement).value).toBe('Own DeepL');
    expect((screen.getByLabelText('Französisch') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Variante für Französisch') as HTMLSelectElement).value).toBe(
      'fr-CA'
    );
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull()
    );
    state.listInterfaces.mockRejectedValueOnce(new Error('refresh unavailable'));
    fireEvent.click(screen.getByRole('button', { name: /Verbindung (erneut )?prüfen/ }));
    expect(
      await screen.findByText(
        'Prüfung beendet, aber der aktuelle Schnittstellenstand konnte nicht geladen werden. Bitte erneut versuchen.'
      )
    ).toBeTruthy();
  });
  it('loads the interface table and saves mainserver settings through the dedicated endpoint', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry, s3Entry]));
    state.saveMainserver.mockResolvedValue({
      ...mainserverEntry.config,
      instanceId: 'de-musterhausen',
      providerKey: 'sva_mainserver',
      enabled: false,
    });

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Schnittstellen' })).toBeTruthy();
      expect(screen.getByText('2 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Bearbeiten' })[0]!);
    fireEvent.change(screen.getByLabelText('GraphQL Basis-URL'), {
      target: { value: 'https://next.example/graphql' },
    });
    fireEvent.change(screen.getByLabelText('OAuth Token-URL'), {
      target: { value: 'https://next.example/oauth/token' },
    });
    fireEvent.click(screen.getByRole('switch', { name: 'Aktiv' }));
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));

    await waitFor(() => {
      expect(state.saveMainserver).toHaveBeenCalledWith({
        data: {
          enabled: false,
          graphqlBaseUrl: 'https://next.example/graphql',
          oauthTokenUrl: 'https://next.example/oauth/token',
        },
      });
    });

    expect(state.upsertInterface).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Gespeichert' })).toBeTruthy();
    expect(screen.queryByText('Schnittstellen-Einstellungen wurden gespeichert.')).toBeNull();
  });

  it('shows a blocking load error instead of the empty state when the interfaces payload is malformed', async () => {
    state.listInterfaces
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(createListResponse([mainserverEntry]));

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('Schnittstellen konnten nicht geladen werden.')).toBeTruthy();
    });

    expect(screen.queryByText('0 Schnittstelle(n)')).toBeNull();
    expect(
      screen.queryByText('Für diese Instanz sind noch keine Schnittstellen hinterlegt.')
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Neu laden' }));

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });
  });

  it('creates an s3 interface through the picker dialog and upsert endpoint', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry]));
    state.upsertInterface.mockResolvedValue({
      ...s3Entry,
      config: { ...s3Entry.config, secretAccessKey: '' },
    });

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));
    fireEvent.click(screen.getByRole('radio', { name: /S3-kompatibler Object Storage/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));

    expect(screen.queryByText('Ein geheimer Zugangsschlüssel ist bereits hinterlegt.')).toBeNull();

    const textboxes = screen.getAllByRole('textbox');
    fireEvent.change(textboxes[0]!, { target: { value: 'Medien-S3' } });
    fireEvent.change(textboxes[1]!, { target: { value: 'https://s3.example' } });
    fireEvent.change(textboxes[3]!, { target: { value: 'media-bucket' } });
    fireEvent.change(textboxes[4]!, { target: { value: 'key-2' } });
    fireEvent.change(document.getElementById('s3-secret-key')!, { target: { value: 'secret-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));

    await waitFor(() => {
      expect(state.upsertInterface).toHaveBeenCalledWith({
        data: {
          instanceId: 'de-musterhausen',
          draft: expect.objectContaining({
            type: 's3',
            name: 'Medien-S3',
            config: expect.objectContaining({
              endpoint: 'https://s3.example',
              bucket: 'media-bucket',
              accessKeyId: 'key-2',
              secretAccessKey: 'secret-2',
            }),
          }),
        },
      });
    });
  });

  it('creates a mainserver interface through the picker dialog and dedicated endpoint', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([]));
    state.saveMainserver.mockResolvedValue({
      instanceId: 'de-musterhausen',
      providerKey: 'sva_mainserver',
      graphqlBaseUrl: 'https://mainserver.example/graphql',
      oauthTokenUrl: 'https://mainserver.example/oauth/token',
      enabled: true,
    });

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(
        screen.getByText('Für diese Instanz sind noch keine Schnittstellen hinterlegt.')
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));
    fireEvent.click(screen.getByRole('radio', { name: /SVA Mainserver/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));

    fireEvent.change(screen.getByLabelText('GraphQL Basis-URL'), {
      target: { value: 'https://mainserver.example/graphql' },
    });
    fireEvent.change(screen.getByLabelText('OAuth Token-URL'), {
      target: { value: 'https://mainserver.example/oauth/token' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));

    await waitFor(() => {
      expect(state.saveMainserver).toHaveBeenCalledWith({
        data: {
          enabled: true,
          graphqlBaseUrl: 'https://mainserver.example/graphql',
          oauthTokenUrl: 'https://mainserver.example/oauth/token',
        },
      });
    });

    expect(state.upsertInterface).not.toHaveBeenCalled();
  });

  it('creates a supabase interface through the picker dialog and upsert endpoint', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry]));
    state.upsertInterface.mockResolvedValue({
      ...supabaseEntry,
      config: { ...supabaseEntry.config, serviceRoleKey: '' },
    });

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));
    fireEvent.click(screen.getByRole('radio', { name: /Supabase/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));

    const textboxes = screen.getAllByRole('textbox');
    fireEvent.change(textboxes[0]!, { target: { value: 'Abfallkalender' } });
    fireEvent.change(textboxes[1]!, { target: { value: 'https://tenant.supabase.co' } });
    fireEvent.change(textboxes[2]!, { target: { value: 'waste' } });
    fireEvent.change(textboxes[3]!, { target: { value: 'postgres://db.example.local' } });
    fireEvent.change(document.getElementById('supabase-key')!, {
      target: { value: 'service-role-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));

    await waitFor(() => {
      expect(state.upsertInterface).toHaveBeenCalledWith({
        data: {
          instanceId: 'de-musterhausen',
          draft: expect.objectContaining({
            type: 'supabase',
            name: 'Abfallkalender',
            config: expect.objectContaining({
              projectUrl: 'https://tenant.supabase.co',
              schemaName: 'waste',
              databaseUrl: 'postgres://db.example.local',
              serviceRoleKey: 'service-role-1',
            }),
          }),
        },
      });
    });
  });

  it('creates a mail transport interface through the picker dialog and upsert endpoint', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry]));
    state.upsertInterface.mockResolvedValue({
      ...mailTransportEntry,
      config: { ...mailTransportEntry.config },
    });

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));
    fireEvent.click(screen.getByRole('radio', { name: /Mail-Transport/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));

    fireEvent.change(screen.getByLabelText('Anzeigename'), {
      target: { value: 'Zentraler Mailversand' },
    });
    fireEvent.change(screen.getByLabelText('Transport-ID'), {
      target: { value: 'mail-transport-1' },
    });
    fireEvent.change(screen.getByLabelText('SMTP-Host'), {
      target: { value: 'smtp.example.org' },
    });
    fireEvent.change(screen.getByLabelText('Port'), {
      target: { value: '587' },
    });
    fireEvent.change(screen.getByLabelText('Benutzername'), {
      target: { value: 'mailer' },
    });
    fireEvent.change(screen.getByLabelText('Passwort'), {
      target: { value: 'smtp-password' },
    });
    fireEvent.change(screen.getByLabelText('Standard-Absenderadresse'), {
      target: { value: 'noreply@example.org' },
    });
    fireEvent.change(screen.getByLabelText('Standard-Absendername'), {
      target: { value: 'Abfallservice' },
    });
    fireEvent.change(screen.getByLabelText('Standard-Reply-To'), {
      target: { value: 'service@example.org' },
    });
    fireEvent.change(screen.getByLabelText('Maximale Batch-Größe'), {
      target: { value: '50' },
    });
    fireEvent.change(screen.getByLabelText('Rate-Limit pro Minute'), {
      target: { value: '120' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));

    await waitFor(() => {
      expect(state.upsertInterface).toHaveBeenCalledWith({
        data: {
          instanceId: 'de-musterhausen',
          draft: expect.objectContaining({
            type: 'mailTransport',
            name: 'Zentraler Mailversand',
            config: expect.objectContaining({
              transportId: 'mail-transport-1',
              host: 'smtp.example.org',
              port: '587',
              securityMode: 'starttls',
              authMode: 'basic',
              username: 'mailer',
              password: 'smtp-password',
              defaultFromEmail: 'noreply@example.org',
              defaultFromName: 'Abfallservice',
              defaultReplyToEmail: 'service@example.org',
              maxBatchSize: '50',
              rateLimitPerMinute: '120',
            }),
          }),
        },
      });
    });
  });

  it('creates a map geocoding interface through the picker dialog and upsert endpoint', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry]));
    state.upsertInterface.mockResolvedValue({
      ...mapGeocodingEntry,
      config: { ...mapGeocodingEntry.config },
    });

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));
    fireEvent.click(screen.getByRole('radio', { name: /Karte & Geocoding/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));

    fireEvent.change(screen.getByLabelText('Anzeigename'), {
      target: { value: 'POI-Karte' },
    });
    fireEvent.change(screen.getByLabelText('Style-URL'), {
      target: { value: 'https://tiles.example/styles/poi' },
    });
    fireEvent.change(screen.getByLabelText('Suggest-Endpoint'), {
      target: { value: 'https://host.example/suggest' },
    });
    fireEvent.change(screen.getByLabelText('Geocode-Endpoint'), {
      target: { value: 'https://host.example/geocode' },
    });
    fireEvent.change(screen.getByLabelText('Reverse-Geocode-Endpoint'), {
      target: { value: 'https://host.example/reverse' },
    });
    fireEvent.change(screen.getByLabelText('API-Key'), {
      target: { value: 'geoapify-key' },
    });
    fireEvent.change(screen.getByLabelText('Timeout in ms'), {
      target: { value: '2500' },
    });
    fireEvent.change(screen.getByLabelText('Rate-Limit pro Minute'), {
      target: { value: '90' },
    });
    fireEvent.click(screen.getByLabelText('Kill-Switch aktivieren'));
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));

    await waitFor(() => {
      expect(state.upsertInterface).toHaveBeenCalledWith({
        data: {
          instanceId: 'de-musterhausen',
          draft: expect.objectContaining({
            type: 'mapGeocoding',
            name: 'POI-Karte',
            config: expect.objectContaining({
              styleUrl: 'https://tiles.example/styles/poi',
              suggestEndpoint: 'https://host.example/suggest',
              geocodeEndpoint: 'https://host.example/geocode',
              reverseGeocodeEndpoint: 'https://host.example/reverse',
              apiKey: 'geoapify-key',
              requestTimeoutMs: '2500',
              rateLimitPerMinute: '90',
              killSwitchEnabled: true,
            }),
          }),
        },
      });
    });
  });

  it('does not offer provider API mail transports in the dialog before runtime support exists', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry]));

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));
    fireEvent.click(screen.getByRole('radio', { name: /Mail-Transport/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));

    expect(screen.queryByLabelText('Transporttyp')).toBeNull();
  });

  it('shows the persisted healthcheck message below the interface status', async () => {
    state.listInterfaces.mockResolvedValue(
      createListResponse([
        {
          ...supabaseEntry,
          status: 'error',
          statusMessage:
            'Die Datenbankverbindung wurde abgelehnt. Benutzername oder Passwort der DB-URL sind falsch.',
        },
      ])
    );

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(
        screen.getAllByText(
          'Die Datenbankverbindung wurde abgelehnt. Benutzername oder Passwort der DB-URL sind falsch.'
        ).length
      ).toBeGreaterThan(0);
    });
  });

  it('translates map-geocoding healthcheck error codes instead of rendering persisted server copy', async () => {
    state.listInterfaces.mockResolvedValue(
      createListResponse([
        {
          ...mapGeocodingEntry,
          status: 'error',
          errorCode: 'map_geocoding_auth_failed',
          statusMessage: 'Der Geoapify-API-Key wurde abgelehnt.',
        },
      ])
    );

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.queryAllByText('Der Geoapify-API-Key wurde abgelehnt.')).toHaveLength(0);
      expect(
        screen.getAllByText('Der Geoapify-API-Key ist ungültig oder nicht berechtigt.').length
      ).toBeGreaterThan(0);
    });
  });

  it('shows a configured status for a stored Geoapify key before a successful healthcheck', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mapGeocodingEntry]));

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Eingerichtet').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('Unbekannt')).toBeNull();
  });

  it('renders endpoint and status fallbacks for disabled interfaces and SMTP transports', async () => {
    state.listInterfaces.mockResolvedValue(
      createListResponse([
        {
          ...mainserverEntry,
          id: 'mainserver-disabled',
          enabled: false,
          status: 'disabled',
          lastCheckedAt: undefined,
          config: {
            graphqlBaseUrl: '',
            oauthTokenUrl: mainserverEntry.config.oauthTokenUrl,
          },
        },
        {
          ...mailTransportEntry,
          id: 'mail-smtp',
          status: 'error',
          config: {
            ...mailTransportEntry.config,
            host: 'smtp.mail.example',
          },
        },
      ])
    );

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('2 Schnittstelle(n)')).toBeTruthy();
    });

    expect(screen.getAllByText('smtp.mail.example').length).toBeGreaterThan(0);
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Deaktiviert').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Fehler').length).toBeGreaterThan(0);
  });

  it('shows SMTP acceptance and a safe SMTP error for manual mail tests', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mailTransportEntry]));
    state.testMailInterface
      .mockResolvedValueOnce({ status: 'sent', recipient: 'actor@example.test' })
      .mockResolvedValueOnce({ status: 'failed', reason: 'authentication' });

    render(<InterfacesPage />);
    await screen.findAllByRole('button', { name: 'Test-E-Mail an mich senden' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Test-E-Mail an mich senden' })[0]!);
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('actor@example.test');
    });
    expect(state.testMailInterface).toHaveBeenCalledWith({
      data: { instanceId: 'de-musterhausen', id: 'mail-transport-1', locale: 'de' },
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Test-E-Mail an mich senden' })[0]!);
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Anmeldung abgelehnt');
    });
  });

  it('does not offer the SMTP test for a provider API mail transport', async () => {
    state.listInterfaces.mockResolvedValue(
      createListResponse([
        {
          ...mailTransportEntry,
          config: { ...mailTransportEntry.config, transportType: 'provider_api' },
        },
      ])
    );

    render(<InterfacesPage />);
    await screen.findAllByText('Zentraler Mailversand');
    expect(screen.queryByRole('button', { name: 'Test-E-Mail an mich senden' })).toBeNull();
  });

  it('closes picker and edit dialogs through their cancel actions', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry]));

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Bearbeiten' })[0]!);
    expect(screen.getByRole('button', { name: 'Einstellungen speichern' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Einstellungen speichern' })).toBeNull();
    });
  });

  it('does not offer supabase in the picker when the waste-management module is unavailable', async () => {
    state.listInterfaces.mockResolvedValue(
      createListResponse([mainserverEntry], ['mainserver', 's3', 'mailTransport', 'mapGeocoding'])
    );

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));

    expect(screen.queryByRole('radio', { name: /Supabase/i })).toBeNull();
    const mainserverRadio = screen.getByRole('radio', { name: /SVA Mainserver/i });
    expect(mainserverRadio).toBeTruthy();
    expect(mainserverRadio.closest('label')?.getAttribute('aria-labelledby')).toBe(
      'interface-type-mainserver-title'
    );
    expect(screen.getByRole('radio', { name: /S3-kompatibler Object Storage/i })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Mail-Transport/i })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Karte & Geocoding/i })).toBeTruthy();
  });

  it('keeps the whole picker card clickable through the description text', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry]));

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));
    fireEvent.click(document.getElementById('interface-type-supabase-description')!);

    expect((screen.getByRole('radio', { name: /Supabase/i }) as HTMLInputElement).checked).toBe(
      true
    );
  });

  it('opens the Meilisearch fields from the tenant interface picker', async () => {
    state.listInterfaces.mockResolvedValue(
      createListResponse([mainserverEntry], ['mainserver', 'meilisearch'])
    );
    render(<InterfacesPage />);
    await screen.findByText('1 Schnittstelle(n)');
    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Meilisearch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(screen.getByLabelText('HTTPS-Adresse des Suchdienstes').getAttribute('type')).toBe(
      'url'
    );
    expect(screen.getByLabelText('Gemeinde-IDs (durch Kommas getrennt)')).toBeTruthy();
    expect(screen.getByLabelText('Suchschlüssel oder Tenant-Token').getAttribute('type')).toBe(
      'password'
    );
  });

  it('deletes non-mainserver interfaces through the destructive confirm dialog', async () => {
    let finishRefresh!: (value: ReturnType<typeof createListResponse>) => void;
    state.listInterfaces
      .mockResolvedValueOnce(createListResponse([mainserverEntry, s3Entry]))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishRefresh = resolve;
        })
      );
    state.deleteInterface.mockResolvedValue({ deleted: true });

    render(
      <StudioTableQueryProvider scope={1}>
        <InterfacesPage />
      </StudioTableQueryProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('2 Schnittstelle(n)')).toBeTruthy();
    });

    const interfacesTable = screen.getByRole('table', { name: 'Schnittstellen der Instanz' });
    const s3Row = within(interfacesTable).getByRole('cell', { name: 'Uploads' }).closest('tr');
    expect(s3Row).toBeTruthy();
    fireEvent.click(within(s3Row!).getByRole('button', { name: 'Löschen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }));

    await waitFor(() => expect(state.listInterfaces).toHaveBeenCalledTimes(2));
    expect(interfacesTable.isConnected).toBe(true);
    expect(s3Row?.isConnected).toBe(false);
    expect(screen.queryByText('Schnittstellen werden geladen ...')).toBeNull();
    finishRefresh(createListResponse([mainserverEntry]));

    await waitFor(() => {
      expect(state.deleteInterface).toHaveBeenCalledWith({
        data: { id: 's3-1', instanceId: 'de-musterhausen' },
      });
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Neue Schnittstelle' })
      );
    });
  });

  it('keeps a successful deletion when the subsequent list refresh fails', async () => {
    state.listInterfaces
      .mockResolvedValueOnce(createListResponse([mainserverEntry, s3Entry]))
      .mockRejectedValueOnce(new Error('refresh failed'));
    state.deleteInterface.mockResolvedValue({ deleted: true });

    render(
      <StudioTableQueryProvider scope={1}>
        <InterfacesPage />
      </StudioTableQueryProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('2 Schnittstelle(n)')).toBeTruthy();
    });

    const interfacesTable = screen.getByRole('table', { name: 'Schnittstellen der Instanz' });
    const s3Row = within(interfacesTable).getByRole('cell', { name: 'Uploads' }).closest('tr');
    fireEvent.click(within(s3Row!).getByRole('button', { name: 'Bearbeiten' }));
    expect(screen.getByText('Schnittstelle bearbeiten')).toBeTruthy();
    fireEvent.click(within(s3Row!).getByRole('button', { name: 'Löschen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }));

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(screen.getByText('Schnittstelle gelöscht')).toBeTruthy();
      expect(
        screen.getByText(
          'Die Schnittstelle wurde gelöscht, die Liste konnte aber nicht aktualisiert werden. Bitte neu laden.'
        )
      ).toBeTruthy();
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Neue Schnittstelle' })
      );
    });
    expect(screen.queryByRole('cell', { name: 'Uploads' })).toBeNull();
    expect(screen.getByRole('table', { name: 'Schnittstellen der Instanz' })).toBe(interfacesTable);
    expect(within(interfacesTable).getByRole('row', { name: /SVA Mainserver/ })).toBeTruthy();
    expect(screen.queryByText('Schnittstelle bearbeiten')).toBeNull();
    expect(screen.queryByText('Die Schnittstelle konnte nicht gelöscht werden.')).toBeNull();
  });

  it('deletes the mainserver interface through the destructive confirm dialog', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry]));
    state.deleteInterface.mockResolvedValue({ deleted: true });

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });

    const interfacesTable = screen.getByRole('table', { name: 'Schnittstellen der Instanz' });
    const mainserverRow = within(interfacesTable)
      .getAllByRole('cell', { name: 'SVA Mainserver' })[0]
      ?.closest('tr');
    expect(mainserverRow).toBeTruthy();
    fireEvent.click(within(mainserverRow!).getByRole('button', { name: 'Löschen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }));

    await waitFor(() => {
      expect(state.deleteInterface).toHaveBeenCalledWith({
        data: { id: 'mainserver:de-musterhausen', instanceId: 'de-musterhausen' },
      });
    });
  });

  it('shows the translated backend error when the backend rejects an invalid interface mutation', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry]));
    state.upsertInterface
      .mockRejectedValueOnce(new Error('interface_type_change_not_supported'))
      .mockResolvedValueOnce(s3Entry);

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('1 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Neue Schnittstelle' }));
    fireEvent.click(screen.getByRole('radio', { name: /S3-kompatibler Object Storage/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));

    const textboxes = screen.getAllByRole('textbox');
    fireEvent.change(textboxes[0]!, { target: { value: 'Medien-S3' } });
    fireEvent.change(textboxes[1]!, { target: { value: 'https://s3.example' } });
    fireEvent.change(textboxes[3]!, { target: { value: 'media-bucket' } });
    fireEvent.change(textboxes[4]!, { target: { value: 'key-2' } });
    fireEvent.change(document.getElementById('s3-secret-key')!, { target: { value: 'secret-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));

    await waitFor(() => {
      expect(
        screen.getByText(
          'Der Typ einer vorhandenen Schnittstelle kann nicht nachträglich geändert werden.'
        )
      ).toBeTruthy();
    });

    const errorAlert = screen.getByRole('alert');
    expect(errorAlert.textContent).toContain(
      'Der Typ einer vorhandenen Schnittstelle kann nicht nachträglich geändert werden.'
    );
    fireEvent.click(within(errorAlert).getByRole('button', { name: 'Erneut versuchen' }));

    await waitFor(() => {
      expect(state.upsertInterface).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('button', { name: 'Gespeichert' })).toBeTruthy();
    });
    expect(
      screen.queryByText(
        'Der Typ einer vorhandenen Schnittstelle kann nicht nachträglich geändert werden.'
      )
    ).toBeNull();
  });

  it('shows translated load errors before any mutation interaction', async () => {
    state.listInterfaces.mockRejectedValue(new Error('interface_instance_mismatch'));

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(
        screen.getByText(
          'Die gewählte Schnittstelle gehört nicht zur aktuellen Instanz und konnte nicht geändert werden.'
        )
      ).toBeTruthy();
    });

    expect(state.saveMainserver).not.toHaveBeenCalled();
    expect(state.upsertInterface).not.toHaveBeenCalled();
  });

  it('updates an existing s3 interface through the generic endpoint with its existing id', async () => {
    state.listInterfaces.mockResolvedValue(
      createListResponse([mainserverEntry, { ...s3Entry, secretAccessKeyConfigured: true }])
    );
    state.upsertInterface.mockResolvedValue({
      ...s3Entry,
      name: 'Uploads aktualisiert',
      config: { ...s3Entry.config, secretAccessKey: '' },
    });

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('2 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Bearbeiten' })[1]!);
    const secretField = screen.getByLabelText<HTMLInputElement>('Secret Access Key');
    expect(secretField.value).toBe('');
    expect(secretField.getAttribute('aria-describedby')).toBe('s3-secret-key-hint');
    expect(screen.getByText('Ein geheimer Zugangsschlüssel ist bereits hinterlegt.')).toBeTruthy();
    expect(
      screen.getByText('Lassen Sie das Feld leer, um den hinterlegten Schlüssel beizubehalten.')
    ).toBeTruthy();
    fireEvent.change(screen.getByDisplayValue('Uploads'), {
      target: { value: 'Uploads aktualisiert' },
    });
    fireEvent.change(secretField, {
      target: { value: 'rotated-secret' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));

    await waitFor(() => {
      expect(state.upsertInterface).toHaveBeenCalledWith({
        data: {
          instanceId: 'de-musterhausen',
          existingId: 's3-1',
          draft: expect.objectContaining({
            type: 's3',
            name: 'Uploads aktualisiert',
            config: expect.objectContaining({
              secretAccessKey: 'rotated-secret',
            }),
          }),
        },
      });
    });
  });

  it('shows a specific save error when an existing s3 secret can no longer be decrypted', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry, s3Entry]));
    state.upsertInterface.mockRejectedValue(new Error('secret_unreadable'));

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('2 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Bearbeiten' })[1]!);
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));

    await waitFor(() => {
      expect(
        screen.getByText(
          'Das gespeicherte Secret der Schnittstelle konnte serverseitig nicht mehr gelesen werden. Bitte den Secret-Wert neu eintragen und erneut speichern.'
        )
      ).toBeTruthy();
    });
  });

  it('shows a save error when deletion reports no removed interface', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry, s3Entry]));
    state.deleteInterface.mockRejectedValue(new Error('interface_not_found'));

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('2 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }));

    await waitFor(() => {
      expect(
        screen.getByText('Die gewählte Schnittstelle wurde nicht gefunden oder bereits entfernt.')
      ).toBeTruthy();
    });
  });

  it('shows the translated not-found error when deletion resolves without removing a record', async () => {
    state.listInterfaces.mockResolvedValue(createListResponse([mainserverEntry, s3Entry]));
    state.deleteInterface.mockResolvedValue({ deleted: false });

    render(<InterfacesPage />);

    await waitFor(() => {
      expect(screen.getByText('2 Schnittstelle(n)')).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }));

    await waitFor(() => {
      expect(
        screen.getByText('Die gewählte Schnittstelle wurde nicht gefunden oder bereits entfernt.')
      ).toBeTruthy();
    });
  });
});
