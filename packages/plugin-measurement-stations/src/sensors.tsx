import React from 'react';
import { z } from 'zod';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Select, StudioField } from '@sva/studio-ui-react';
import { device, type Device, type assignment } from './measurements.js';
import { capacity, soil } from './soil.js';
import { api, type Change } from './network.js';
const useText = () => usePluginTranslation('measurement-stations');
const inventory = z.object({ network: z.string(), devices: z.array(device) });
export function ChooseDevice({
  onPick,
  importing,
}: {
  onPick: (device: Device, name: string) => Promise<void>;
  importing: boolean;
}) {
  const pt = useText();
  const [data, set] = React.useState<z.infer<typeof inventory>>();
  const [selected, select] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const selectedDevice = data?.devices.find((d) => d.id === selected);
  async function run(pick: boolean) {
    setBusy(true);
    setError('');
    try {
      if (pick && selectedDevice && data) await onPick(selectedDevice, data.network);
      else {
        select('');
        set(undefined);
        set(inventory.parse(await api('devices')));
      }
    } catch {
      setError(pt(pick ? 'conflict' : 'sourceError'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      <Button type="button" variant="secondary" disabled={busy} onClick={() => void run(false)}>
        {pt('devices')}
      </Button>
      {data?.devices.length ? (
        <>
          <StudioField id="station-device" label={pt('choose')}>
            <Select
              id="station-device"
              value={selected}
              disabled={busy}
              onChange={(event) => select(event.target.value)}
            >
              <option value="">{pt('choose')}</option>
              {data.devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label} · {d.id}
                </option>
              ))}
            </Select>
          </StudioField>
          <Button type="button" disabled={!selectedDevice || busy} onClick={() => void run(true)}>
            {pt(importing ? 'import' : 'assign')}
          </Button>
          {importing && <p>{pt('after')}</p>}
        </>
      ) : data ? (
        <p role="status">{pt('noDevices')}</p>
      ) : null}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function Values({ record }: { record: NonNullable<z.infer<typeof assignment>> }) {
  const pt = useText();
  return (
    <div className="space-y-3">
      <p>
        {pt('observed')} · {new Date(record.observedAt).toLocaleString()}
      </p>
      {record.snapshot.values.map((v) => (
        <p key={v.channel}>
          {v.channel} · {v.value.toLocaleString()} {v.unit} ·{' '}
          {new Date(v.timestamp).toLocaleString()}{' '}
          {Date.now() - v.timestamp > record.staleHours * 3600000 ? pt('stale') : null}
        </p>
      ))}
    </div>
  );
}
export function Profile({
  item,
  apply,
  disabled,
}: {
  item: Device;
  apply?: (change: Change) => void;
  disabled?: boolean;
}) {
  const pt = useText();
  const [preview, set] = React.useState<Record<string, string>>({});
  return (
    <div className="space-y-4">
      {item.values
        .filter((v) => v.depth)
        .map((v) => {
          const id = 'soil-' + v.channel;
          const initialSoil = v.soil;
          const code = preview[v.channel] ?? initialSoil;
          const percent = (soilCode?: string) => {
            const result = capacity(v.value, soilCode, v.humus);
            return result === null ? pt('unavailable') : result.toLocaleString() + ' %';
          };
          return (
            <div key={id}>
              <StudioField id={id} label={pt('soil') + ' · ' + v.depth + ' cm'}>
                <Select
                  id={id}
                  value={code ?? ''}
                  onChange={(event) => set({ ...preview, [v.channel]: event.target.value })}
                >
                  <option value="">{pt('unavailable')}</option>
                  {Object.keys(soil).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </Select>
              </StudioField>
              <p role="status">
                {pt('capacity')} · {percent(v.soil)} → {percent(code)}
              </p>
              {apply &&
                [10, 30, 60].includes(v.depth ?? 0) &&
                code &&
                initialSoil &&
                code !== initialSoil &&
                capacity(v.value, code, v.humus) !== null && (
                  <Button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      apply({
                        field: 'Bodenart_' + v.depth + 'cm',
                        expected: initialSoil,
                        target: code,
                      })
                    }
                  >
                    {pt('applySoil')} · {v.depth} cm · {v.soil} → {code}
                  </Button>
                )}
            </div>
          );
        })}
      {!apply && <p>{pt('locked')}</p>}
    </div>
  );
}
