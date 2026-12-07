// Recognize the forward exit and trailing backedge of a pre-tested JVM loop.
export const isJvmIntegerBranch = (opcode) => opcode >= 0x99 && opcode <= 0xa4;

export function readJvmLongComparison(body) {
  const { reader } = body;
  const branch = reader.source[reader.offset];
  if (reader.offset >= reader.end || branch < 0x99 || branch > 0x9e) {
    throw reader.error('lcmp requires an immediate comparison with zero');
  }
  body.pop('long');
  body.pop('long');
  // The actual stack holds an int. Keep both machine operands until the branch.
  body.push({ type: 'int', width: 1, longComparison: true });
}

export function jvmBranchCondition(body, opcode, relations) {
  const value = body.pop('int');
  if (opcode >= 0x9f) {
    body.pop('int');
  } else if (!value.longComparison) {
    body.code.push(['push', 0]);
  }
  return relations[(opcode - 0x99) % relations.length];
}

function instructionSize(bytes, position) {
  const opcode = bytes[position];
  if (
    [0x10, 0x12, 0x15, 0x16, 0x18, 0x19, 0x36, 0x37, 0x39, 0x3a, 0xbc].includes(
      opcode
    )
  ) {
    return 2;
  }
  if (
    [0x11, 0x13, 0x14, 0x84, 0xa7, 0xb2, 0xb6, 0xb7, 0xb8, 0xbb, 0xbd].includes(
      opcode
    ) ||
    isJvmIntegerBranch(opcode)
  ) {
    return 3;
  }
  if (opcode === 0xc4 && bytes[position + 1] === 0x84) {
    return 6;
  }
  return 1;
}

export function jvmFlow(reader, limit) {
  const starts = new Set();
  const branches = new Map();
  const backedges = [];
  const forwardJumps = new Map();
  const { offset, end, source, view } = reader;
  for (let position = offset; position < end; ) {
    if (starts.size === limit) {
      throw reader.error('too many instructions in a method');
    }
    const size = instructionSize(source, position);
    if (position + size > end) {
      break;
    }
    starts.add(position);
    const opcode = source[position];
    if (opcode === 0xa7 || isJvmIntegerBranch(opcode)) {
      const target = position + view.getInt16(position + 1);
      if (opcode === 0xa7) {
        if (target < position) {
          backedges.push([target, position]);
        } else if (target > position) {
          forwardJumps.set(position + size, target);
        }
      } else {
        branches.set(target, [...(branches.get(target) ?? []), position]);
      }
    }
    position += size;
  }
  const loops = new Map();
  for (const [header, backedge] of backedges) {
    const exit = backedge + 3;
    const guards = (branches.get(exit) ?? []).filter(
      (position) => position >= header && position < backedge
    );
    if (starts.has(header) && guards.length === 1 && !loops.has(header)) {
      loops.set(header, { header, condition: guards[0], backedge, exit });
    }
  }
  return { loops, forwardJumps };
}

export function liftJvmLoop(
  body,
  { header, condition, backedge, exit },
  limit
) {
  const { reader, code } = body;
  const frame = body.frames.frameAt(header);
  if (!frame || exit > limit) {
    throw reader.error('loop must stay in its region and have a stack map');
  }
  body.requireEmptyStack();
  body.enterRegion();
  const entry = body.locals.map((local) => {
    if (local?.type === 'array') {
      local.array.unknownElements = true;
    }
    if (local?.type === 'int' || local?.type === 'long') {
      return { ...local, value: undefined };
    }
    return local;
  });
  body.locals = [...entry];
  const guard = body.slotNames.length;
  body.slotNames.push(`jvm_loop_guard${guard}`);
  const top = `jvm_loop_top${header}`;
  const stop = `jvm_loop_stop${header}`;
  const again = `jvm_loop_again${header}`;
  const done = `jvm_loop_done${header}`;
  code.push(['push', 1], ['store', guard], ['label', top]);
  code.push(['load', guard], ['push', 0], ['compare-jump', 'equal', done]);
  if (body.section(condition, undefined, header) !== undefined) {
    throw reader.error('loop condition must reach the guard');
  }
  body.validateFrame();
  const opcode = reader.u1();
  body.forwardTarget(condition, exit);
  const relation = body.branchCondition(opcode);
  body.requireEmptyStack();
  code.push(['compare-jump', relation, stop]);
  if (body.section(backedge) !== undefined) {
    throw reader.error('loop body must reach the backedge');
  }
  body.validateFrame();
  reader.take(3);
  body.requireEmptyStack();
  body.validateLocals(frame);
  if (
    entry.some(
      (local, slot) =>
        local?.type === 'array' && local.array !== body.locals[slot]?.array
    )
  ) {
    throw reader.error('loop reassigns an array local across the backedge');
  }
  if (
    entry.some(
      (local, slot) => local?.type === 'builder' && local !== body.locals[slot]
    )
  ) {
    throw reader.error(
      'loop reassigns a StringBuilder local across the backedge'
    );
  }
  body.locals = entry;
  code.push(['jump', again], ['label', stop], ['push', 0], ['store', guard]);
  code.push(['label', again], ['jump', top], ['label', done]);
  body.branchDepth -= 1;
}
