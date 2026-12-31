import {
  formatCalendarDate,
  formatDateTimeInEditorTimeZone,
  readPluginLocales,
} from '@sva/plugin-sdk';
import { Badge, type StudioColumnDef } from '@sva/studio-ui-react';
import type {
  WasteEmailDeliverySummary,
  WasteEmailSubscriptionSummary,
} from '@sva/waste-management-contracts';
export type EmailMonitoringTranslate = (
  key: string,
  variables?: Readonly<Record<string, string | number>>
) => string;
export const formatEmailMonitoringTimestamp = (value: string | null, fallback: string) => {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? fallback
    : (formatDateTimeInEditorTimeZone(value, readPluginLocales().locale) ?? fallback);
};
const pickupDate = (value: string) =>
  formatCalendarDate(value, readPluginLocales().locale) ?? value;

const DoiStatus = ({
  email,
  pt,
}: {
  email: WasteEmailSubscriptionSummary['doiEmail'];
  pt: EmailMonitoringTranslate;
}) => {
  if (email === undefined) return null;
  return (
    <div>
      <dt className="font-medium">{pt('emailMonitoring.doiStatus')}</dt>
      <dd>
        {email
          ? pt(`emailMonitoring.deliveryStates.${email.status}`)
          : pt('emailMonitoring.noDoiEmail')}
        {email?.status === 'sent' && email.sentAt
          ? ` · ${formatEmailMonitoringTimestamp(email.sentAt, pt('emailMonitoring.unavailable'))}`
          : null}
      </dd>
    </div>
  );
};

export const EmailMonitoringSubscriptionItems = ({
  items,
  pt,
}: {
  items: WasteEmailSubscriptionSummary['items'];
  pt: EmailMonitoringTranslate;
}) => (
  <ul className="max-w-sm space-y-2 break-words">
    {[...new Set(items.map((item) => item.fraction))].map((fraction) => (
      <li key={fraction}>
        <p>{fraction}</p>
        <p className="text-xs text-muted-foreground">
          {items
            .filter((item) => item.fraction === fraction)
            .map((item) =>
              item.slotId.endsWith(':second')
                ? pt('emailMonitoring.second')
                : item.slotId.endsWith(':first')
                  ? pt('emailMonitoring.first')
                  : pt('emailMonitoring.reminder')
            )
            .join(' · ')}
        </p>
      </li>
    ))}
  </ul>
);

