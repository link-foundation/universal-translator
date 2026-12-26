import { formatModule } from '../../bin/parity.js';

export const isShard = (path) =>
  /^data\/parity\/inventory-[a-z0-9.-]+\.lino$/u.test(path);

// Start a fresh shard for a different source tree. Adding an API in one
// directory then leaves unrelated golden translations and ports untouched.
function group({ kind, id }) {
  if (kind !== 'module' && kind !== 'golden') {
    return kind;
  }
  const directories = id
    .slice(kind.length + 1)
    .split('/')
    .slice(0, -1);
  return [kind, ...directories.slice(0, 3)]
    .join('-')
    .toLowerCase()
    .replaceAll(/[^a-z0-9.-]+/gu, '-');
}

export function shardInventory(entries) {
  const shards = new Map();
  const counts = new Map();
  let section;
  let path;
  let lines;
  for (const entry of entries) {
    const source = formatModule(entry);
    const length = source.split('\n').length - 1;
    if (length >= 1500) {
      throw new Error(
        `Parity module exceeds the shard line limit: ${entry.id}`
      );
    }
    const key = group(entry);
    if (section !== key || lines + length > 1500) {
      section = key;
      const number = (counts.get(key) ?? 0) + 1;
      counts.set(key, number);
      path = `data/parity/inventory-${key}-${number}.lino`;
      shards.set(path, 'modules:\n');
      lines = 1;
    }
    shards.set(path, shards.get(path) + source);
    lines += length;
  }
  return shards;
}
