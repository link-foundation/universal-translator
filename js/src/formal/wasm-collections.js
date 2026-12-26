// Collection handles are scoped to one instance. The WebAssembly stack
// represents integers, text handles and raw binary64 bits as i64.
export function wasmCollections(text, array, compare, limit = Infinity) {
  const collections = [];
  let allocated = 0;
  function reserve() {
    if (++allocated > limit) {
      throw new Error('Collection storage limit exceeded');
    }
  }
  function create(kind, items) {
    reserve();
    return BigInt(collections.push({ kind, items }) - 1);
  }
  function get(handle, kind) {
    const entry = collections[Number(handle)];
    if (entry?.kind !== kind) {
      throw new Error(`Invalid WebAssembly ${kind} handle`);
    }
    return entry.items;
  }
  function append(kind, handle, value) {
    reserve();
    get(handle, kind).push(value);
    return 0n;
  }
  function take(kind, handle, remove) {
    const items = get(handle, kind);
    if (!items.length) {
      throw new RangeError('Collection is empty');
    }
    const value = items.at(kind === 'queue' ? 0 : -1);
    if (remove) {
      if (kind === 'queue') {
        items.shift();
      } else {
        items.pop();
      }
      allocated--;
    }
    return value;
  }
  const map = (handle) => get(handle, 'map');
  return {
    map_create: () => create('map', new Map()),
    map_set(handle, key, value) {
      const items = map(handle);
      text(key);
      if (!items.has(key)) {
        reserve();
      }
      items.set(key, value);
      return 0n;
    },
    map_get(handle, key) {
      const items = map(handle);
      if (!items.has(key)) {
        throw new RangeError('Map key is absent');
      }
      return items.get(key);
    },
    map_has: (handle, key) => BigInt(map(handle).has(key)),
    map_size: (handle) => BigInt(map(handle).size),
    map_keys: (handle) =>
      array(
        [...map(handle).keys()].sort((a, b) => Number(compare(a, b))).map(text)
      ),
    stack_create: () => create('stack', []),
    stack_push: (handle, value) => append('stack', handle, value),
    stack_pop: (handle) => take('stack', handle, true),
    stack_peek: (handle) => take('stack', handle, false),
    stack_size: (handle) => BigInt(get(handle, 'stack').length),
    queue_create: () => create('queue', []),
    queue_enqueue: (handle, value) => append('queue', handle, value),
    queue_dequeue: (handle) => take('queue', handle, true),
    queue_peek: (handle) => take('queue', handle, false),
    queue_size: (handle) => BigInt(get(handle, 'queue').length),
  };
}
