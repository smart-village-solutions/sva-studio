import type { IamProjectedConstructionSiteFields, IamProjectedJobFields } from '@sva/core';
import type {
  SvaMainserverGenericItemProjectionContentType,
  SvaMainserverProjectedPayloadField,
  SvaMainserverProjectionContentType,
} from './projection-content-types.js';
import type { SvaMainserverListResult } from './types.js';

export type SvaMainserverGenericTypeOwnership = Readonly<
  Record<string, SvaMainserverGenericItemProjectionContentType>
>;

export type SvaMainserverProjectionListItem = Readonly<{
  id: string;
  contentType: SvaMainserverProjectionContentType;
  title: string;
  author?: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  visible?: boolean;
  active?: boolean;
  status?: string;
  mapPosition?: Readonly<{ latitude: number; longitude: number }>;
  categoryIds?: readonly string[];
  jobList?: IamProjectedJobFields;
  constructionSiteList?: IamProjectedConstructionSiteFields;
  dataProvider?: Readonly<{ id?: string; name?: string }>;
}> &
  /** The type-specific fields the projection table declares (`payloadFields`). */
  Readonly<Partial<Record<SvaMainserverProjectedPayloadField, string>>>;

export type SvaMainserverProjectionListResult =
  SvaMainserverListResult<SvaMainserverProjectionListItem> &
    Readonly<{ skippedInvalidCount: number }>;

export type SvaMainserverWasteLocationKey = {
  readonly street: string;
  readonly zip: string;
  readonly city: string;
};

export type SvaMainserverNewsPayload = Readonly<Record<string, unknown>> & {
  readonly imageUrl?: string;
  readonly externalUrl?: string;
  readonly category?: string;
  readonly wasteLocationKeys?: readonly SvaMainserverWasteLocationKey[];
};

export type SvaMainserverWebUrl = {
  readonly id?: string;
  readonly url: string;
  readonly description?: string;
};

export type SvaMainserverWebUrlInput = {
  readonly url: string;
  readonly description?: string;
};

export type SvaMainserverGeoLocation = {
  readonly latitude?: number;
  readonly longitude?: number;
};

export type SvaMainserverAddress = {
  readonly id?: string;
  readonly addition?: string;
  readonly street?: string;
  readonly zip?: string;
  readonly city?: string;
  readonly kind?: string;
  readonly geoLocation?: SvaMainserverGeoLocation;
};

export type SvaMainserverAddressInput = Omit<SvaMainserverAddress, 'id'> & {
  readonly id?: number;
};
