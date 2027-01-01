import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { pluginViewBindings } from '../src/index.js';

const mocks = vi.hoisted(() => ({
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
}));
vi.mock('@sva/plugin-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/plugin-sdk')>()),
  usePluginTranslation: () => (key: string) => key,
  readSessionAccessSnapshot: () => mocks.access,
  requestMainserverJson: mocks.request,
  fetchIamContentHistory: async () => [],
}));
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
