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

function writtenSlot(bytes, position) {
  const opcode = bytes[position];
  if ((opcode >= 0x36 && opcode <= 0x3a) || opcode === 0x84) {
    return bytes[position + 1];
  }
  if (opcode >= 0x3b && opcode <= 0x4e) {
    return (opcode - 0x3b) % 4;
  }
  if (opcode === 0xc4 && bytes[position + 1] === 0x84) {
    return bytes[position + 2] * 256 + bytes[position + 3];
  }
  return undefined;
}

export function jvmFlow(reader, limit, inferTypes) {
  const starts = new Set();
  const branches = new Map();
  const backedges = [];
  const forwardJumps = new Map();
  const localWrites = [];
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
    const written = writtenSlot(source, position);
    if (written !== undefined) {
      localWrites.push([position, written]);
    }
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
  return {
    loops: loopCycles(starts, branches, backedges),
    forwardJumps,
    inferTypes,
    localWrites,
  };
}

function loopCycles(starts, branches, backedges) {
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
  return loops;
}

export function jvmForwardTarget(body, position, limit, sharedExit) {
  const { reader } = body;
  const delta = Number(BigInt.asIntN(16, BigInt(reader.u2())));
  const target = position + delta;
  if (
    target < reader.offset ||
    (target > limit && target !== sharedExit) ||
    target >= reader.end
  ) {
    throw reader.error(
      'unsupported branch outside the enclosing forward region'
    );
  }
  if (!body.frames.frameAt(target)) {
    throw reader.error('branch target has no stack map frame');
  }
  return target;
}

function loopFrame(body, header, exit, limit) {
  const { frames, flow, reader } = body;
  const frame = frames.frameAt(header);
  if (exit > limit || exit >= reader.end || (!frame && !flow.inferTypes)) {
    throw reader.error('loop must stay in its region and have a stack map');
  }
  const supported = new Set([undefined, 'int', 'long', 'arguments']);
  if (!frame && !body.locals.every((local) => supported.has(local?.type))) {
    throw reader.error('loop frame inference requires integer locals');
  }
  return frame;
}

function validateLoopBackedge(body, entry, frame) {
  if (frame) {
    body.validateLocals(frame);
    return;
  }
  // Locals initialized only in the body are unavailable after the loop.
  const matches = entry.every((local, index) => {
    const actual = body.locals[index];
    return (
      local === undefined ||
      local === actual ||
      (local?.type !== undefined && local.type === actual?.type)
    );
  });
  body.reader.expect(
    matches,
    true,
    'loop locals do not match the inferred frame'
  );
}

export function liftJvmLoop(
  body,
  { header, condition, backedge, exit },
  limit
) {
  const { reader, code } = body;
  const frame = loopFrame(body, header, exit, limit);
  body.requireEmptyStack();
  body.enterRegion();
  const changedSlots = new Set(
    body.flow.localWrites
      .filter(([position]) => position >= header && position < backedge)
      .map(([, slot]) => slot)
  );
  const entry = body.locals.map((local, slot) => {
    if (local?.type === 'array') {
      local.array.unknownElements = true;
    }
    if (
      local?.type === 'int' ||
      (local?.type === 'long' && changedSlots.has(slot))
    ) {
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
  // The flow scan has already matched this guard to the instruction after the backedge.
  if (frame) {
    jvmForwardTarget(body, condition, exit);
  } else {
    reader.take(2);
  }
  const relation = body.branchCondition(opcode);
  body.requireEmptyStack();
  code.push(['compare-jump', relation, stop]);
  if (body.section(backedge) !== undefined) {
    throw reader.error('loop body must reach the backedge');
  }
  body.validateFrame();
  reader.take(3);
  body.requireEmptyStack();
  validateLoopBackedge(body, entry, frame);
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
