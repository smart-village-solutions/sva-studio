import { getNodeValue, type Node } from 'jsonc-parser';

import type { ServiceTileProjection as Tile } from '../app-configuration-kinds.js';
import {
  opensVoucherList,
  serviceTileKeyNames,
  serviceTileKeys,
  type ServiceTileKey,
} from '../app-configuration-service-tiles.js';
import { readNode } from './app-configuration-json.js';
import { canonical, fingerprint } from './app-configuration-lists.js';
import { projectEntry } from './app-configuration-projection.js';

/** Projection of service tiles (OpenSpec `add-app-vouchers-configuration`, decisions 3 and 5). */

const missingMarker = { missing: true };
const unreadableMarker = { unreadable: true };

/** The value at `path` inside a tile: absent, unreadable (no object on the way, duplicate key) or stored. */
const valueAt = (node: Node | undefined | null) => {
  if (node === undefined) return missingMarker;
  if (node === null) return unreadableMarker;
  return getNodeValue(node) as unknown;
};

/** A key the app treats as set: any value but `null`, `false`, `0` and `""` (`!!value`). */
const isSet = (node: Node | undefined | null) => !!node && !!getNodeValue(node);

const projectTile = (node: Node, origin: number): Tile => {
  const object = node.type === 'object';
  const at = (path: readonly string[]) => (object ? readNode(node, path) : null);
  const text = (path: readonly string[]) => {
    const value = valueAt(at(path));
    return typeof value === 'string' ? value : null;
  };
  const target = { routeName: text(['routeName']), query: text(['params', 'query']) };
  const categoryId = valueAt(at(['params', 'queryVariables', 'categoryId']));
  const categoryIds = valueAt(at(['params', 'queryVariables', 'categoryIds']));
  return {
    origin,
    // Identity of a tile: target, query and both category keys, missing as its own value (decision 3).
    identity: object
      ? canonical([
          valueAt(at(['routeName'])),
          valueAt(at(['params', 'query'])),
          categoryId,
          categoryIds,
        ])
      : canonical({ tile: getNodeValue(node) as unknown }),
    // Two tiles of equal identity that differ only in other keys (unknown ones too) differ here,
    // so a swap of them counts as a changed list (review of #2580).
    fingerprint: fingerprint(getNodeValue(node)),
    editable: object && opensVoucherList(target),
    target,
    categoryId: typeof categoryId === 'string' || typeof categoryId === 'number' ? categoryId : null,
    categoryCount: Array.isArray(categoryIds) ? categoryIds.length : 0,
    hasIcon: ['iconName', 'svg', 'icon'].some((key) => isSet(at([key]))),
    ...(Object.fromEntries(
      serviceTileKeyNames.map((key) => [key, projectEntry(serviceTileKeys[key], at(serviceTileKeys[key].path))])
    ) as Pick<Tile, ServiceTileKey>),
  };
};

/** Projection of the tile list at `node`; a list that is no array is `unsupported`. */
export const projectServiceTiles = (node: Node) =>
  node.type === 'array'
    ? { state: 'value' as const, value: (node.children ?? []).map(projectTile) }
    : { state: 'unsupported' as const };
