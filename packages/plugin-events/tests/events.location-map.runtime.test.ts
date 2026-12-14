import { describe, expect, it, vi } from 'vitest';

import { createEventLocationMapRuntimeLoader } from '../src/events.location-map.runtime.js';
import type { EventMapLibreModule } from '../src/events.location-map.runtime.js';

const workerUrl = '/assets/maplibre-worker-test.js';

describe('createEventLocationMapRuntimeLoader', () => {
  it('fails fast when the browser runtime is unavailable', async () => {
    const loadCss = vi.fn();
    const loadRuntime = vi.fn();
    const loadWorkerUrl = vi.fn();
    const load = createEventLocationMapRuntimeLoader({
      hasWindow: () => false,
      loadCss,
      loadRuntime,
      loadWorkerUrl,
    });

    await expect(load()).rejects.toThrow('map_runtime_unavailable');
    expect(loadCss).not.toHaveBeenCalled();
    expect(loadRuntime).not.toHaveBeenCalled();
    expect(loadWorkerUrl).not.toHaveBeenCalled();
  });

  it('loads css and configures the bundled worker once for concurrent calls', async () => {
    const setWorkerUrl = vi.fn();
    const runtime = { setWorkerUrl } as unknown as EventMapLibreModule;
    const loadCss = vi.fn(async () => undefined);
    const loadRuntime = vi.fn(async () => runtime);
    const loadWorkerUrl = vi.fn(async () => workerUrl);
    const load = createEventLocationMapRuntimeLoader({
      hasWindow: () => true,
      loadCss,
      loadRuntime,
      loadWorkerUrl,
    });

    await expect(Promise.all([load(), load()])).resolves.toEqual([runtime, runtime]);
    await expect(load()).resolves.toBe(runtime);
    expect(loadCss).toHaveBeenCalledTimes(1);
    expect(loadRuntime).toHaveBeenCalledTimes(1);
    expect(loadWorkerUrl).toHaveBeenCalledTimes(1);
    expect(setWorkerUrl).toHaveBeenCalledExactlyOnceWith(workerUrl);
  });

  it('retries css imports after failed attempts', async () => {
    const runtime = { setWorkerUrl: vi.fn() } as unknown as EventMapLibreModule;
    const loadCss = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('css failed'))
      .mockResolvedValue(undefined);
    const loadRuntime = vi.fn<() => Promise<EventMapLibreModule>>().mockResolvedValue(runtime);
    const load = createEventLocationMapRuntimeLoader({
      hasWindow: () => true,
      loadCss,
      loadRuntime,
      loadWorkerUrl: async () => workerUrl,
    });

    await expect(load()).rejects.toThrow('css failed');
    await expect(load()).resolves.toBe(runtime);
    expect(loadCss).toHaveBeenCalledTimes(2);
    expect(loadRuntime).toHaveBeenCalledTimes(1);
  });

  it('retries runtime imports after failed attempts', async () => {
    const runtime = { setWorkerUrl: vi.fn() } as unknown as EventMapLibreModule;
    const loadCss = vi.fn<() => Promise<unknown>>().mockResolvedValue(undefined);
    const loadRuntime = vi
      .fn<() => Promise<EventMapLibreModule>>()
      .mockRejectedValueOnce(new Error('runtime failed'))
      .mockResolvedValue(runtime);
    const load = createEventLocationMapRuntimeLoader({
      hasWindow: () => true,
      loadCss,
      loadRuntime,
      loadWorkerUrl: async () => workerUrl,
    });

    await expect(load()).rejects.toThrow('runtime failed');
    await expect(load()).resolves.toBe(runtime);
    expect(loadCss).toHaveBeenCalledTimes(1);
    expect(loadRuntime).toHaveBeenCalledTimes(2);
  });

  it('retries the worker import after a failed attempt', async () => {
    const setWorkerUrl = vi.fn();
    const runtime = { setWorkerUrl } as unknown as EventMapLibreModule;
    const loadWorkerUrl = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('worker import failed'))
      .mockResolvedValue(workerUrl);
    const load = createEventLocationMapRuntimeLoader({
      hasWindow: () => true,
      loadCss: async () => undefined,
      loadRuntime: async () => runtime,
      loadWorkerUrl,
    });

    await expect(load()).rejects.toThrow('worker import failed');
    expect(setWorkerUrl).not.toHaveBeenCalled();
    await expect(load()).resolves.toBe(runtime);
    expect(setWorkerUrl).toHaveBeenCalledExactlyOnceWith(workerUrl);
  });
});
