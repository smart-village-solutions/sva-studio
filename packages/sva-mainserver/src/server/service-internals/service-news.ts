import type {
  SvaMainserverConnectionInput,
  SvaMainserverGenericTypeOwnership,
  SvaMainserverListQuery,
  SvaMainserverNewsListInput,
  SvaMainserverNewsInput,
  SvaMainserverNewsItem,
  SvaMainserverWebUrl,
  SvaMainserverProjectionContentType,
} from '../../types.js';
import type { ServiceContext } from './service-context.js';
import { withUpdatedPayload } from './shared.js';

import { newsPushAudience } from '../news-route-metadata.js';

const urlInput = (url?: SvaMainserverWebUrl) =>
  url && { url: url.url, description: url.description };
const newsForPush = (item: SvaMainserverNewsItem) => {
  const address = item.address;
  const stripId = <T extends { readonly id?: string }>(source: T): Omit<T, 'id'> => {
    const { id, ...copy } = source;
    void id;
    return copy;
  };
  return {
    title: item.title,
    author: item.author,
    externalId: item.externalId,
    keywords: item.keywords,
    fullVersion: item.fullVersion,
    charactersToBeShown: item.charactersToBeShown,
    newsType: item.newsType,
    showPublishDate: item.showPublishDate,
    publishedAt: item.publishedAt,
    publicationDate: item.publicationDate,
    pushNotification: true,
    payload: item.payload,
    sourceUrl: urlInput(item.sourceUrl),
    address: address ? stripId(address) : undefined,
    categories: item.categories.map(({ name }) => ({ name })),
    contentBlocks: item.contentBlocks.map(({ title, intro, body, mediaContents }) => ({
      title,
      intro,
      body,
      mediaContents: mediaContents.map((media) => ({
        ...stripId(media),
        sourceUrl: urlInput(media.sourceUrl),
      })),
    })),
  };
};

type PushSource = Pick<SvaMainserverNewsInput, 'publishedAt' | 'payload' | 'categories'> &
  Pick<SvaMainserverNewsItem, 'dataProvider'>;
const assertPushSource = (
  current: SvaMainserverNewsItem,
  input: { newsId: string; news: PushSource }
) => {
  if (current.id !== input.newsId || current.dataProvider?.id !== input.news.dataProvider?.id)
    throw new Error('news_push_item_mismatch');
  if (current.pushNotificationsSentAt) return current.pushNotificationsSentAt;
  if (
    !(Date.parse(current.publishedAt) <= Date.now()) ||
    Date.parse(current.publishedAt) !== Date.parse(input.news.publishedAt) ||
    newsPushAudience(current) !== newsPushAudience(input.news)
  )
    throw new Error('news_push_changed');
};

export const createNewsService = ({
  loadValidatedInstanceConfig,
  loadListCredentialMetadata,
  newsOperations,
  projectionListOperations,
  newsVisibilityOperations,
}: ServiceContext) => {
  const listNews = async (input: SvaMainserverConnectionInput & SvaMainserverNewsListInput) => {
    const config = await loadValidatedInstanceConfig(input, 'load_instance_config');
    const credentialMetadata = await loadListCredentialMetadata(input);
    return {
      ...(await newsOperations.listNewsWithConfig(input, config)),
      ...credentialMetadata,
    };
  };

  const listProjection = async (
    input: SvaMainserverConnectionInput &
      SvaMainserverListQuery & {
        readonly contentType: SvaMainserverProjectionContentType;
        readonly genericTypeOwnership: SvaMainserverGenericTypeOwnership;
      }
  ) => {
    const config = await loadValidatedInstanceConfig(input, 'load_instance_config');
    const credentialMetadata = await loadListCredentialMetadata(input);
    return {
      ...(await projectionListOperations.listProjectionWithConfig(
        input.contentType,
        input,
        config,
        input.genericTypeOwnership
      )),
      ...credentialMetadata,
    };
  };

  const getNews = async (input: SvaMainserverConnectionInput & { readonly newsId: string }) => {
    const config = await loadValidatedInstanceConfig(input, 'load_instance_config');
    return newsOperations.getNewsWithConfig(input, config);
  };

  const createNews = async (
    input: SvaMainserverConnectionInput & { readonly news: SvaMainserverNewsInput }
  ) => {
    const config = await loadValidatedInstanceConfig(input, 'load_instance_config');
    return newsOperations.writeNewsWithConfig(input, config);
  };

  const updateNews = async (
    input: SvaMainserverConnectionInput & {
      readonly newsId: string;
      readonly news: SvaMainserverNewsInput;
    }
  ) => {
    const config = await loadValidatedInstanceConfig(input, 'load_instance_config');
    const current = await newsOperations.getNewsWithConfig(input, config);
    if (input.news.pushNotification && current.pushNotificationsSentAt)
      throw new Error('news_push_already_sent');
    return newsOperations.writeNewsWithConfig(
      {
        ...input,
        news: {
          ...input.news,
          payload: withUpdatedPayload(input.news.payload, current.payload),
        },
        forceCreate: true,
      },
      config
    );
  };

  const deleteNews = async (input: SvaMainserverConnectionInput & { readonly newsId: string }) => {
    const config = await loadValidatedInstanceConfig(input, 'load_instance_config');
    return newsOperations.destroyNewsWithConfig(input, config);
  };

  const changeNewsVisibility = async (
    input: SvaMainserverConnectionInput & { readonly newsId: string; readonly visible: boolean }
  ) => {
    const config = await loadValidatedInstanceConfig(input, 'load_instance_config');
    await newsVisibilityOperations.changeNewsVisibilityWithConfig(input, config);
  };

  return {
    listNews,
    listProjection,
    getNews,
    createNews,
    updateNews,
    sendNewsPush: async (
      input: SvaMainserverConnectionInput & {
        newsId: string;
        news: PushSource;
      }
    ) => {
      const config = await loadValidatedInstanceConfig(input, 'load_instance_config');
      const current = await newsOperations.getNewsWithConfig({ ...input, forPush: true }, config);
      const alreadySent = assertPushSource(current, input);
      if (alreadySent) return alreadySent;
      const saved = await newsOperations.writeNewsWithConfig(
        { ...input, news: newsForPush(current), forceCreate: true },
        config
      );
      if (saved.id !== input.newsId) throw new Error('news_push_item_mismatch');
      const sentAt =
        saved.pushNotificationsSentAt ??
        (await newsOperations.getNewsWithConfig(input, config)).pushNotificationsSentAt;
      if (!sentAt) throw new Error('news_push_unconfirmed');
      return sentAt;
    },
    deleteNews,
    changeNewsVisibility,
  };
};
