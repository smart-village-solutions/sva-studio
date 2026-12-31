import {
  applyEdits,
  getNodeValue,
  modify,
  parseTree,
  type Node,
  type ParseError,
} from 'jsonc-parser';

/**
 * Root node of a readable configuration file: valid JSON with the document's root, an object or,
 * for a tile list such as `voucherHome`, an array. A duplicate key only makes the fields on its
 * path `unsupported` (module contract, design 6), see `readNode`.
 */
export const parseConfiguration = (raw: string, root: 'object' | 'array' = 'object') => {
  try {
    JSON.parse(raw);
  } catch {
    return undefined;
  }
  const errors: ParseError[] = [];
  const tree = parseTree(raw, errors, { disallowComments: true });
  return tree?.type === root && !errors.length ? tree : undefined;
};

/** `undefined` = key absent, `null` = a container on the way is no object or a key is duplicated. */
export const readNode = (root: Node, path: readonly string[]): Node | undefined | null => {
  let node: Node | undefined = root;
  for (const key of path) {
    if (!node) return undefined;
    if (node.type !== 'object') return null;
    const matches: Node[] =
      node.children?.filter((property) => property.children?.[0]?.value === key) ?? [];
    if (matches.length > 1) return null;
    node = matches[0]?.children?.[1];
  }
  return node;
};

/** The node at `path` in `content`, if the file is readable and the path holds one. */
export const nodeAt = (content: string, path: readonly string[]) => {
  const root = parseConfiguration(content);
  return (root && readNode(root, path)) || undefined;
};

/** Whether the path holds a node, whatever its value. Removing a missing path writes nothing. */
export const nodeExists = (content: string, path: readonly string[]) => !!nodeAt(content, path);

/**
 * Removes the object at `path` when every key left in it counts as empty (a known key whose value
 * the app treats as absent). An object with any other key, also an unknown one, stays.
 */
export const removeIfEmpty = (
  content: string,
  path: readonly string[],
  isEmptyKey: (key: string, value: unknown) => boolean
) => {
  const node = nodeAt(content, path);
  if (node?.type !== 'object') return content;
  const empty = (node.children ?? []).every((property) => {
    const [key, value] = property.children ?? [];
    return !!key && !!value && isEmptyKey(String(key.value), getNodeValue(value));
  });
  return empty ? applyEdits(content, modify(content, [...path], undefined, {})) : content;
};
