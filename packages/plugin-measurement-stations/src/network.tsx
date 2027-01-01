import React from 'react';
import { z } from 'zod';
import { requestMainserverJson, usePluginTranslation } from '@sva/plugin-sdk';
import {
  Button,
  Input,
  Select,
  StudioDetailCard,
  StudioField,
  StudioSaveButton,
  useStudioSaveFeedback,
  useStudioEditorLeaveGuard,
} from '@sva/studio-ui-react';
import { network, settings, stationApi, device, assignment, type Device } from './measurements.js';
import { capacity, soil } from './soil.js';
import type { Station } from './station.js';

const useText = () => usePluginTranslation('measurement-stations');
async function api(path: string, body?: unknown, signal?: AbortSignal) {
  const response = await requestMainserverJson<{ data: unknown }>({
    url: stationApi + path,
    timeoutMs: 25000,
    init: {
      signal,
      ...(body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            body: JSON.stringify(body),
          }),
    },
  });
  return response.data;
}
function useLoad<T>(path: string | undefined, schema: z.ZodType<T>) {
  const [state, set] = React.useState<{ data?: T; failed?: boolean }>({});
  React.useEffect(() => {
    const controller = new AbortController();
    if (path)
      void api(path, undefined, controller.signal)
        .then((result) => schema.parse(result))
        .then((data) => {
          if (!controller.signal.aborted) set({ data });
        })
        .catch(() => {
          if (!controller.signal.aborted) set({ failed: true });
        });
    return () => controller.abort();
  }, [path, schema]);
  return state;
}
export function Settings() {
  const t = useText();
  const { data, failed } = useLoad('settings', settings);
  return (
    <StudioDetailCard title={t('settings')}>
      {failed ? (
        <p role="alert">{t('sourceError')}</p>
      ) : !data ? (
        <p role="status">{t('loading')}</p>
      ) : data.connection ? (
        <NetworkForm connection={data.connection} initial={data.network} />
      ) : (
        <p>{t('noConnection')}</p>
      )}
    </StudioDetailCard>
  );
}
function NetworkForm({
  connection,
  initial,
}: {
  connection: { id: string; name: string };
  initial: z.infer<typeof network> | null;
}) {
  const t = useText();
  const feedback = useStudioSaveFeedback();
  const [value, setValue] = React.useState(
    initial ?? { name: '', staleHours: 24, interfaceId: connection.id }
  );
  const [dirty, setDirty] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const guard = useStudioEditorLeaveGuard({ enabled: true, hasUnsavedChanges: dirty });
  const busy = feedback.status === 'saving';
  async function save() {
    const op = feedback.beginSaving();
    const revision = guard.captureRevision();
    setFailed(false);
    try {
      await api('settings', network.parse(value));
      feedback.markSaved(op);
      guard.acknowledgeSaved(revision);
      setDirty(false);
    } catch {
      feedback.markFailed(op);
      setFailed(true);
    }
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      onChange={() => {
        setDirty(true);
        guard.markChanged();
        feedback.markDirty();
      }}
    >
      <StudioField id="station-source" label={t('connection')}>
        <Input id="station-source" value={connection.name} readOnly />
      </StudioField>
      <StudioField id="station-network-name" label={t('network')}>
        <Input
          id="station-network-name"
          required
          disabled={busy}
          maxLength={128}
          value={value.name}
          onChange={(event) => setValue({ ...value, name: event.target.value })}
        />
      </StudioField>
      <StudioField id="station-hours" label={t('hours')}>
        <Input
          id="station-hours"
          type="number"
          disabled={busy}
          required
          min={1}
          max={8760}
          value={value.staleHours || ''}
          onChange={(event) => setValue({ ...value, staleHours: Number(event.target.value) })}
        />
      </StudioField>
      <StudioSaveButton
        type="submit"
        disabled={busy}
        status={feedback.status}
        labels={{ idle: t('check'), saving: t('actions.saving'), saved: t('actions.saved') }}
      />
      {failed ? (
        <p role="alert">{t('sourceError')}</p>
      ) : feedback.status === 'saved' ? (
        <p role="status">{t('verified')}</p>
      ) : null}
    </form>
  );
}
export const useAssignment = (record?: Station) =>
  useLoad(record ? 'assignment?id=' + encodeURIComponent(record.id) : undefined, assignment);
