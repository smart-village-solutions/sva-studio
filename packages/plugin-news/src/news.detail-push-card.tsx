import { formatDateTimeInEditorTimeZone, toDatetimeLocalValue } from '@sva/plugin-sdk';
import {
  Checkbox,
  LocalDateTimeInput,
  Radio,
  StudioDetailCard,
  StudioField,
  getStudioFormFieldProps,
} from '@sva/studio-ui-react';
import { useEffect } from 'react';
import { Controller, useFormContext, useWatch, type Control } from 'react-hook-form';
import { translateNewsFieldError } from './news.detail-page.helpers.js';
import { NewsDetailTargetingSection } from './news.detail-targeting-tab.js';
import type { NewsDetailSettingsTabProps } from './news.detail-settings-tab.js';
import type { NewsContentItem, NewsDetailFormValues } from './news.types.js';
import type { WasteTargetingAvailability } from './news.waste-payload.js';
import type { NewsWasteMasterDataOverview } from './news.waste-targeting.js';
import { deduplicateWasteLocationKeys } from './news.waste-payload.js';
const targets = (keys: unknown, categories: readonly string[]) =>
  JSON.stringify([
    deduplicateWasteLocationKeys(keys)
      .map((key) => JSON.stringify(key))
      .sort(),
    [...categories].sort(),
  ]);
