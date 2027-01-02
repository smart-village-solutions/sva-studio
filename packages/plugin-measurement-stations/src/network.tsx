import React from 'react';
import { z } from 'zod';
import { MainserverApiError, requestMainserverJson, usePluginTranslation } from '@sva/plugin-sdk';
import {
  Input,
  StudioDetailCard,
  StudioField,
  StudioSaveButton,
  useStudioSaveFeedback,
  useStudioEditorLeaveGuard,
} from '@sva/studio-ui-react';
import { network, settings, stationApi, device, assignment } from './measurements.js';
import type { Station } from './station.js';

const useText = () => usePluginTranslation('measurement-stations');
export async function api(path: string, body?: unknown, signal?: AbortSignal) {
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
  const [state, set] = React.useState<{ data?: T; failed?: boolean; denied?: boolean }>({});
  React.useEffect(() => {
    const controller = new AbortController();
    set({});
    if (path)
      void api(path, undefined, controller.signal)
        .then((result) => schema.parse(result))
        .then((data) => {
          if (!controller.signal.aborted) set({ data });
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted)
            set({
              failed: true,
              denied: error instanceof MainserverApiError && ['forbidden', 'http_403'].includes(error.code),
            });
        });
    return () => controller.abort();
  }, [path, schema]);
  return state;
}
export function Settings() {
  const pt = useText();
  const { data, failed } = useLoad('settings', settings);
  return (
    <StudioDetailCard title={pt('settings')}>
      {failed ? (
        <p role="alert">{pt('sourceError')}</p>
      ) : !data ? (
        <p role="status">{pt('loading')}</p>
      ) : data.connection ? (
        <NetworkForm connection={data.connection} initial={data.network} />
      ) : (
        <p>{pt('noConnection')}</p>
      )}
    </StudioDetailCard>
  );
}
type NetworkProps = {
  connection: { id: string; name: string };
  initial: z.infer<typeof network> | null;
};
function NetworkForm({ connection, initial }: NetworkProps) {
  const pt = useText();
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
      <StudioField id="station-source" label={pt('connection')}>
        <Input id="station-source" value={connection.name} readOnly />
      </StudioField>
      <StudioField id="station-network-name" label={pt('network')}>
        <Input
          id="station-network-name"
          required
          disabled={busy}
          maxLength={128}
          value={value.name}
          onChange={(event) => setValue({ ...value, name: event.target.value })}
        />
      </StudioField>
      <StudioField id="station-hours" label={pt('hours')}>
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
        labels={{ idle: pt('check'), saving: pt('actions.saving'), saved: pt('actions.saved') }}
      />
      {failed ? (
        <p role="alert">{pt('sourceError')}</p>
      ) : feedback.status === 'saved' ? (
        <p role="status">{pt('verified')}</p>
      ) : null}
    </form>
  );
}
export const useAssignment = (record?: Station) =>
  useLoad(record ? 'assignment?id=' + encodeURIComponent(record.id) : undefined, assignment);
export async function bind(record: Station, id: string) {
  return device.parse(
    await api('assignment', { id: record.id, revision: record.currentRevisionRef, deviceId: id })
  );
}
import type { PublicSite, Device as ObservedDevice } from './measurements.js';
export type Change =
  | { field: 'editorial'; expected: NonNullable<ObservedDevice['editorial']>; target: PublicSite }
  | { field: string; expected: string | boolean; target: string | boolean };
export async function changeStation(record: Station, change: Change | null) {
  return z
    .object({ visible: z.boolean(), timestamp: z.number() })
    .parse(await api('change', { id: record.id, revision: record.currentRevisionRef, change }));
}
const mapData = z
  .object({
    network: z.string(),
    url: z.string().url(),
    count: z.number().int().nonnegative().optional(),
    timestamp: z.number().positive().optional(),
  })
  .nullable();
export function useStationMap(enabled = true) {
  return useLoad(enabled ? 'map' : undefined, mapData);
}
export function MapPage() {
  const pt = useText();
  const { data, failed } = useStationMap();
  return (
    <StudioDetailCard title={pt('map')}>
      {failed ? (
        <p role="alert">{pt('sourceError')}</p>
      ) : data === undefined ? (
        <p role="status">{pt('loading')}</p>
      ) : !data ? (
        <p>{pt('unknown')}</p>
      ) : (
        <div className="space-y-3">
          <p>
            {pt('network')} · {data.network}
          </p>
          <p role="status">
            {data.timestamp && data.count !== undefined
              ? pt('cache') +
                ' · ' +
                data.count +
                ' · ' +
                new Date(data.timestamp * 1000).toLocaleString()
              : pt('unknown')}
          </p>
          <a href={data.url} target="_blank" rel="noopener noreferrer" className="underline">
            {pt('open')}
          </a>
        </div>
      )}
    </StudioDetailCard>
  );
}
