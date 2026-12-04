import type {
  SvaMainserverGenericItemProjectionContentType,
  SvaMainserverGenericTypeOwnership,
} from '../../types.js';
import { JOBS_GENERIC_TYPE } from '../jobs-contract.js';
import { toSvaMainserverError } from './shared.js';

/**
 * Generic types that only their dedicated routes may create or edit, with the error the generic
 * items path returns for them. The ownership routes never match these types on the generic
 * routes either, so both checks read this one table.
 */
export const dedicatedRouteGenericTypeErrors = {
  [JOBS_GENERIC_TYPE]: 'job_dedicated_editor_required',
  Voucher: 'voucher_dedicated_editor_required',
} as const satisfies Readonly<Record<string, string>>;

export const isDedicatedRouteGenericType = (genericType: string): boolean =>
  Object.prototype.hasOwnProperty.call(dedicatedRouteGenericTypeErrors, genericType);

/** Rejects a generic items write that touches a type with a dedicated route. */
export const assertNoDedicatedRouteGenericType = (...genericTypes: readonly string[]): void => {
  for (const [genericType, message] of Object.entries(dedicatedRouteGenericTypeErrors)) {
    if (genericTypes.includes(genericType)) {
      throw toSvaMainserverError({ code: 'invalid_response', message, statusCode: 409 });
    }
  }
};

/**
 * Content type a GenericItem belongs to: the plugin that owns its generic type, or the generic
 * items plugin when no installed plugin owns it.
 */
export const resolveGenericItemContentType = (
  genericType: string,
  genericTypeOwnership: SvaMainserverGenericTypeOwnership
): SvaMainserverGenericItemProjectionContentType =>
  (Object.prototype.hasOwnProperty.call(genericTypeOwnership, genericType)
    ? genericTypeOwnership[genericType]
    : undefined) ?? 'generic-items.generic-item';
