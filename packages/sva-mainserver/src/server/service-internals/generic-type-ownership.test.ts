import { describe, expect, it } from 'vitest';

import {
  assertNoDedicatedRouteGenericType,
  dedicatedRouteGenericTypeErrors,
  isDedicatedRouteGenericType,
  resolveGenericItemContentType,
} from './generic-type-ownership.js';

describe('dedicated route generic types', () => {
  it.each(Object.entries(dedicatedRouteGenericTypeErrors))(
    'keeps %s off the generic write and ownership paths',
    (genericType, message) => {
      expect(isDedicatedRouteGenericType(genericType)).toBe(true);
      expect(() => assertNoDedicatedRouteGenericType('FAQ', genericType)).toThrow(
        expect.objectContaining({ message, statusCode: 409 })
      );
    }
  );

  it('covers jobs and vouchers', () => {
    expect(Object.keys(dedicatedRouteGenericTypeErrors).sort()).toEqual(['Job', 'Voucher']);
  });

  it.each(['FAQ', 'COCKPIT_CARD', 'ConstructionSite', 'toString'])(
    'lets %s through',
    (genericType) => {
      expect(isDedicatedRouteGenericType(genericType)).toBe(false);
      expect(() => assertNoDedicatedRouteGenericType(genericType)).not.toThrow();
    }
  );

  it('reports the job error first when an update touches both types', () => {
    expect(() => assertNoDedicatedRouteGenericType('Voucher', 'Job')).toThrow(
      expect.objectContaining({ message: 'job_dedicated_editor_required' })
    );
  });
});

describe('resolveGenericItemContentType', () => {
  it('uses the owning plugin, or generic items when none owns the type', () => {
    const ownership = { FAQ: 'faq.faq' } as const;
    expect(resolveGenericItemContentType('FAQ', ownership)).toBe('faq.faq');
    expect(resolveGenericItemContentType('UNREGISTERED', ownership)).toBe(
      'generic-items.generic-item'
    );
    expect(resolveGenericItemContentType('toString', ownership)).toBe('generic-items.generic-item');
  });
});
