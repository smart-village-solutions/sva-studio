import { wastePageSizes } from '@sva/waste-management-contracts';

export type WastePageSize = (typeof wastePageSizes)[number];
export const defaultWastePageSize = 100;

export const normalizePositiveInteger = (value: unknown, fallback: number): number => {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number.parseInt(value, 10);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  return fallback;
};

export const normalizePageSize = (value: unknown): WastePageSize => {
  if (value === 'all') return value;
  const requestedSize = normalizePositiveInteger(value, defaultWastePageSize);
  return wastePageSizes.find((size) => size === requestedSize) ?? defaultWastePageSize;
};

export const getWastePageCount = (total: number, pageSize: number | 'all'): number =>
  pageSize === 'all' ? 1 : Math.max(1, Math.ceil(total / pageSize));

export const createPagedItems = <TItem>({
  items,
  page,
  pageSize,
}: {
  readonly items: readonly TItem[];
  readonly page: number;
  readonly pageSize: number | 'all';
}) => {
  if (pageSize === 'all') return { items, pageCount: 1, safePage: 1, totalItems: items.length };
  const pageCount = getWastePageCount(items.length, pageSize);
  const safePage = Math.min(Math.max(page, 1), pageCount);
  const startIndex = (safePage - 1) * pageSize;

  return {
    items: items.slice(startIndex, startIndex + pageSize),
    pageCount,
    safePage,
    totalItems: items.length,
  };
};
