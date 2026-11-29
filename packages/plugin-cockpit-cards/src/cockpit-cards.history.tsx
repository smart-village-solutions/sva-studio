import { fetchIamContentHistory, usePluginTranslation } from '@sva/plugin-sdk';
import { StudioContentHistory } from '@sva/studio-ui-react';

export function CockpitCardsHistory({ contentId }: Readonly<{ contentId: string }>) {
  const pt = usePluginTranslation('cockpit-cards');
  const formatAction = (action: string) => {
    if (action === 'created' || action === 'create') return pt('history.actions.created');
    if (action === 'updated' || action === 'update') return pt('history.actions.updated');
    if (action === 'status_changed' || action === 'statusChanged')
      return pt('history.actions.statusChanged');
    return action;
  };
  return (
    <StudioContentHistory
      contentId={contentId}
      contentType={'cockpit-cards.cockpit-card'}
      loadHistory={(id, signal) =>
        fetchIamContentHistory(id, { contentType: 'cockpit-cards.cockpit-card', signal })
      }
      translate={pt}
      formatAction={formatAction}
    />
  );
}
