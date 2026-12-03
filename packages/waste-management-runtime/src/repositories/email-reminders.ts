import type { MailDispatchPayload } from '@sva/core';
import type { SqlExecutor } from '@sva/data-repositories';
import type { WasteReminderTiming } from '@sva/waste-management-contracts';
import {
  createSubscriptionMethods,
  subscriptionStatements,
} from './email-reminders.subscriptions.js';
import {
  createOutboxUpsertMethods,
  outboxUpsertStatements,
} from './email-reminders.outbox-upsert.js';
import {
  createOutboxDispatchMethods,
  outboxDispatchStatements,
} from './email-reminders.outbox-dispatch.js';
import {
  createOutboxReconcileMethods,
  outboxReconcileStatements,
} from './email-reminders.outbox-reconcile.js';
import { createTokenMethods, tokenStatements } from './email-reminders.tokens.js';

export type WasteEmailReminderPendingSignupItem = Readonly<{
  id: string;
  fractionId: string;
  slotId: string;
  timing?: WasteReminderTiming;
}>;

export type WasteEmailReminderPendingSignupInput = Readonly<{
  subscriptionId: string;
  email: string;
  emailHash: string;
  selection: Readonly<{
    regionId?: string;
    cityId: string;
    streetId: string;
    houseNumberId?: string;
  }>;
  locationLabel: string;
  consentVersion: string;
  consentAcceptedAt: string;
  doiTokenHash: string;
  unsubscribeTokenHash: string;
  expiresAt: string;
  items: readonly WasteEmailReminderPendingSignupItem[];
  outbox: Readonly<{
    id: string;
    transportId: string;
    templateKey: string;
    sendAt: string;
    dedupeKey: string;
    payload: MailDispatchPayload;
  }>;
}>;

export type WasteEmailReminderActivationResult =
  | Readonly<{
      status: 'activated' | 'already_active';
      subscriptionId: string;
      locationLabel: string;
    }>
  | Readonly<{
      status: 'expired' | 'invalid';
    }>;

export type WasteEmailReminderUnsubscribeResult =
  | Readonly<{
      status: 'unsubscribed' | 'already_unsubscribed';
      subscriptionId: string;
      locationLabel: string;
    }>
  | Readonly<{
      status: 'invalid';
    }>;

export type WasteEmailReminderActiveSubscription = Readonly<{
  id: string;
  email: string;
  locationLabel: string;
  regionId?: string;
  cityId: string;
  streetId: string;
  houseNumberId?: string;
  unsubscribeTokenHash: string;
  items: readonly Omit<WasteEmailReminderPendingSignupItem, 'id'>[];
}>;

export type WasteEmailReminderUnsubscribeSubscription = Readonly<{
  subscriptionId: string;
  unsubscribeTokenHash: string;
}>;

export type WasteEmailReminderOutboxEntryInput = Readonly<{
  id: string;
  subscriptionId: string;
  messageKind: 'doi' | 'reminder';
  transportId: string;
  templateKey: string;
  sendAt: string;
  dedupeKey: string;
  payload: MailDispatchPayload;
  /** Carry the retry limit when a waiting pickup moves to another group key. */
  retryAttemptCount?: number;
}>;

export type WasteEmailReminderPlanningOrder = Readonly<{
  retryAt?: string;
  dedupeKey: string;
  status: 'pending' | 'processing' | 'sent' | 'failed' | 'cancelled';
  attemptCount: number;
  memberKeys?: readonly string[];
}>;

export type WasteEmailReminderOutboxLease = Readonly<{
  id: string;
  subscriptionId: string;
  messageKind: 'doi' | 'reminder';
  transportId: string;
  templateKey: string;
  dedupeKey: string;
  attemptCount: number;
  payload: MailDispatchPayload;
}>;

