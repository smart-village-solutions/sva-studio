import { describe, expect, it } from 'vitest';

import { createRoleSchema, createUserSchema } from './schemas.js';

describe('createRoleSchema', () => {
  it('defaults hidden roleLevel to zero when a display name is provided', () => {
    expect(
      createRoleSchema.parse({
        displayName: 'Redaktion',
        permissionIds: [],
      })
    ).toMatchObject({
      displayName: 'Redaktion',
      roleLevel: 0,
    });
  });

  it('keeps explicit technical keys available for legacy API clients', () => {
    expect(
      createRoleSchema.parse({
        roleName: 'legacy_editor',
        permissionIds: [],
      })
    ).toMatchObject({
      roleName: 'legacy_editor',
      roleLevel: 0,
    });
  });

  it('requires a display name when no legacy key is supplied', () => {
    expect(createRoleSchema.safeParse({ permissionIds: [] }).success).toBe(false);
  });
});

it('accepts silent personal preparation only without activation, mail, roles or groups', () => {
  const request = { email: 'owner@example.test', confirmedExternalOwner: true };
  expect(createUserSchema.safeParse(request).success).toBe(true);
  for (const invalid of [
    { status: 'active' },
    { sendPasswordSetupEmail: true },
    { isTechnicalAccount: true },
    { roleIds: ['12345678-1234-4123-a123-123456789012'] },
    { groupIds: ['12345678-1234-4123-a123-123456789012'] },
  ]) {
    expect(createUserSchema.safeParse({ ...request, ...invalid }).success).toBe(false);
  }
});
