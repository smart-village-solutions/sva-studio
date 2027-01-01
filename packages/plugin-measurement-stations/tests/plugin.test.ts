import { expect, it } from 'vitest';
import { createPluginRegistry } from '@sva/plugin-sdk';
import { pluginMeasurementStations as plugin } from '../src/index.js';
it('registers host history, settings and application in the tenant plugin', () => {
  expect(() => createPluginRegistry([plugin])).not.toThrow();
  expect(plugin.contentHistory).toEqual({ mode: 'host', coverage: 'studio_mutations' });
  expect(plugin.settings?.routeId).toBe('measurement-stations.settings');
  expect(plugin.navigation?.some((item) => item.section === 'applications')).toBe(true);
});
import { parseDraft, empty } from '../src/station.js';
it('validates municipal fields and accepts decimal commas without converting blanks into zero', () => {
  const form = { ...empty, name: ' Test ', network: 'A', latitude: '52,3', longitude: '0' };
  expect(parseDraft(form)).toMatchObject({
    title: 'Test',
    payload: { latitude: 52.3, longitude: 0 },
  });
  for (const latitude of ['', '91', '52.3.8'])
    expect(() => parseDraft({ ...form, latitude })).toThrow();
});
import { capacity } from '../src/soil.js';
it('matches Stadtpark at 30 cm and refuses missing inputs', () => {
  expect(capacity(14, 'Ss', 'h2')).toBe(84.62);
  expect(capacity(14, 'Sl3', 'h2')).toBe(23.53);
  expect(capacity(14, 'Ss')).toBeNull();
  expect(capacity(101, 'Ss', 'h2')).toBeNull();
});
import { stationRow } from '../src/list.js';
it('flags the oldest reported channel without hiding the newest reading', () => {
  const row = { id: '1', title: 'Park', payload: { network: 'A' } };
  expect(stationRow(row, 5000000).state).toBe('unassigned');
  const mixed = { network: 'A', measurementHealth: { latest: 4999999, oldest: 1, hours: 1 } };
  expect(stationRow({ ...row, payload: mixed }, 5000000)).toMatchObject({
    state: 'stale',
    latest: 4999999,
  });
  expect(stationRow({ ...row, payload: mixed }, 3000000).state).toBe('current');
});