const inventory = z.object({ network: z.string(), devices: z.array(device) });
export function ChooseDevice({
  onPick,
  importing,
}: {
  onPick: (device: Device, name: string) => Promise<void>;
  importing: boolean;
}) {
  const t = useText();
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
      setError(t(pick ? 'conflict' : 'sourceError'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      <Button type="button" variant="secondary" disabled={busy} onClick={() => void run(false)}>
        {t('devices')}
      </Button>
      {data?.devices.length ? (
        <>
          <StudioField id="station-device" label={t('choose')}>
            <Select
              id="station-device"
              value={selected}
              disabled={busy}
              onChange={(event) => select(event.target.value)}
            >
              <option value="">{t('choose')}</option>
              {data.devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label} · {d.id}
                </option>
              ))}
            </Select>
          </StudioField>
          <Button type="button" disabled={!selectedDevice || busy} onClick={() => void run(true)}>
            {t(importing ? 'import' : 'assign')}
          </Button>
          {importing && <p>{t('after')}</p>}
        </>
      ) : data ? (
        <p role="status">{t('noDevices')}</p>
      ) : null}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export async function bind(record: Station, id: string) {
  return device.parse(
    await api('assignment', { id: record.id, revision: record.currentRevisionRef, deviceId: id })
  );
}
export function Values({ record }: { record: NonNullable<z.infer<typeof assignment>> }) {
  const t = useText();
  return (
    <div className="space-y-3">
      <p>
        {t('observed')} · {new Date(record.observedAt).toLocaleString()}
      </p>
      {record.snapshot.values.map((v) => (
        <p key={v.channel}>
          {v.channel} · {v.value.toLocaleString()} {v.unit} ·{' '}
          {new Date(v.timestamp).toLocaleString()}{' '}
          {Date.now() - v.timestamp > record.staleHours * 3600000 ? t('stale') : null}
        </p>
      ))}
    </div>
  );
}
export type Change = { field: string; expected: string | boolean; target: string | boolean };
export async function changeStation(record: Station, change: Change | null) {
  return z
    .object({ visible: z.boolean(), timestamp: z.number() })
    .parse(await api('change', { id: record.id, revision: record.currentRevisionRef, change }));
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
  const t = useText();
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
            return result === null ? t('unavailable') : result.toLocaleString() + ' %';
          };
          return (
            <div key={id}>
              <StudioField id={id} label={t('soil') + ' · ' + v.depth + ' cm'}>
                <Select
                  id={id}
                  value={code ?? ''}
                  onChange={(event) => set({ ...preview, [v.channel]: event.target.value })}
                >
                  <option value="">{t('unavailable')}</option>
                  {Object.keys(soil).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </Select>
              </StudioField>
              <p role="status">
                {t('capacity')} · {percent(v.soil)} → {percent(code)}
              </p>
              {apply &&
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
                    {t('applySoil')} · {v.depth} cm · {v.soil} → {code}
                  </Button>
                )}
            </div>
          );
        })}
      {!apply && <p>{t('locked')}</p>}
    </div>
  );
}

const mapData = z
  .object({
    network: z.string(),
    url: z.string().url(),
    count: z.number().int().nonnegative().optional(),
    timestamp: z.number().positive().optional(),
  })
  .nullable();
export function MapPage() {
  const t = useText();
  const { data, failed } = useLoad('map', mapData);
  return (
    <StudioDetailCard title={t('map')}>
      {failed ? (
        <p role="alert">{t('sourceError')}</p>
      ) : data === undefined ? (
        <p role="status">{t('loading')}</p>
      ) : !data ? (
        <p>{t('unknown')}</p>
      ) : (
        <div className="space-y-3">
          <p>
            {t('network')} · {data.network}
          </p>
          <p role="status">
            {data.timestamp && data.count !== undefined
              ? t('cache') +
                ' · ' +
                data.count +
                ' · ' +
                new Date(data.timestamp * 1000).toLocaleString()
              : t('unknown')}
          </p>
          <a href={data.url} target="_blank" rel="noopener noreferrer" className="underline">
            {t('open')}
          </a>
        </div>
      )}
    </StudioDetailCard>
  );
}
