import { useParams } from '@tanstack/react-router';
import { GenericItemsDetailPage } from './generic-items.detail-page.js';

export const GenericItemsCreatePage = ({
  principalControl,
}: Readonly<{
  principalControl?: import('@sva/studio-ui-react').MainserverPrincipalControlModel;
}> = {}) => <GenericItemsDetailPage mode="create" principalControl={principalControl} />;

export const GenericItemsEditPage = ({
  principalControl,
}: Readonly<{
  principalControl?: import('@sva/studio-ui-react').MainserverPrincipalControlModel;
}> = {}) => {
  const params = useParams({ strict: false }) as {
    readonly contentId?: string;
    readonly id?: string;
  };
  return (
    <GenericItemsDetailPage
      mode="edit"
      contentId={params.contentId ?? params.id}
      principalControl={principalControl}
    />
  );
};
