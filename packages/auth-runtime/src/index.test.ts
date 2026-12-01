import { describe, expect, it } from 'vitest';

import * as indexEntry from './index.js';
import { authRoutePaths, authRuntimePackageRoles, authRuntimeVersion } from './index.js';
import * as serverEntry from './server.js';
import { withAuthenticatedUser, withMediaRepository } from './server.js';

describe('@sva/auth-runtime package scaffold', () => {
  it('declares the target package role', () => {
    expect(authRuntimeVersion).toBe('0.0.1');
    expect(authRuntimePackageRoles).toContain('session');
  });

  it('exposes auth runtime route contracts through the target edge', () => {
    expect(authRoutePaths).toContain('/auth/login');
    expect(authRoutePaths).toContain('/auth/account-action');
    expect(authRoutePaths).toContain('/auth/dev-login');
    expect(authRoutePaths).toContain('/auth/dev-logout');
    expect(authRoutePaths).toContain('/api/v1/iam/health/ready');
    expect(authRoutePaths).toContain('/api/v1/iam/instances/audit');
    expect(authRoutePaths).toContain('/api/v1/iam/instances/$instanceId/audit');
    expect(authRoutePaths.filter((path) => path.startsWith('/api/v1/waste-management/'))).toEqual(
      []
    );
  });

  it('exposes auth runtime server contracts through the target edge', () => {
    expect(typeof withAuthenticatedUser).toBe('function');
    expect(typeof withMediaRepository).toBe('function');
  });

  it('keeps the lease-bound provisioning credential readback internal', () => {
    expect(indexEntry).not.toHaveProperty(
      'requireLeasedProvisioningOrganizationMainserverCredentials'
    );
    expect(serverEntry).not.toHaveProperty(
      'requireLeasedProvisioningOrganizationMainserverCredentials'
    );
    expect(typeof indexEntry.readEffectiveSvaMainserverCredentialsWithStatus).toBe('function');
  });
});
