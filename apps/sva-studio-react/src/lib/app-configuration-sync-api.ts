import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const readAppConfiguration = createServerFn({ method: 'GET' })
  .validator(async (value: unknown) => {
    const { appConfigurationIdSchema } = await import('@sva/sva-mainserver');
    return z.object({ id: appConfigurationIdSchema.optional() }).strict().parse(value);
  })
  .handler(async ({ data }) => {
    const { getRequest, setResponseHeader } = await import('@tanstack/react-start/server');
    setResponseHeader('Cache-Control', 'no-store');
    const { readAppConfiguration } = await import('./app-configuration-sync.server');
    return readAppConfiguration(getRequest(), data);
  });

export const readAppConfigurationHtmlPages = createServerFn({ method: 'GET' })
  .validator((value: unknown) => z.object({}).strict().parse(value ?? {}))
  .handler(async () => {
    const { getRequest, setResponseHeader } = await import('@tanstack/react-start/server');
    setResponseHeader('Cache-Control', 'no-store');
    const { readAppConfigurationHtmlPages } = await import('./app-configuration-sync.server');
    return readAppConfigurationHtmlPages(getRequest());
  });

export const saveAppConfiguration = createServerFn({ method: 'POST' })
  .validator(async (value: unknown) => {
    const { appConfigurationSaveSchema } = await import('@sva/sva-mainserver');
    return appConfigurationSaveSchema.parse(value);
  })
  .handler(async ({ data }) => {
    const { getRequest, setResponseHeader } = await import('@tanstack/react-start/server');
    setResponseHeader('Cache-Control', 'no-store');
    const { saveAppConfiguration } = await import('./app-configuration-sync.server');
    return saveAppConfiguration(getRequest(), data);
  });

export const saveAppConfigurationPage = createServerFn({ method: 'POST' })
  .validator(async (value: unknown) => {
    const { appConfigurationPageSaveSchema } = await import('@sva/sva-mainserver');
    return appConfigurationPageSaveSchema.parse(value);
  })
  .handler(async ({ data }) => {
    const { getRequest, setResponseHeader } = await import('@tanstack/react-start/server');
    setResponseHeader('Cache-Control', 'no-store');
    const { saveAppConfigurationPage } = await import('./app-configuration-sync.server');
    return saveAppConfigurationPage(getRequest(), data);
  });

export const changeAppConfigurationVariant = createServerFn({ method: 'POST' })
  .validator(async (value: unknown) => {
    const { appConfigurationVariantCommandSchema } = await import('@sva/sva-mainserver');
    return appConfigurationVariantCommandSchema.parse(value);
  })
  .handler(async ({ data }) => {
    const { getRequest, setResponseHeader } = await import('@tanstack/react-start/server');
    setResponseHeader('Cache-Control', 'no-store');
    const { changeAppConfigurationVariant } = await import('./app-configuration-sync.server');
    return changeAppConfigurationVariant(getRequest(), data);
  });
