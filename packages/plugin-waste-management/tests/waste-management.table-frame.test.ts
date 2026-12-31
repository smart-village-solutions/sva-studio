import { describe, expect, it } from 'vitest';

import { createPagedItems } from '../src/pagination-search-params.js';

describe('createPagedItems', () => {
  it('caps the active page to the available page count', () => {
    expect(
      createPagedItems({
        items: ['a', 'b', 'c'],
        page: 3,
        pageSize: 2,
      })
    ).toEqual({
      items: ['c'],
      pageCount: 2,
      safePage: 2,
      totalItems: 3,
    });
  });

  it.each([{ items: [] }, { items: ['a', 'b', 'c'] }])('shows all rows on a single page for $items', ({ items }) => {
    expect(createPagedItems({ items, page: 3, pageSize: 'all' })).toEqual({
      items,
      pageCount: 1,
      safePage: 1,
      totalItems: items.length,
    });
  });
});
