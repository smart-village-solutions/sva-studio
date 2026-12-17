import { z } from 'zod';

import { entry, moduleOwner } from './app-configuration-kinds.js';

/**
 * Tiles of the voucher start page (OpenSpec `add-app-vouchers-configuration`). The file
 * `voucherHome` is a list of service tiles; its root is the one field. The keys of a tile are
 * changed through it (contract, decision 1) and listed in `app-configuration-service-tiles.ts`.
 */
export const vouchersFields = {
  voucherTiles: entry({
    document: 'voucherHome',
    ...moduleOwner('vouchers'),
    path: [],
    kind: 'serviceTiles',
    minAppVersion: '4.0.0',
    // Changes are checked key by key (`app-configuration-service-tiles.ts`).
    save: z.never(),
    removable: false,
  }),
} as const;
