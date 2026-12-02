import * as dataClient from '@sva/data-client';
import * as repos from '@sva/data-repositories';
import * as reposServer from '@sva/data-repositories/server';
import { describe, expect, it } from 'vitest';

import * as data from './index.js';
import * as dataServer from './server.js';

const serverOnlyExports = [
  'deleteExternalInterfaceRecord',
  'listExternalInterfaceRecords',
  'listExternalInterfaceTypeDefinitions',
  'loadDefaultExternalInterfaceRecord',
  'loadExternalInterfaceRecordByAlias',
  'loadInstanceIntegrationRecord',
  'resetInstanceIntegrationServerState',
  'saveExternalInterfaceConnectionCheck',
  'saveExternalInterfaceRecord',
  'saveExternalInterfaceTypeDefinition',
  'saveInstanceIntegrationRecord',
] as const;

describe('@sva/data public entry points', () => {
  it('re-exports the leading data client and repositories from the package root', () => {
    expect(data.createDataClient).toBe(dataClient.createDataClient);
    expect(data.createExternalInterfaceRepository).toBe(repos.createExternalInterfaceRepository);
    expect(data.externalInterfaceStatements).toBe(repos.externalInterfaceStatements);
  });

  it.each(serverOnlyExports)('exposes %s only through @sva/data/server', (name) => {
    expect(data).not.toHaveProperty(name);
    expect(dataServer[name]).toBeTypeOf('function');
    expect(dataServer[name]).toBe(reposServer[name]);
  });
});
