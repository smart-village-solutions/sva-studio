import { useParams, useSearch, useNavigate } from '@tanstack/react-router';
import {
  usePluginTranslation,
  type MainserverActingPrincipalType,
  fetchIamContentHistory,
} from '@sva/plugin-sdk';
import { StudioContentHistory, type MainserverPrincipalControlModel } from '@sva/studio-ui-react';
import { JOBS_TYPE } from './contract.js';
import { useJobAccess, resolveJobPrincipal } from './jobs.access.js';
import { useJobEditor } from './jobs.editor-state.js';
import { JobEditor } from './jobs.editor.js';

type Props = Readonly<{ principalControl?: MainserverPrincipalControlModel }>;
function JobHistory({ id }: Readonly<{ id: string }>) {
  const pt = usePluginTranslation('jobs');
  return (
    <StudioContentHistory
      contentId={id}
      contentType={JOBS_TYPE}
      loadHistory={(contentId, signal) => fetchIamContentHistory(contentId, { contentType: JOBS_TYPE, signal })}
      translate={pt}
    />
  );
}
function Editor({ id, scope, principalControl }: Props & Readonly<{ id?: string; scope: string }>) {
  const state = useJobEditor(id, scope, principalControl?.value);
  const navigate = useNavigate();
  const onPrincipalChange = (principal: MainserverActingPrincipalType) => {
    const search = (current: Record<string, unknown>) => ({ ...current, principal });
    if (id) void navigate({ to: '/admin/jobs/$id', params: { id }, search, replace: true });
    else void navigate({ to: '/admin/jobs/new', search, replace: true });
  };
  return (
    <JobEditor
      state={state}
      principalControl={principalControl}
      onPrincipalChange={onPrincipalChange}
      history={id ? <JobHistory id={id} /> : null}
    />
  );
}
function ScopedEditor({ id, ...props }: Props & Readonly<{ id?: string }>) {
  const { session } = useJobAccess();
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const principal = resolveJobPrincipal(search.principal, props.principalControl);
  const principalControl =
    props.principalControl?.kind === 'selectable'
      ? { ...props.principalControl, value: principal }
      : props.principalControl;
  const scope = JSON.stringify([session.instanceId, session.subjectId, session.organizationId]);
  return (
    <Editor
      key={`${scope}:${id ?? 'new'}:${principal}`}
      {...props}
      principalControl={principalControl}
      id={id}
      scope={scope}
    />
  );
}
export function JobsCreatePage(props: Props) {
  return <ScopedEditor {...props} />;
}
export function JobsEditPage(props: Props) {
  const { id } = useParams({ strict: false }) as { id?: string };
  return <ScopedEditor {...props} id={id} />;
}
