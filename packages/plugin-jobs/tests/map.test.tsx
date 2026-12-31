import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const host = vi.hoisted(() => ({
  config: vi.fn(),
  setWorkerUrl: vi.fn(),
  options: null as unknown,
}));
vi.mock('@sva/plugin-sdk', async (original) => ({
  ...(await original<typeof import('@sva/plugin-sdk')>()),
  getHostMapGeocodingConfig: host.config,
  usePluginTranslation: () => (key: string) => key,
}));
vi.mock('@sva/studio-ui-react', async (original) => ({
  ...(await original<typeof import('@sva/studio-ui-react')>()),
  useStudioLocationMap: (options: unknown) => {
    host.options = options;
    return { containerRef: { current: null } };
  },
}));
vi.mock('maplibre-gl', () => ({ Map: vi.fn(), Marker: vi.fn(), setWorkerUrl: host.setWorkerUrl }));
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({
  default: '/assets/maplibre-worker-test.js',
}));
import { JobMap } from '../src/jobs.map.js';
type MapOptions = {
  styleUrl: string;
  latitude?: string;
  longitude?: string;
  onCoordinatesChange: (point: { latitude: string; longitude: string }) => void;
  onError: (code: string) => void;
};
beforeEach(() => {
  host.config.mockReset();
});
afterEach(cleanup);
describe('Job configured map', () => {
  it('registers the bundled worker, uses the host style and preserves zero coordinates', async () => {
    host.config.mockResolvedValue({
      styleUrl: 'https://maps.test/style.json',
      killSwitchEnabled: false,
    });
    const change = vi.fn();
    const { rerender } = render(<JobMap latitude={0} longitude={0} onChange={change} />);
    await waitFor(() =>
      expect((host.options as MapOptions).styleUrl).toBe('https://maps.test/style.json')
    );
    expect(host.setWorkerUrl).toHaveBeenCalledExactlyOnceWith('/assets/maplibre-worker-test.js');
    expect(host.options).toMatchObject({ latitude: '0', longitude: '0' });
    act(() => (host.options as MapOptions).onCoordinatesChange({ latitude: '1', longitude: '2' }));
    expect(change).toHaveBeenCalledWith(1, 2);
    rerender(<JobMap latitude={null} longitude={null} onChange={change} disabled />);
    act(() => (host.options as MapOptions).onCoordinatesChange({ latitude: '3', longitude: '4' }));
    expect(change).toHaveBeenCalledTimes(1);
    expect(host.options).toMatchObject({ latitude: undefined, longitude: undefined });
    act(() => (host.options as MapOptions).onError('failed'));
    expect(screen.getByRole('status').textContent).toBe('messages.mapUnavailable');
  });
  it.each([
    { killSwitchEnabled: true, styleUrl: 'https://maps.test/style.json' },
    { killSwitchEnabled: false, styleUrl: '' },
  ])('falls back to manual coordinates when the map is disabled', async (config) => {
    host.config.mockResolvedValue(config);
    render(<JobMap latitude={null} longitude={null} onChange={vi.fn()} />);
    await screen.findByRole('status');
  });
});
