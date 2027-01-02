import { MainserverApiError } from '@sva/plugin-sdk';
import React from 'react';
import { StudioEditorLeaveGuardProvider } from '@sva/studio-ui-react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pluginViewBindings } from '../src/index.js';

const mocks = vi.hoisted(() => ({
  id: crypto.randomUUID(),
  image: {
    id: '789e6059-f394-486c-b378-ad1a15bc66e1',
    title: 'Garten',
    fileName: 'garden.jpg',
    storageKey: 'originals/garden.jpg',
    mimeType: 'image/jpeg',
    visibility: 'public',
    uploadStatus: 'processed',
    processingStatus: 'ready',
    metadata: { title: 'Garten', altText: 'Beete' },
  },
  delivery: {
    isPublicUrl: true,
    deliveryUrl: 'https://example.test/originals/789e6059-f394-486c-b378-ad1a15bc66e1.jpg',
  },
  config: vi.fn(async () => ({ killSwitchEnabled: false, styleUrl: 'https://test.example/map' })),
  options: null as null | {
    latitude: string;
    longitude: string;
    onCoordinatesChange: (point: { latitude: string; longitude: string }) => void;
  },
  navigate: vi.fn(),
  request: vi.fn(),
  access: {
    isResolved: true,
    assignedModules: ['measurement-stations'],
    permissionActions: ['measurement-stations.create'],
  },
}));
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => mocks.navigate,
  useParams: () => ({ contentId: mocks.id }),
  useSearch: () => ({ q: 'Park', page: 1, pageSize: 25 }),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock('@sva/plugin-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/plugin-sdk')>()),
  usePluginTranslation: () => (key: string) => key,
  getHostMediaDelivery: async () => mocks.delivery,
  getHostMapGeocodingConfig: mocks.config,
  readSessionAccessSnapshot: () => mocks.access,
  requestMainserverJson: mocks.request,
  fetchIamContentHistory: async () => [],
}));
vi.mock('@sva/plugin-sdk/content-media', async (load) => {
  const actual = await load<typeof import('@sva/plugin-sdk/content-media')>();
  return {
    ...actual,
    useContentMediaTranslation: () => (key: string) => key,
    listHostMediaAssets: async () => [
      mocks.image,
      { ...mocks.image, id: 'svg', mimeType: 'image/svg+xml' },
    ],
    contentMediaPickerLibrary: {
      ...actual.contentMediaPickerLibrary,
      getAsset: async () => mocks.image,
      getDelivery: async () => mocks.delivery,
    },
  };
});
vi.mock('@sva/studio-ui-react', async (original) => ({
  ...(await original<typeof import('@sva/studio-ui-react')>()),
  StudioLocationMap: (options: typeof mocks.options) => {
    mocks.options = options;
    return null;
  },
}));
vi.mock('maplibre-gl', () => ({ setWorkerUrl: vi.fn() }));
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: 'worker.js' }));
const Create = pluginViewBindings[1].component;
it('saves a municipal draft with CSRF and idempotency, then opens the saved record', async () => {
  const id = crypto.randomUUID();
  mocks.request.mockImplementation(async ({ url, init }) =>
    url === '/api/v1/iam/contents'
      ? {
          data: {
            ...JSON.parse(init.body),
            id,
            currentRevisionRef: 'new',
            access: { canUpdate: true },
          },
        }
      : { data: null }
  );
  render(<Create />);
  for (const [field, value] of Object.entries({
    name: 'Testfeld',
    network: 'Pilot',
    latitude: '52,3',
    longitude: '12',
  })) {
    fireEvent.change(screen.getByLabelText(new RegExp(field, 'i')), { target: { value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'actions.create' }));
  await waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith(expect.objectContaining({ params: { id } }))
  );
  const { init } = mocks.request.mock.calls[0][0];
  expect(init.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
  expect(init.headers.get('Idempotency-Key')).toBeTruthy();
  expect(JSON.parse(init.body)).toEqual({
    title: 'Testfeld',
    contentType: 'measurement-stations.station',
    status: 'draft',
    payload: { latitude: 52.3, longitude: 12, network: 'Pilot', description: '' },
  });
});
it('does not expose save or device controls to a read-only account', () => {
  mocks.access.permissionActions = ['measurement-stations.read'];
  render(<Create />);
  expect(screen.queryByRole('button', { name: 'actions.create' })).toBeNull();
  expect(screen.getByText('readOnly')).toBeTruthy();
  expect(screen.queryByText('devices')).toBeNull();
});

import { Profile } from '../src/sensors.js';
it('previews the depth before submitting one explicit soil change', () => {
  const apply = vi.fn();
  const item = {
    id: crypto.randomUUID(),
    label: 'Stadtpark',
    visible: true,
    values: [
      {
        channel: 'Bodenfeuchte_30cm',
        depth: 30,
        value: 14,
        timestamp: 123,
        soil: 'Ss',
        humus: 'h2',
        unit: 'Vol.-%' as const,
      },
    ],
  };
  const { rerender } = render(<Profile item={item} apply={apply} />);
  fireEvent.change(screen.getByLabelText(/soil.*30/), { target: { value: 'Sl3' } });
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /applySoil/ }));
  expect(apply).toHaveBeenCalledWith({ field: 'Bodenart_30cm', expected: 'Ss', target: 'Sl3' });
  const deep = {
    ...item,
    values: item.values.map((v) => ({ ...v, depth: 80, channel: 'Bodenfeuchte_80cm' })),
  };
  rerender(<Profile item={deep} apply={apply} />);
  fireEvent.change(screen.getByLabelText(/soil.*80/), { target: { value: 'Sl3' } });
  expect(screen.queryByRole('button', { name: /applySoil/ })).toBeNull();
  rerender(<Profile item={item} />);
  expect(screen.queryByRole('button', { name: /applySoil/ })).toBeNull();
});

