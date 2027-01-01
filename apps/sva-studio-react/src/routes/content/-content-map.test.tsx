import type React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ContentMap from './-content-map';
import { listContentMap } from '../../lib/iam-api-content';

const fake = vi.hoisted(() => ({
  source: vi.fn(),
  click: vi.fn(),
  move: vi.fn(),
  zoom: 18,
  fit: vi.fn(),
  removed: vi.fn(),
}));
vi.mock('maplibre-gl', () => ({
  setWorkerUrl: vi.fn(),
  addProtocol: vi.fn(),
  NavigationControl: class {},
  Map: class {
    addControl = vi.fn();
    on(event: string, listener: (() => void) | string, click?: () => void) {
      if (event === 'click') fake.click.mockImplementation(click!);
      if (event === 'moveend') fake.move.mockImplementation(listener as () => void);
      if (event === 'style.load') queueMicrotask(listener as () => void);
    }
    off = vi.fn();
    resize = vi.fn();
    project() {
      return { x: 0, y: 0 };
    }
    getSource() {
      return undefined;
    }
    addSource = fake.source;
    addLayer = vi.fn();
    fitBounds = fake.fit;
    getZoom() {
      return fake.zoom;
    }
    getBounds() {
      return { getWest: () => 12, getSouth: () => 51, getEast: () => 12.1, getNorth: () => 51.1 };
    }
    remove = fake.removed;
  },
}));
vi.mock('@sva/plugin-sdk', async (original) => ({
  ...(await original<typeof import('@sva/plugin-sdk')>()),
  getHostMapGeocodingConfig: async () => ({ styleUrl: '/style.json', killSwitchEnabled: false }),
}));
vi.mock('../../lib/iam-api-content', () => ({ listContentMap: vi.fn() }));
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  fake.zoom = 18;
});

it('loads one overview, keeps type colors on remount and requests members only on selection', async () => {
  const type = 'poi.point-of-interest';
  const bounds: [number, number, number, number] = [13, 52, 13, 52];
  vi.mocked(listContentMap).mockImplementation(async (_, area) => ({
    total: 3,
    counts: { [type]: 2 },
    matching: 2,
    extent: bounds,
    groups: [{ cell: 0, type, count: 2, bounds }],
    ...(area.details ? { members: [{ type, title: 'Testpunkt', id: '1' }] } : {}),
  }));
  const view = (
    <ContentMap
      query={{ page: 3, pageSize: 25, sortDirection: 'desc' }}
      types={[
        {
          contentType: type,
          displayName: 'POI',
          requiredReadAction: 'poi.read',
          detailPath: '/admin/poi/$id',
        },
      ]}
      routeState={{ page: 3, pageSize: 25, status: 'all', type: 'all' }}
    />
  );
  const first = render(view);
  await waitFor(() => expect(fake.source).toHaveBeenCalled());
  expect(listContentMap).toHaveBeenCalledTimes(1);
  expect(fake.fit).toHaveBeenCalledWith(bounds, expect.anything());
  const color = () => fake.source.mock.lastCall?.[1].data.features[0].properties.color;
  const initialColor = color();
  expect(initialColor).toMatch(/^#[a-f0-9]{6}$/);
  fireEvent.click(screen.getByText(/52\.0000/));
  expect(await screen.findByText(/Testpunkt/)).toBeTruthy();
  expect(listContentMap).toHaveBeenLastCalledWith(
    expect.anything(),
    { bounds, details: 1 },
    expect.anything()
  );
  first.unmount();
  expect(fake.removed).toHaveBeenCalled();
  fake.source.mockClear();
  render(view);
  await waitFor(() => expect(fake.source).toHaveBeenCalled());
  expect(color()).toBe(initialColor);
});

const mapView = (
  <ContentMap
    query={{ page: 1, pageSize: 25, sortDirection: 'desc', q: 'Park' }}
    types={[]}
    routeState={{ page: 1, pageSize: 25, type: 'all', status: 'all' }}
  />
);
const extent: [number, number, number, number] = [12, 51, 13, 52];
const data = {
  total: 31,
  matching: 30,
  extent,
  counts: { one: 15, two: 15 },
  groups: [
    { type: 'one', cell: 0, count: 15, bounds: [12, 51, 12, 51] as typeof extent },
    { type: 'two', cell: 399, count: 15, bounds: [13, 52, 13, 52] as typeof extent },
  ],
};
it('polls through identical snapshots, fits the expanded extent and stops when complete', async () => {
  const timers: Array<() => void> = [];
  const nativeTimeout = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
    fn: () => void,
    delay: number,
    ...args: unknown[]
  ) => {
    if (delay === 5000) timers.push(fn);
    return nativeTimeout(fn, delay, ...args);
  }) as typeof setTimeout);
  const partial = { ...data, total: 30, syncing: true, incomplete: true };
  vi.mocked(listContentMap)
    .mockResolvedValueOnce(partial)
    .mockResolvedValueOnce({ ...partial })
    .mockResolvedValue({ ...data, extent: [12, 51, 15, 54] });
  render(mapView);
  await waitFor(() => expect(timers).toHaveLength(1));
  expect(screen.getByRole('progressbar').hasAttribute('value')).toBe(false);
  expect(screen.getByRole('status').textContent).toContain('30');
  act(() => timers.shift()?.());
  await waitFor(() => expect(timers).toHaveLength(1));
  act(() => timers.shift()?.());
  await waitFor(() =>
    expect(fake.fit).toHaveBeenLastCalledWith([12, 51, 15, 54], expect.anything())
  );
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(timers).toHaveLength(0);
});
it('pages the exact merged cells and keeps the global legend after moving', async () => {
  vi.mocked(listContentMap).mockImplementation(async (_, area) =>
    area.bounds && !area.details ? { total: 0, matching: 0, counts: {}, groups: [] } : data
  );
  render(mapView);
  await waitFor(() => expect(fake.source).toHaveBeenCalled());
  const feature = fake.source.mock.lastCall?.[1].data.features[0];
  expect(feature.properties).toMatchObject({ label: '30', cells: '0,399' });
  act(() => {
    fake.click({ features: [feature] });
  });
  const next = await screen.findByText(/Weiter|Next/);
  fireEvent.click(next);
  await waitFor(() =>
    expect(listContentMap).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'Park' }),
      { bounds: extent, cells: [0, 399], details: 2 },
      expect.anything()
    )
  );
  fireEvent.click(await screen.findByText(/Zurück|Previous/));
  fireEvent.click(screen.getByText(/schließen|Close/));
  act(() => {
    fake.move();
  });
  expect(await screen.findByText(/in diesem Ausschnitt|in this area|in this view/)).toBeTruthy();
  expect(screen.getByText(/one .*15/)).toBeTruthy();
  fireEvent.click(screen.getByText(/Alle anzeigen|Show all/));
  expect(fake.fit).toHaveBeenLastCalledWith(extent, expect.anything());
  fake.zoom = 10;
  act(() => {
    fake.click({ features: [feature] });
  });
  expect(fake.fit).toHaveBeenCalledTimes(3);
});
it('shows a load failure without reporting an empty result', async () => {
  vi.mocked(listContentMap).mockRejectedValue(new Error('offline'));
  render(mapView);
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByRole('progressbar')).toBeNull();
});
