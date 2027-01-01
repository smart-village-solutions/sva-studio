import { StationList } from './list.js';
import React from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import {
  bind,
  changeStation,
  type Change,
  ChooseDevice,
  Profile,
  MapPage,
  Settings,
  useAssignment,
  Values,
} from './network.js';
import {
  MainserverApiError,
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  fetchIamContentHistory,
  usePluginTranslation,
  type PluginDefinition,
} from '@sva/plugin-sdk';
import {
  Button,
  Input,
  Textarea,
  StudioField,
  StudioContentHistory,
  StudioPageTitle,
  StudioDetailCard,
  StudioDetailTabs,
  StudioSaveButton,
  useStudioSaveFeedback,
  useStudioEditorLeaveGuard,
} from '@sva/studio-ui-react';
import { pluginMeasurementStations as descriptor, contentType } from './descriptor.js';
import { draft, loadStation, saveStation, type Station } from './station.js';

const useText = () => usePluginTranslation('measurement-stations');
const fields = ['name', 'network', 'latitude', 'longitude', 'description'] as const;
function Editor({
  initial,
  reload,
  initialTab = 'general',
  notice,
}: {
  initial?: Station;
  initialTab?: string;
  notice?: string;
  reload?: (tab?: string, notice?: string) => void;
}) {
  const t = useText();
  const navigate = useNavigate();
  const [record, setRecord] = React.useState(initial);
  const [form, setForm] = React.useState(() => draft(initial));
  const [tab, setTab] = React.useState(initialTab);
  const [pending, setPending] = React.useState<{ id: string; label: string }>();
  const [partial, setPartial] = React.useState(false);
  const [failed, setFailed] = React.useState('');
  const key = React.useRef(crypto.randomUUID());
  const saving = React.useRef(false);
  const feedback = useStudioSaveFeedback();
  const savedFields = draft(record);
  const dirty = fields.some((f) => form[f] !== savedFields[f]);
  const reset = () => {
    setPending(undefined);
    setForm(draft(record));
    guard.acknowledgeSaved(guard.captureRevision());
    setFailed('');
    feedback.reset();
  };
  const guard = useStudioEditorLeaveGuard({
    enabled: true,
    hasUnsavedChanges: dirty,
    onDiscard: reset,
  });
  const session = React.useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const writable =
    session.isResolved &&
    !session.hasError &&
    session.assignedModules.includes('measurement-stations') &&
    session.permissionActions.includes(
      record ? 'measurement-stations.update' : 'measurement-stations.create'
    ) &&
    (!record || record.access.canUpdate);
  const assignable = writable && session.permissionActions.includes('measurement-stations.assign');
  const state = useAssignment(record);
  const current = state.data?.snapshot;
  const [refreshing, setRefreshing] = React.useState(false);
  const [refreshError, setRefreshError] = React.useState(false);
  const canPublish =
    assignable &&
    state.data?.writable &&
    session.permissionActions.includes('measurement-stations.publish');
  const open = state.data?.pending;
  async function apply(change: Change | null) {
    if (!record || dirty || !canPublish || refreshing || saving.current) return;
    setRefreshing(true);
    try {
      const receipt = await changeStation(record, change);
      reload?.(tab, receipt.visible ? 'confirmedOn' : 'confirmedOff');
    } catch {
      reload?.(tab, 'checkFailed');
    } finally {
      setRefreshing(false);
    }
  }
  async function refresh() {
    if (!record || !current || dirty) return;
    setRefreshing(true);
    setRefreshError(false);
    try {
      await bind(record, current.id);
      reload?.();
    } catch {
      setRefreshError(true);
    } finally {
      setRefreshing(false);
    }
  }
  async function save() {
    if (open || !writable || !dirty || refreshing || saving.current) return;
    saving.current = true;
    const revision = guard.captureRevision();
    const op = feedback.beginSaving();
    setFailed('');
    try {
      const saved = await saveStation(form, key.current, record);
      setRecord(saved);
      setForm(draft(saved));
      guard.acknowledgeSaved(revision);
      feedback.markSaved(op);
      if (!record && pending) {
        setRefreshing(true);
        try {
          await bind(saved, pending.id);
        } catch {
          setPartial(true);
          setTab('sensors');
          return;
        } finally {
          setPending(undefined);
          setRefreshing(false);
        }
      }
      if (!record)
        await navigate({
          to: '/admin/measurement-stations/$id',
          params: { id: saved.id },
          replace: true,
        });
    } catch (error) {
      setFailed(
        error instanceof MainserverApiError && error.code === 'conflict' ? 'changed' : 'error'
      );
      feedback.markFailed(op);
    } finally {
      saving.current = false;
    }
  }
  const busy = feedback.status === 'saving' || refreshing;
  const general = (
    <fieldset disabled={!writable || busy || open} className="space-y-4">
      {!record && assignable && !dirty && (
        <ChooseDevice
          importing
          onPick={async (device, network) => {
            setPending({ id: device.id, label: device.label });
            setForm({
              ...form,
              network,
              name: device.label,
              latitude: device.latitude?.toString() ?? '',
              longitude: device.longitude?.toString() ?? '',
            });
            guard.markChanged();
            feedback.markDirty();
          }}
        />
      )}
      {pending && (
        <p role="status">
          {pending.label} · {pending.id} · {t('after')}
        </p>
      )}
      {fields.map((f) => {
        const props = {
          id: 'station-' + f,
          value: form[f],
          required: f !== 'description',
          readOnly: f === 'network' && Boolean(current || pending),
          maxLength: f === 'description' ? 2000 : f === 'name' ? 255 : 128,
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            setForm({ ...form, [f]: e.target.value });
            guard.markChanged();
            feedback.markDirty();
          },
        };
        return (
          <StudioField key={f} id={props.id} label={t(f)} required={props.required}>
            {f === 'description' ? <Textarea {...props} /> : <Input {...props} />}
          </StudioField>
        );
      })}
    </fieldset>
  );
  const sensors = current ? (
    <div className="space-y-3">
      <p>
        {current.label} · {current.id}
      </p>
      {current.values.map((v) => (
        <p key={v.channel}>
          {v.channel} · {v.unit}
        </p>
      ))}
      {assignable && (
        <Button type="button" disabled={busy || dirty || open} onClick={() => void refresh()}>
          {t('refresh')}
        </Button>
      )}
      {refreshError && <p role="alert">{t('sourceError')}</p>}
    </div>
  ) : record && state.failed ? (
    <p role="alert">{t('sourceError')}</p>
  ) : record && state.data === undefined ? (
    t('loading')
  ) : record && assignable && !dirty ? (
    <ChooseDevice
      importing={false}
      onPick={async (device, name) => {
        if (name !== record.payload.network) throw new Error('network_mismatch');
        await bind(record, device.id);
        if (reload) reload();
        else
          await navigate({
            to: '/admin/measurement-stations/$id',
            params: { id: record.id },
            replace: true,
          });
      }}
    />
  ) : (
    t('unassigned')
  );
  const panels: Record<string, React.ReactNode> = {
    general,
    sensors,
    profile: current ? (
      <Profile
        item={current}
        apply={canPublish ? apply : undefined}
        disabled={open || busy || dirty}
      />
    ) : (
      t('unassigned')
    ),
    values: state.data ? <Values record={state.data} /> : t('noData'),
    publication: (
      <div>
        {current && (
          <p>
            {t(current.visible === null ? 'uncertain' : current.visible ? 'active' : 'inactive')}
          </p>
        )}
        {state.data?.lastExport ? (
          <p>
            {t(state.data.lastExport.visible ? 'lastOn' : 'lastOff')} ·{' '}
            {new Date(state.data.lastExport.timestamp * 1000).toLocaleString()}
          </p>
        ) : (
          <p>{t('unknown')}</p>
        )}
        {canPublish && current && current.visible !== null ? (
          <Button
            type="button"
            disabled={open || busy || dirty}
            onClick={() =>
              void apply({
                field: 'map',
                expected: current.visible === true,
                target: !current.visible,
              })
            }
          >
            {t(current.visible ? 'hideStation' : 'showStation')}
          </Button>
        ) : (
          <p>{t('locked')}</p>
        )}
      </div>
    ),
  };
  const tabs = Object.entries(panels).map(([id, panel]) => ({
    id,
    label: t(id),
    panel: <StudioDetailCard title={t(id)}>{panel}</StudioDetailCard>,
  }));
  if (record)
    tabs.push({
      id: 'history',
      label: t('historyTitle'),
      panel: (
        <StudioContentHistory
          contentId={record.id}
          contentType={contentType}
          loadHistory={(id, signal) => fetchIamContentHistory(id, { contentType, signal })}
          translate={t}
          labels={{ error: t('history.errors.load') }}
        />
      ),
    });
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <StudioPageTitle>{record?.title ?? t('actions.create')}</StudioPageTitle>
      {open ? (
        <div role="alert">
          {t('unconfirmed')}{' '}
          {canPublish && (
            <Button type="button" disabled={busy || dirty} onClick={() => void apply(null)}>
              {t('checkChange')}
            </Button>
          )}
        </div>
      ) : (
        notice && <p role={notice === 'checkFailed' ? 'alert' : 'status'}>{t(notice)}</p>
      )}
      {partial && <p role="alert">{t('partial')}</p>}
      {failed && <p role="alert">{t(failed)}</p>}
      {writable ? (
        <div className="flex justify-end gap-2">
          {dirty && (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t('discard'))) reset();
              }}
            >
              {t('cancel')}
            </Button>
          )}
          <StudioSaveButton
            type="submit"
            status={feedback.status}
            disabled={!dirty || busy || open}
            labels={{
              idle: t(record ? 'actions.update' : 'actions.create'),
              saving: t('actions.saving'),
              saved: t('actions.saved'),
            }}
          />
        </div>
      ) : (
        <p role="status">{t('readOnly')}</p>
      )}
      <StudioDetailTabs
        ariaLabel={t('title')}
        mobileSelectLabel={t('title')}
        tabs={tabs}
        value={tab}
        onValueChange={setTab}
        keepMounted
      />
    </form>
  );
}
function Detail() {
  const params = useParams({ strict: false }) as { id?: string; contentId?: string };
  const id = params.contentId ?? params.id;
  return <Load key={id} id={id} />;
}
function Load({ id }: { id?: string }) {
  const t = useText();
  const [item, setItem] = React.useState<Station | null>();
  const [resume, setResume] = React.useState<{ initialTab?: string; notice?: string }>({});
  const [version, increment] = React.useReducer((n) => n + 1, 0);
  React.useEffect(() => {
    const controller = new AbortController();
    if (id)
      void loadStation(id, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setItem(result);
        })
        .catch(() => {
          if (!controller.signal.aborted) setItem(null);
        });
    return () => controller.abort();
  }, [id, version]);
  if (!id || item === null) return <p role="alert">{t('error')}</p>;
  return item ? (
    <Editor
      key={version}
      initial={item}
      {...resume}
      reload={(initialTab, notice) => {
        setResume({ initialTab, notice });
        setItem(undefined);
        increment();
      }}
    />
  ) : (
    <p role="status">{t('loading')}</p>
  );
}
export const pluginViewBindings = [
  { bindingKey: 'measurementStationsDetail', component: Detail },
  { bindingKey: 'measurementStationsEditor', component: () => <Editor /> },
  { bindingKey: 'measurementStationsList', component: StationList },
] as const;
export const pluginMeasurementStations: PluginDefinition = {
  ...descriptor,
  routes: descriptor.routes.map((route) => ({
    ...route,
    component: route.id === descriptor.settings?.routeId ? Settings : MapPage,
  })),
};