import { MapPage, Settings } from '../src/network.js';
import { StationList } from '../src/list.js';
import { ChooseDevice } from '../src/sensors.js';
const Detail = pluginViewBindings[0].component;
const station = {
  id: mocks.id,
  title: 'Park',
  contentType: 'measurement-stations.station',
  currentRevisionRef: 'rev1',
  access: { canUpdate: true },
  payload: { network: 'Pilot', description: '', latitude: 52, longitude: 12 },
};
const device = {
  id: crypto.randomUUID(),
  label: 'Park',
  visible: false,
  latitude: 52,
  longitude: 12,
  values: [
    {
      channel: 'Bodenfeuchte_30cm',
      timestamp: 42,
      value: 14,
      soil: 'Ss',
      humus: 'h2',
      unit: 'Vol.-%' as const,
      depth: 30,
    },
    { channel: 'Lufttemperatur', timestamp: Date.now(), value: 0, unit: '°C' as const },
  ],
};
const assigned = {
  snapshot: device,
  writable: true,
  pending: false,
  observedAt: new Date().toISOString(),
  staleHours: 24,
  lastExport: { visible: false, timestamp: 1000 },
};
const connection = { id: 'a', name: 'Wasserkarte' };
const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(new RegExp(label, 'i')), { target: { value } });
beforeEach(() => {
  mocks.request.mockReset();
  mocks.navigate.mockReset();
  mocks.access.permissionActions = ['create', 'update', 'assign', 'publish'].map(
    (x) => 'measurement-stations.' + x
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function serve(binding: unknown = assigned) {
  mocks.request.mockImplementation(async ({ url, init }) => {
    if (url.includes('contents'))
      return { data: { ...station, ...(init.body ? JSON.parse(init.body) : {}) } };
    if (url.endsWith('devices')) return { data: { network: 'Pilot', devices: [device] } };
    if (url.includes('assignment?')) return { data: binding };
    if (url.endsWith('assignment')) return { data: device };
    if (url.endsWith('change')) return { data: { visible: true, timestamp: 1000 } };
    throw Error('unexpected path');
  });
}
it.each([
  ['forbidden', 'accessDenied'],
  ['http_503', 'sourceError'],
])('distinguishes %s from an unconfirmed map state', async (code, message) => {
  mocks.request.mockImplementation(async ({ url }) => {
    if (url.includes('assignment?')) throw new MainserverApiError(code);
    return { data: station };
  });
  render(<Detail />);
  await screen.findByText('Park');
  fireEvent.click(screen.getByRole('tab', { name: 'publication' }));
  await screen.findByText(message);
  expect(screen.queryByText('unknown')).toBeNull();
  expect(screen.queryByText('locked')).toBeNull();
});

it('loads the bound device, refreshes it and publishes against the stored revision', async () => {
  serve();
  render(<Detail />);
  await screen.findByText('Park');
  await waitFor(() =>
    expect(screen.getByDisplayValue('Pilot').hasAttribute('readonly')).toBe(true)
  );
  fireEvent.click(screen.getByRole('tab', { name: 'sensors' }));
  await screen.findByRole('button', { name: 'refresh' });
  click('refresh');
  await waitFor(() =>
    expect(mocks.request.mock.calls.filter(([r]) => r.url.includes('assignment?')).length).toBe(2)
  );
  await waitFor(() =>
    expect(screen.getByDisplayValue('Pilot').hasAttribute('readonly')).toBe(true)
  );
  fireEvent.click(screen.getByRole('tab', { name: 'publication' }));
  click('showStation');
  expect(await screen.findByText('confirmedOn')).toBeTruthy();
  const request = mocks.request.mock.calls.find(([r]) => r.url.endsWith('change'))?.[0];
  expect(JSON.parse(request.init.body)).toEqual({
    id: station.id,
    revision: 'rev1',
    change: { field: 'map', expected: false, target: true },
  });
});
it('recovers a pending receipt and reports an unavailable source', async () => {
  serve({ ...assigned, pending: true });
  render(<Detail />);
  await screen.findByText('unconfirmed');
  mocks.request.mockRejectedValueOnce(Error('unavailable'));
  click('checkChange');
  await waitFor(() => expect(mocks.request.mock.calls.length).toBeGreaterThan(4));
  expect(JSON.parse(mocks.request.mock.calls[2][0].init.body).change).toBeNull();
});
it('preserves local edits on failure and sends an optimistic update after discard', async () => {
  serve();
  render(<Detail />);
  await screen.findByDisplayValue('Park');
  await waitFor(() =>
    expect(screen.getByDisplayValue('Pilot').hasAttribute('readonly')).toBe(true)
  );
  change('description', 'First');
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  click('cancel');
  expect(screen.getByDisplayValue('Park')).toBeTruthy();
  change('description', 'Second');
  mocks.request.mockRejectedValueOnce(Error('offline'));
  click('actions.update');
  await screen.findByText('error');
  expect(screen.getByDisplayValue('Second')).toBeTruthy();
  click('actions.update');
  await screen.findByText('actions.saved');
  const request = mocks.request.mock.calls.at(-1)?.[0];
  expect(request.init.method).toBe('PATCH');
  expect(request.init.headers.get('If-Match')).toBe('"rev1"');
});
it('rejects mismatched details', async () => {
  mocks.request.mockResolvedValue({ data: { ...station, id: crypto.randomUUID() } });
  render(<Detail />);
  await screen.findByText('error');
});
it.each([true, false])(
  'imports coordinates and reports whether the binding succeeded (%s)',
  async (ok) => {
    serve(null);
    render(<Create />);
    click('devices');
    await screen.findByText(/Park ·/);
    change('choose', device.id);
    click('import');
    await screen.findByDisplayValue('Park');
    expect(screen.getByDisplayValue('52')).toBeTruthy();
    if (!ok)
      mocks.request
        .mockResolvedValueOnce({ data: station })
        .mockRejectedValueOnce(Error('conflict'));
    click('actions.create');
    if (ok) await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
    else await screen.findByText('partial');
    expect(mocks.request.mock.calls.some(([r]) => r.url.endsWith('assignment'))).toBe(true);
  }
);
it('supports retrying an empty or unavailable inventory and shows assignment conflicts', async () => {
  serve();
  mocks.request
    .mockRejectedValueOnce(Error())
    .mockResolvedValueOnce({ data: { network: 'Pilot', devices: [] } });
  render(
    <ChooseDevice
      importing={false}
      onPick={async () => {
        throw Error();
      }}
    />
  );
  click('devices');
  await screen.findByText('sourceError');
  click('devices');
  await screen.findByText('noDevices');
  click('devices');
  await screen.findByText(/Park ·/);
  change('choose', device.id);
  click('assign');
  await screen.findByText('conflict');
});
it('checks and persists the network and validates retention hours', async () => {
  mocks.request.mockResolvedValue({ data: { connection, network: null } });
  render(<Settings />);
  await screen.findByDisplayValue('Wasserkarte');
  change('network', 'Pilot');
  change('hours', '48');
  mocks.request.mockRejectedValueOnce(Error());
  click('check');
  await screen.findByText('sourceError');
  click('check');
  await screen.findByText('verified');
  expect(JSON.parse(mocks.request.mock.calls[1][0].init.body)).toEqual({
    interfaceId: 'a',
    name: 'Pilot',
    staleHours: 48,
  });
});
it('distinguishes missing connections and unreachable settings', async () => {
  mocks.request
    .mockResolvedValueOnce({ data: { connection: null, network: null } })
    .mockRejectedValueOnce(Error());
  render(<Settings />);
  await screen.findByText('noConnection');
  cleanup();
  render(<Settings />);
  await screen.findByText('sourceError');
});
it('shows only verified counts and an external map link', async () => {
  const data = { network: 'Pilot', url: 'https://demo.example', count: 3, timestamp: 12 };
  mocks.request
    .mockResolvedValueOnce({ data })
    .mockResolvedValueOnce({ data: null })
    .mockRejectedValueOnce(Error());
  render(<MapPage />);
  await screen.findByText(/cache · 3/);
  expect(screen.getByRole('link').getAttribute('href')).toBe(data.url);
  cleanup();
  render(<MapPage />);
  await screen.findByText('unknown');
  cleanup();
  render(<MapPage />);
  await screen.findByText('sourceError');
});
it('shows station health and retains the type when filtering and paging', () => {
  const item = {
    id: station.id,
    title: station.title,
    contentType: station.contentType,
    payload: station.payload,
    instanceId: 'test',
    author: 'Pilot',
    authorDisplayMode: 'organization',
    createdBy: 'actor',
    updatedBy: 'actor',
    createdAt: assigned.observedAt,
    updatedAt: assigned.observedAt,
    historyRef: 'history',
    status: 'draft',
    validationState: 'valid',
  } as const;
  const data = {
    items: [
      item,
      {
        ...item,
        id: crypto.randomUUID(),
        title: 'Bach',
        payload: { network: 'Pilot', measurementHealth: { latest: 42, oldest: 42, hours: 1 } },
      },
    ],
    pagination: { page: 1, pageSize: 25, total: 60 },
    isTotalFinal: true,
    isLoading: false,
    retry: vi.fn(),
  };
  const view = render(<StationList />);
  expect(screen.getByText('loading')).toBeTruthy();
  view.rerender(<StationList contentList={data} />);
  expect(screen.getAllByText('Bach')[0]).toBeTruthy();
  expect(screen.getAllByText('stale')[0]).toBeTruthy();
  change('search', 'Bach');
  expect(mocks.navigate.mock.calls[0][0].search({})).toMatchObject({
    q: 'Bach',
    page: 1,
    type: station.contentType,
  });
  change('pageSize', '50');
  expect(mocks.navigate.mock.calls[1][0].search({})).toMatchObject({ pageSize: 50 });
  click('next');
  expect(mocks.navigate.mock.calls[2][0].search({})).toMatchObject({ page: 2 });
});

it('keeps the marker, manual coordinates, media and private details in the draft until save', async () => {
  serve();
  mocks.access.permissionActions.push('media.read', 'media.reference.manage');
  const guards = new Set<() => boolean>();
  const shouldWarn = () => Array.from(guards).some((check) => check());
  render(
    <StudioEditorLeaveGuardProvider
      register={(check) => {
        guards.add(check);
        return () => {
          guards.delete(check);
        };
      }}
    >
      <Detail />
    </StudioEditorLeaveGuardProvider>
  );
  await screen.findByText('Park');
  await waitFor(() => expect(mocks.options).toBeTruthy());
  change('latitude', '91');
  change('longitude', '-181');
  expect(mocks.options?.latitude).toBeUndefined();
  expect(mocks.options?.longitude).toBeUndefined();
  expect(screen.getByDisplayValue('91')).toBeTruthy();
  change('latitude', '51,2');
  expect(mocks.options?.latitude).toBe('51.2');
  act(() => mocks.options?.onCoordinatesChange({ latitude: '52.3', longitude: '12.6' }));
  expect(screen.getByDisplayValue('52.3')).toBeTruthy();
  const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
  tab('editorial');
  change('usage', 'AG');
  change('vegetation', 'Salat');
  change('guidance', 'Demo');
  expect(shouldWarn()).toBe(true);
  const sync = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response('{}', { status: 503 }))
    .mockResolvedValueOnce(new Response('{"data":{}}'));
  const selectImage = async () => {
    click('messages.mediaPickerTitle');
    fireEvent.click(await screen.findByRole('button', { name: 'actions.selectImage' }));
    fireEvent.click(await screen.findByRole('button', { name: 'messages.mediaPickerUseMedia' }));
    await screen.findByDisplayValue('Beete');
    expect((await screen.findByAltText('Beete')).getAttribute('src')).toBe(
      mocks.delivery.deliveryUrl
    );
  };
  await selectImage();
  click('picker.removeFromContent');
  expect(screen.queryByDisplayValue('Beete')).toBeNull();
  await selectImage();
  change('photoAlt', '');
  expect(screen.getByText('invalidAlt')).toBeTruthy();
  change('photoAlt', 'Hochbeete');
  tab('operations');
  expect(screen.getByRole('option', { name: 'active' })).toBeTruthy();
  change('^operation$', 'service');
  change('^sensor$', 'S1');
  change('^installation$', '2026');
  change('^maintenance$', 'internal');
  expect(mocks.request.mock.calls.some(([r]) => r.init.method === 'PATCH')).toBe(false);
  click('actions.update');
  await waitFor(() =>
    expect(mocks.request.mock.calls.some(([r]) => r.init.method === 'PATCH')).toBe(true)
  );
  await screen.findByText('referencePending');
  expect(shouldWarn()).toBe(true);
  expect(JSON.parse(String(sync.mock.calls[0][1]?.body))).toMatchObject({
    targetType: station.contentType,
    targetId: station.id,
    references: [{ assetId: mocks.image.id, role: 'image' }],
  });
  const retry = button('retryPhoto');
  act(() => {
    retry.click();
    retry.click();
  });
  await waitFor(() => expect(screen.queryByText('referencePending')).toBeNull());
  expect(sync).toHaveBeenCalledTimes(2);
  expect(shouldWarn()).toBe(false);
  expect(screen.getByDisplayValue('S1').matches(':disabled')).toBe(false);
  expect(mocks.request.mock.calls.filter(([r]) => r.init.method === 'PATCH')).toHaveLength(1);
  const patch = mocks.request.mock.calls.find(([r]) => r.init.method === 'PATCH')?.[0];
  expect(JSON.parse(patch.init.body).payload).toMatchObject({
    latitude: 52.3,
    longitude: 12.6,
    usage: 'AG',
    photo: mocks.image.id + '.jpg',
    photoAlt: 'Hochbeete',
    maintenance: 'internal',
    operation: 'service',
  });
});
it('previews the public difference and transfers it without changing visibility', async () => {
  const editorial = {
    Anzeigename: 'Old',
    latitude: 0,
    longitude: 12,
    Beschreibung: '',
    Nutzungsart: '',
    Vegetation: '',
    Messhinweis: '',
    Standortbild: '',
    Bildtext: '',
  };
  serve({ ...assigned, snapshot: { ...device, editorial } });
  render(<Detail />);
  await screen.findByDisplayValue('Park');
  await waitFor(() =>
    expect(screen.getByDisplayValue('Pilot').hasAttribute('readonly')).toBe(true)
  );
  const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
  change('latitude', '53');
  tab('publication');
  expect(screen.getByText('saveFirst')).toBeTruthy();
  tab('general');
  change('latitude', '52');
  tab('publication');
  expect(screen.getByText('Old → Park')).toBeTruthy();
  click('applyEditorial');
  await screen.findByText('confirmedOn');
  const request = mocks.request.mock.calls.find(([r]) => r.url.endsWith('change'))?.[0];
  expect(JSON.parse(request.init.body).change).toEqual({
    field: 'editorial',
    expected: editorial,
    target: { ...editorial, Anzeigename: 'Park', latitude: 52 },
  });
});
