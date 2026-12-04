import type {
  SvaMainserverGenericItemProjectionContentType,
  SvaMainserverGenericTypeOwnership,
} from '../../types.js';
import { JOBS_GENERIC_TYPE } from '../jobs-contract.js';

/**
 * Generic types the adapter only lets their dedicated routes change, whichever plugins are
 * installed (see the `*_dedicated_editor_required` guards on the generic items path).
 */
const dedicatedRouteGenericTypes: ReadonlySet<string> = new Set([JOBS_GENERIC_TYPE, 'Voucher']);

export const isDedicatedRouteGenericType = (genericType: string): boolean =>
  dedicatedRouteGenericTypes.has(genericType);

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
