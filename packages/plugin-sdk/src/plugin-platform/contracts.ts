import type { TenantModuleActivationPolicy } from '@sva/core';
export { PLUGIN_ROUTE_SCOPE_HEADER_NAME } from '@sva/core';

export const PLUGIN_PLATFORM_ADMIN_ROLE = 'instance_registry_admin';

export type PluginManifestCapability =
  | 'routing'
  | 'navigation'
  | 'iam'
  | 'audit'
  | 'jobs'
  | 'imports'
  | 'exports'
  | 'server'
  | 'integrations';

export type PluginExtensionTier = 'feature' | 'admin' | 'platform';
export type PluginTenantActivationPolicy = TenantModuleActivationPolicy;

export type PluginProductStatus = 'in-development' | 'active';

export type PluginManifest = {
  readonly pluginId: string;
  readonly manifestVersion: 1;
  readonly extensionTier: PluginExtensionTier;
  readonly tenantActivationPolicy: PluginTenantActivationPolicy;
  readonly version: string;
  readonly status: PluginProductStatus;
  readonly sdkVersion: string;
  readonly hostCompatibility: {
    readonly studioVersionRange: string;
    readonly requiredCapabilities?: readonly PluginManifestCapability[];
  };
  readonly entryPoints: {
    readonly descriptor?: string;
    readonly browser?: string;
    readonly server?: string;
    readonly jobs?: string;
    readonly integrations?: string;
  };
  readonly runtimeRequirements?: {
    readonly jobs?: string;
  };
};

export const pluginCatalogSourceTypes = [
  'workspace',
  'linked-package',
  'installed-distribution',
] as const;

export type PluginCatalogSourceType = (typeof pluginCatalogSourceTypes)[number];

export type PluginCatalogEntry = {
  readonly pluginId: string;
  readonly sourceType: PluginCatalogSourceType;
  readonly enabled: boolean;
  readonly legacyActivationVersion?: string;
  readonly sourceRef: string;
  readonly manifest: PluginManifest;
};