const formatMetadataDate = (date: string) => formatDateTimeInEditorTimeZone(date) ?? date;
function PushOptions({
  control,
  pt,
  defaultTiming,
}: {
  control: Control<NewsDetailFormValues>;
  pt: NewsDetailSettingsTabProps['pt'];
  defaultTiming: 'publication' | 'now';
}) {
  const {
    setValue,
    formState: { errors },
  } = useFormContext<NewsDetailFormValues>();
  const [pushEnabled, timing, publication] = useWatch({
    control,
    name: ['pushNotificationEnabled', 'pushTiming', 'scheduledPublicationAt'],
  });
  const future = defaultTiming === 'publication';
  const bindings = getStudioFormFieldProps({
    id: 'news-push-at',
    error: translateNewsFieldError(errors.pushLocalTime, pt),
  });
  return (
    <>
      <label
        htmlFor="news-push-notification-enabled"
        className="flex items-start gap-3 rounded-lg border border-border-subtle p-4 text-sm"
      >
        <Controller
          control={control}
          name="pushNotificationEnabled"
          render={({ field }) => (
            <Checkbox
              id="news-push-notification-enabled"
              aria-labelledby="news-push-notification-label"
              aria-describedby="news-push-notification-hint"
              checked={field.value}

              onChange={(event) => {
                setValue('pushTiming', defaultTiming);
                field.onChange(event.target.checked);
              }}
            />
          )}
        />
        <span className="space-y-1">
          <span id="news-push-notification-label" className="block font-medium text-foreground">
            {pt('fields.pushNotification')}
          </span>
          <span id="news-push-notification-hint" className="block text-muted-foreground">
            {pt('cards.settings.push.toggleHint')}
          </span>
        </span>
      </label>
      {pushEnabled && (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">{pt('cards.settings.push.time')}</legend>
          {[defaultTiming, 'custom'].map((option) => (
            <label key={option} className="flex items-center gap-2">
              <Radio
                name="pushTiming"
                checked={option === (timing ?? defaultTiming)}
                value={option}
                onChange={() =>
                  setValue('pushTiming', option === 'custom' ? 'custom' : defaultTiming, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />
              {pt('cards.settings.push.' + option)}
            </label>
          ))}
          {timing === 'custom' && (
            <StudioField {...bindings} label={pt('cards.settings.push.time')} required>
              <Controller
                control={control}
                name="pushLocalTime"
                render={({ field }) => (
                  <LocalDateTimeInput
                    {...bindings.controlProps}
                    label={pt('cards.settings.push.time')}
                    value={field.value ?? ''}
                    required
                    min={toDatetimeLocalValue(future ? publication : new Date().toISOString())}
                    onValueChange={field.onChange}
                  />
                )}
              />
            </StudioField>
          )}
        </fieldset>
      )}
    </>
  );
}
const stopsPlannedPush = (
  loadedItem: NewsContentItem | null,
  publicationMode: NewsDetailFormValues['publicationMode'],
  publication: string,
  keys: NewsDetailFormValues['wasteLocationKeys'],
  categories: string[]
) => {
  if (!loadedItem?.pushScheduledAt) return false;
  return (
    targets(keys, categories) !==
      targets(
        loadedItem.payload.wasteLocationKeys,
        loadedItem.categories?.map((category) => category.name) ?? []
      ) ||
    publicationMode === 'draft' ||
    (publicationMode === 'scheduled'
      ? Date.parse(publication) !== Date.parse(loadedItem.publishedAt)
      : Date.parse(loadedItem.publishedAt) > Date.now())
  );
};
export function NewsPushNotificationCard({
  control,
  loadedItem,
  canSendPushNotification,
  publicationMode,
  pt,
  wasteOverview,
  wasteTargetingAvailability,
  onLoadWasteOverview,
}: Readonly<{
  control: Control<NewsDetailFormValues>;
  loadedItem: NewsContentItem | null;
  canSendPushNotification: boolean;
  publicationMode: NewsDetailFormValues['publicationMode'];
  pt: NewsDetailSettingsTabProps['pt'];
  wasteOverview: NewsWasteMasterDataOverview | null;
  wasteTargetingAvailability: WasteTargetingAvailability;
  onLoadWasteOverview: () => Promise<boolean>;
}>) {
  const { setValue } = useFormContext<NewsDetailFormValues>();
  const pushEnabled = useWatch({ control, name: 'pushNotificationEnabled' });
  const timing = useWatch({ control, name: 'pushTiming' });
  const publication = useWatch({ control, name: 'scheduledPublicationAt' });
  const future = publicationMode === 'scheduled' && Date.parse(publication) > Date.now();
  const defaultTiming = future ? 'publication' : 'now';
  const [keys, categories] = useWatch({ control, name: ['wasteLocationKeys', 'categories'] });
  const changed = stopsPlannedPush(loadedItem, publicationMode, publication, keys, categories);
  useEffect(() => {
    if (pushEnabled && timing && timing !== 'custom' && timing !== defaultTiming) {
      setValue('pushNotificationEnabled', false, { shouldDirty: true });
      setValue('pushTiming', undefined);
    }
  }, [defaultTiming, pushEnabled, timing, setValue]);
  return (
    <StudioDetailCard
      title={pt('cards.settings.push.title')}
      description={pt('cards.settings.push.description')}
    >
      {loadedItem?.pushStopped && <p role="alert">{pt('cards.settings.push.stopped')}</p>}
      {loadedItem?.pushFailed && <p role="alert">{pt('cards.settings.push.failed')}</p>}
      {loadedItem?.pushNotificationsSentAt ? (
        <dl className="space-y-1 text-sm">
          <dt className="font-medium text-foreground">{pt('fields.pushNotificationsSentAt')}</dt>
          <dd className="text-muted-foreground">
            {formatMetadataDate(loadedItem.pushNotificationsSentAt)}
          </dd>
        </dl>
      ) : loadedItem?.pushScheduledAt ? (
        changed ? (
          <p role="alert">{pt('cards.settings.push.willStop')}</p>
        ) : (
          <>
            <p>
              {pt('cards.settings.push.planned', {
                date: formatMetadataDate(loadedItem.pushScheduledAt),
              })}
            </p>
            {canSendPushNotification && (
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={timing === 'cancel'}
                  onChange={(event) =>
                    setValue('pushTiming', event.target.checked ? 'cancel' : 'now', {
                      shouldDirty: true,
                    })
                  }
                />
                {pt('cards.settings.push.cancel')}
              </label>
            )}
          </>
        )
      ) : canSendPushNotification && publicationMode !== 'draft' ? (
        <PushOptions control={control} pt={pt} defaultTiming={defaultTiming} />
      ) : null}
      {canSendPushNotification &&
      (pushEnabled || Boolean(loadedItem)) &&
      wasteTargetingAvailability !== 'forbidden' ? (
        <NewsDetailTargetingSection
          overview={wasteOverview}
          pt={pt}
          readOnly={Boolean(loadedItem?.pushNotificationsSentAt)}
          availability={wasteTargetingAvailability}
          onLoadOverview={onLoadWasteOverview}
        />
      ) : null}
    </StudioDetailCard>
  );
}
