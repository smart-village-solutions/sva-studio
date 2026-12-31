import { useParams } from '@tanstack/react-router';
import { EventsDetailPage } from './events.detail-page.js';

export function EventsCreatePage({
  principalControl,
}: Readonly<{
  principalControl?: import('@sva/studio-ui-react').MainserverPrincipalControlModel;
}> = {}) {
  return <EventsDetailPage mode="create" principalControl={principalControl} />;
}

export function EventsEditPage({
  principalControl,
}: Readonly<{
  principalControl?: import('@sva/studio-ui-react').MainserverPrincipalControlModel;
}> = {}) {
  const params = useParams({ strict: false }) as {
    readonly contentId?: string;
    readonly id?: string;
  };
  return (
    <EventsDetailPage
      mode="edit"
      contentId={params.contentId ?? params.id}
      principalControl={principalControl}
    />
  );
}
