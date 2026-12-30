// Check every instruction in the dispatcher's nested early-return branches.
// Ordinary binary functions still disallow returns inside a block.
export function readWorkerDispatch(reader, type, context, integer, maxDepth) {
  const message = 'Invalid WebAssembly worker dispatcher';
  function expect(...bytes) {
    for (const byte of bytes) {
      reader.expect(byte, message);
    }
  }
  if (
    type.params.length !== 1 ||
    type.params[0] !== integer ||
    type.result !== integer
  ) {
    throw reader.error(message);
  }
  expect(0); // No locals.
  let depth = 0;
  while (reader.source[reader.offset] === 2) {
    expect(2, 0x40, 2, 0x40); // paired empty blocks for the then and else labels
    depth += 2;
    if (depth > maxDepth) {
      throw reader.error(message);
    }
  }
  if (!depth) {
    throw reader.error(message);
  }
  const code = [];
  for (let tag = 0; tag < depth / 2; tag++) {
    expect(0x20, 0, 0x42, tag, 0x52, 0x0d, 0, 0x10);
    const worker = context.callable[reader.uint()];
    if (!worker?.name || worker.params.length || worker.result !== integer) {
      throw reader.error(message);
    }
    expect(0x0f, 0x0c, 1, 0x0b, 0x0b);
    const skip = `L${tag * 2 + 1}`;
    const end = `L${tag * 2 + 2}`;
    code.push(
      ['load', 0],
      ['push', tag],
      ['compare-jump', 'notEqual', skip],
      ['call', worker.name, 0],
      ['return'],
      ['jump', end],
      ['label', skip],
      ['label', end]
    );
  }
  expect(0x42, 0, 0x0f, 0x0b);
  reader.finish();
  code.push(['push', 0], ['return']);
  return {
    name: type.name,
    parameterCount: 1,
    slotNames: ['ut_worker_tag'],
    returns: true,
    comments: [],
    code,
  };
}