export type WasteEmailReminderRepository = Readonly<{
  createPendingSignup: (input: WasteEmailReminderPendingSignupInput) => Promise<void>;
  countSubscriptionsForEmailLocation: (input: {
    readonly emailHash: string;
    readonly selection: WasteEmailReminderPendingSignupInput['selection'];
  }) => Promise<number>;
  listActiveSubscriptions: () => Promise<readonly WasteEmailReminderActiveSubscription[]>;
  deleteExpiredPendingSubscriptions: (input: {
    readonly now: string;
  }) => Promise<{ readonly expiredPendingCount: number; readonly expiredDoiCount: number }>;
  enqueueOutboxEntry: (
    input: WasteEmailReminderOutboxEntryInput
  ) => Promise<'inserted' | 'refreshed' | 'duplicate'>;
  refreshPendingOutboxEntry: (input: Omit<WasteEmailReminderOutboxEntryInput, 'id'>) => Promise<boolean>;
  cancelInvalidReminderOutboxEntries: (input: {
    readonly validDedupeKeys: readonly string[];
    readonly now: string;
  }) => Promise<number>;
  hasDueReminderOutboxEntries: (input: { readonly now: string }) => Promise<boolean>;
  loadLockedReminderPlanningOrders: (input: {
    readonly subscriptionId: string;
    readonly pickupDates: readonly string[];
    readonly dedupeKeys: readonly string[];
  }) => Promise<readonly WasteEmailReminderPlanningOrder[] | null>;
  markUnresolvedReminderDeliveries: (input: { readonly now: string }) => Promise<number>;
  leaseDueOutboxEntries: (input: {
    readonly now: string;
    readonly leasedAt?: string;
    readonly limit: number;
  }) => Promise<readonly WasteEmailReminderOutboxLease[]>;
  claimOutboxEntryForDispatch: (input: {
    readonly outboxId: string;
    readonly leasedAt: string;
  }) => Promise<boolean>;
  markOutboxEntrySent: (input: {
    readonly outboxId: string;
    readonly now: string;
    readonly leasedAt: string;
    readonly providerMessageId?: string;
  }) => Promise<boolean>;
  markOutboxEntryFailed: (input: {
    readonly outboxId: string;
    readonly now: string;
    readonly leasedAt: string;
    readonly errorMessage: string;
    readonly retryAt?: string;
  }) => Promise<boolean>;
  loadUnsubscribeSubscriptionById: (input: {
    readonly subscriptionId: string;
  }) => Promise<WasteEmailReminderUnsubscribeSubscription | null>;
  activateByDoiTokenHash: (input: {
    readonly tokenHash: string;
    readonly now: string;
  }) => Promise<WasteEmailReminderActivationResult>;
  unsubscribeByTokenHash: (input: {
    readonly tokenHash: string;
    readonly now: string;
  }) => Promise<WasteEmailReminderUnsubscribeResult>;
}>;

export const createWasteEmailReminderRepository = (
  executor: SqlExecutor
): WasteEmailReminderRepository => ({
  ...createSubscriptionMethods(executor),
  ...createOutboxUpsertMethods(executor),
  ...createOutboxDispatchMethods(executor),
  ...createOutboxReconcileMethods(executor),
  ...createTokenMethods(executor),
});

export const wasteEmailReminderStatements = {
  createPendingSignupSubscription: subscriptionStatements.createPendingSignupSubscription,
  createPendingSignupItem: subscriptionStatements.createPendingSignupItem,
  createPendingSignupOutbox: subscriptionStatements.createPendingSignupOutbox,
  createOutboxEntry: outboxUpsertStatements.createOutboxEntry,
  countSubscriptionsForEmailLocation: subscriptionStatements.countSubscriptionsForEmailLocation,
  listActiveSubscriptions: subscriptionStatements.listActiveSubscriptions,
  deleteExpiredPendingSubscriptions: subscriptionStatements.deleteExpiredPendingSubscriptions,
  leaseDueOutboxEntries: outboxDispatchStatements.leaseDueOutboxEntries,
  claimOutboxEntryForDispatch: outboxDispatchStatements.claimOutboxEntryForDispatch,
  markOutboxEntrySent: outboxDispatchStatements.markOutboxEntrySent,
  markOutboxEntryFailed: outboxDispatchStatements.markOutboxEntryFailed,
  cancelInvalidReminderOutboxEntries: outboxReconcileStatements.cancelInvalidReminderOutboxEntries,
  selectSubscriptionByDoiTokenHash: tokenStatements.selectSubscriptionByDoiTokenHash,
  selectSubscriptionByUnsubscribeTokenHash:
    tokenStatements.selectSubscriptionByUnsubscribeTokenHash,
  selectSubscriptionById: tokenStatements.selectSubscriptionById,
  activateSubscription: tokenStatements.activateSubscription,
  unsubscribeSubscription: tokenStatements.unsubscribeSubscription,
} as const;
