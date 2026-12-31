import { useParams } from '@tanstack/react-router';
import { PoiDetailPage } from './poi.detail-page.js';

export function PoiCreatePage({
  instanceId,
  principalControl,
}: Readonly<{
  instanceId?: string;
  principalControl?: import('@sva/studio-ui-react').MainserverPrincipalControlModel;
}> = {}) {
  return (
    <PoiDetailPage mode="create" instanceId={instanceId} principalControl={principalControl} />
  );
}

export function PoiEditPage({
  instanceId,
  principalControl,
}: Readonly<{
  instanceId?: string;
  principalControl?: import('@sva/studio-ui-react').MainserverPrincipalControlModel;
}> = {}) {
  const params = useParams({ strict: false }) as {
    readonly contentId?: string;
    readonly id?: string;
  };
  return (
    <PoiDetailPage
      mode="edit"
      contentId={params.contentId ?? params.id}
      instanceId={instanceId}
      principalControl={principalControl}
    />
  );
}
