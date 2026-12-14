import { Link } from '@tanstack/react-router';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, StudioFormSummary, StudioPersistentFormError } from '@sva/studio-ui-react';
import type { useConstructionSiteEditor } from './construction-sites.editor-state.js';

export function EditorFeedback({
  s,
  created,
}: Readonly<{ s: ReturnType<typeof useConstructionSiteEditor>; created: boolean }>) {
  const pt = usePluginTranslation('construction-sites');
  return (
    <>
      {s.failure ? <StudioPersistentFormError message={pt(s.failure)} /> : null}
      {s.message === 'messages.saved' ? (
        <StudioFormSummary kind="success">{pt(s.message)}</StudioFormSummary>
      ) : s.message ? (
        <p role="status">{pt(s.message)}</p>
      ) : null}
      {s.record?.writeBlockedReason ? <p role="alert">{pt('messages.blocked')}</p> : null}
      {s.categoryError ? <p role="status">{pt('messages.categoryError')}</p> : null}
      {s.pending ? (
        <StudioPersistentFormError
          message={pt('messages.unknown')}
          retryLabel={pt('actions.recover')}
          retryDisabled={s.busy}
          onRetry={() => void s.recover()}
        />
      ) : null}
      {created && s.record && !s.pending ? (
        <Button asChild>
          <Link to="/admin/construction-sites/$id" params={{ id: s.record.id }}>
            {pt('actions.openSaved')}
          </Link>
        </Button>
      ) : null}
    </>
  );
}
