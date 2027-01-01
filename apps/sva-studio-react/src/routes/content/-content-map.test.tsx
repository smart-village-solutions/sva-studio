import type React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ContentMap from './-content-map';
import { listContentMap } from '../../lib/iam-api-content';

const fake = vi.hoisted(() => ({ source: vi.fn(), fit: vi.fn(), removed: vi.fn() }));
vi.mock('maplibre-gl', () => ({
  setWorkerUrl: vi.fn(),
  addProtocol: vi.fn(),
  NavigationControl: class {},
  Map: class {
    addControl = vi.fn();
    on(event: string, listener: () => void) {
      if (event === 'style.load') queueMicrotask(listener);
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
      return 18;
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
afterEach(cleanup);

it('loads one overview, keeps type colors on remount and requests members only on selection', async () => {
  const type = 'poi.point-of-interest';
  const bounds: [number, number, number, number] = [13, 52, 13, 52];
  vi.mocked(listContentMap).mockImplementation(async (_, area) => ({
    total: 3,
    counts: { [type]: 2 },
    matching: 2,
    extent: bounds,
    groups: [{ type, count: 2, bounds }],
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