export const emailMonitoringSubscriptionColumns = (
  pt: EmailMonitoringTranslate
): readonly StudioColumnDef<WasteEmailSubscriptionSummary>[] => [
  {
    id: 'email',
    header: pt('emailMonitoring.email'),
    cell: (row) => (
      <div className="space-y-1 break-words">
        <p className="break-all font-medium">{row.maskedEmail}</p>
        <p className="text-muted-foreground">{row.city ?? pt('emailMonitoring.unavailable')}</p>
        <Badge>{pt(`emailMonitoring.states.${row.status}`)}</Badge>
        <p className="max-w-56 text-sm text-muted-foreground">
          {pt(`emailMonitoring.stateDescriptions.${row.status}`)}
        </p>
      </div>
    ),
  },
  {
    id: 'items',
    header: pt('emailMonitoring.items'),
    cell: (row) => <EmailMonitoringSubscriptionItems items={row.items} pt={pt} />,
  },
  {
    id: 'delivery',
    header: pt('emailMonitoring.emailDelivery'),
    cell: (row) => (
      <dl className="max-w-72 space-y-3 text-sm">
        <DoiStatus email={row.doiEmail} pt={pt} />
        <div>
          <dt className="font-medium">{pt('emailMonitoring.lastSentEmail')}</dt>
          <dd>
            {row.lastSentEmail
              ? `${pt(`emailMonitoring.kinds.${row.lastSentEmail.kind}`)} · ${formatEmailMonitoringTimestamp(row.lastSentEmail.sentAt, pt('emailMonitoring.unavailable'))}`
              : pt(`emailMonitoring.${row.lastSentEmail === null ? 'noSentEmail' : 'unavailable'}`)}
          </dd>
        </div>
        <div>
          <dt className="font-medium">
            {pt(
              `emailMonitoring.${row.nextEmail?.status === 'processing' ? 'deliveryStates.processing' : 'nextEmail'}`
            )}
          </dt>
          <dd>
            {row.nextEmail
              ? `${pt(`emailMonitoring.kinds.${row.nextEmail.kind}`)} · ${formatEmailMonitoringTimestamp(row.nextEmail.scheduledAt, pt('emailMonitoring.unavailable'))}`
              : pt(`emailMonitoring.${row.nextEmail === null ? 'noNextEmail' : 'unavailable'}`)}
          </dd>
        </div>
      </dl>
    ),
  },
];
export const emailMonitoringDeliveryColumns = (
  pt: EmailMonitoringTranslate
): readonly StudioColumnDef<WasteEmailDeliverySummary>[] => [
  {
    id: 'kind',
    header: pt('emailMonitoring.kind'),
    cell: (row) => (
      <div className="max-w-64 space-y-1 break-words">
        <p className="font-medium">{pt(`emailMonitoring.kinds.${row.kind}`)}</p>
        {row.fraction && <p>{row.fraction}</p>}
        {row.pickupDate && (
          <p className="text-sm text-muted-foreground">
            {pt('emailMonitoring.pickup', { date: pickupDate(row.pickupDate) })}
          </p>
        )}
      </div>
    ),
  },
  {
    id: 'status',
    header: pt('emailMonitoring.deliveryStatus'),
    cell: (row) => (
      <div className="max-w-80 space-y-2">
        <Badge>{pt(`emailMonitoring.deliveryStates.${row.status}`)}</Badge>
        <p className="text-sm text-muted-foreground">
          {row.error
            ? pt(`emailMonitoring.errors.${row.error}`)
            : pt(`emailMonitoring.deliveryDescriptions.${row.status}`)}
        </p>
        <p className="text-xs text-muted-foreground">
          {pt('emailMonitoring.attemptsCount', { count: row.attempts })}
        </p>
      </div>
    ),
  },
  {
    id: 'dates',
    header: pt('emailMonitoring.dates'),
    cell: (row) => (
      <dl className="space-y-2 text-sm">
        {(['createdAt', 'scheduledAt', 'sentAt'] as const).map(
          (key, i) =>
            row[key] && (
              <div key={key}>
                <dt className="text-xs text-muted-foreground">
                  {pt(`emailMonitoring.${['messageCreated', 'scheduled', 'sent'][i]}`)}
                </dt>
                <dd>
                  {formatEmailMonitoringTimestamp(row[key], pt('emailMonitoring.unavailable'))}
                </dd>
              </div>
            )
        )}
      </dl>
    ),
  },
];

export const EmailMonitoringSubscriptionSummary = ({
  subscription,
  pt,
}: {
  subscription: WasteEmailSubscriptionSummary;
  pt: EmailMonitoringTranslate;
}) => (
  <dl className="grid gap-4 rounded-lg border border-border bg-card p-4 text-sm sm:grid-cols-3">
    <div>
      <dt className="text-muted-foreground">{pt('emailMonitoring.status')}</dt>
      <dd>{pt(`emailMonitoring.states.${subscription.status}`)}</dd>
    </div>
    <div>
      <dt className="text-muted-foreground">{pt('emailMonitoring.city')}</dt>
      <dd>{subscription.city ?? pt('emailMonitoring.unavailable')}</dd>
    </div>
    <div>
      <dt className="text-muted-foreground">{pt('emailMonitoring.items')}</dt>
      <dd>
        <EmailMonitoringSubscriptionItems items={subscription.items} pt={pt} />
      </dd>
    </div>
    {(['createdAt', 'activatedAt', 'unsubscribedAt'] as const).map((key, i) => (
      <div key={key}>
        <dt className="text-muted-foreground">
          {pt(`emailMonitoring.${['created', 'activated', 'unsubscribed'][i]}`)}
        </dt>
        <dd className="mt-1 font-medium">
          {formatEmailMonitoringTimestamp(
            subscription[key],
            pt('emailMonitoring.unavailable')
          )}
        </dd>
      </div>
    ))}
  </dl>
);
