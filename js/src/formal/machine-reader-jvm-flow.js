// Recognize a JVM loop's header, condition, backedge and exit.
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

function longLocal(bytes, position, write) {
  const opcode = bytes[position];
  if (opcode === (write ? 0x37 : 0x16)) {
    return bytes[position + 1];
  }
  const base = write ? 0x3f : 0x1e;
  return opcode >= base && opcode < base + 4 ? opcode - base : undefined;
}

function localSlot(bytes, position) {
  const opcode = bytes[position];
  if (opcode >= 0x15 && opcode <= 0x19) {
    return bytes[position + 1];
  }
  if (opcode >= 0x1a && opcode <= 0x2d) {
    return (opcode - 0x1a) % 4;
  }
  return writtenSlot(bytes, position);
}

export function jvmFlow(reader, limit, inferTypes, frames) {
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
    loops: loopCycles(
      starts,
      branches,
      backedges,
      (header) => inferTypes || frames.frameAt(header),
      inferTypes
    ),
    forwardJumps,
    inferTypes,
    localWrites,
    starts: [...starts],
  };
}

function loopCycles(starts, branches, backedges, hasHeaderFrame, inferTypes) {
  const loops = new Map();
  const unconditionalHeaders = new Set(backedges.map(([header]) => header));
  for (const [header, backedge] of backedges) {
    const exit = backedge + 3;
    const guards = (branches.get(exit) ?? []).filter(
      (position) => position >= header && position < backedge
    );
    if (starts.has(header) && guards.length === 1 && !loops.has(header)) {
      loops.set(header, { header, condition: guards[0], backedge, exit });
    }
  }
  // A guard around a final inner loop may also jump to the outer
  // header. Multiple backedges are candidates only for that pattern.
  const headers = [];
  for (const [header, incoming] of branches) {
    const backward = incoming.filter((position) => position > header);
    if (
      backward.length > 0 &&
      starts.has(header) &&
      hasHeaderFrame(header) &&
      !loops.has(header) &&
      !unconditionalHeaders.has(header)
    ) {
      const backedge = backward.at(-1);
      const exit = backedge + 3;
      if (starts.has(exit)) {
        if (backward.length === 1) {
          loops.set(header, { header, condition: backedge, backedge, exit });
        }
        headers.push([header, backward]);
      }
    }
  }
  if (!inferTypes) {
    matchTailLoops(loops, branches, backedges, starts, hasHeaderFrame, headers);
  }
  return loops;
}

// javac may thread the last inner while's exit through the outer goto.
// Its conditional backedge then looks like a post-test, but the outer
// guard skips the entire nested loop. Require both framed headers and
// a forward exit just past the inner goto. Earlier tests may share
// that exit only if they sit outside the loop.
function matchTailLoops(loops, branches, backedges, starts, hasFrame, headers) {
  for (const [inner, jump] of backedges) {
    const exit = jump + 3;
    const guards = branches.get(exit);
    if (
      !guards?.length ||
      guards.at(-1) >= inner ||
      loops.has(inner) ||
      !starts.has(inner) ||
      !hasFrame(inner)
    ) {
      continue;
    }
    const cycle = tailChain(loops, headers, guards.at(-1), inner, jump);
    if (cycle && (guards.length === 1 || guards.at(-2) < cycle.header)) {
      loops.set(cycle.header, cycle);
    }
  }
}

// Work outwards from the final goto. Each exit test must jump to a
// unique earlier framed header. Any additional guards for that header
// must precede the child, and the parent's own test must precede them.
function tailChain(loops, headers, condition, inner, jump) {
  const exit = jump + 3;
  let tail;
  let limit = jump;
  let child = inner;
  while (child > condition) {
    const candidates = headers.filter(([header, incoming]) => {
      const test = incoming.at(-1);
      return (
        header < child &&
        condition < incoming[0] &&
        (incoming.length === 1 || incoming.at(-2) < child) &&
        child <= test &&
        test < limit &&
        !loops.get(header)?.tail
      );
    });
    if (candidates.length !== 1) {
      return undefined;
    }
    const [[header, incoming]] = candidates;
    tail = {
      header: child,
      condition: incoming.at(-1),
      backedge: tail ? exit : jump,
      exit,
      tail,
    };
    child = header;
    limit = incoming[0];
  }
  return { header: child, condition, backedge: exit, exit, tail };
}

// javac can give both arms of a nested conditional its enclosing join.
export function jvmThenExit(body, target, limit, sharedExit) {
  const jump = body.flow.forwardJumps.get(target);
  return jump <= limit && body.frames.frameAt(jump) ? jump : sharedExit;
}

export function jvmForwardTarget(body, position, limit, sharedExit, cycle) {
  const { reader } = body;
  const delta = Number(BigInt.asIntN(16, BigInt(reader.u2())));
  const target = position + delta;
  // javac can thread the final if directly through the goto at the end of
  // a pre-tested loop. Both paths must re-enter the exact same header.
  if (
    cycle?.backedge === limit &&
    position > cycle.condition &&
    target === cycle.header &&
    body.frames.frameAt(target)
  ) {
    return limit;
  }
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

export function requireEmptyJvmStack({ reader, stack }) {
  if (stack.length) {
    throw reader.error('conditional branches require an empty operand stack');
  }
}

const returnTypes = new Map([
  [0xac, 'int'],
  [0xad, 'long'],
  [0xaf, 'double'],
  [0xb0, 'text'],
]);

export function readJvmReturn(body, opcode) {
  const type = returnTypes.get(opcode);
  if (type !== body.method.result || (!type && opcode !== 0xb1)) {
    throw body.reader.error('return does not match the method descriptor');
  }
  if (type) {
    body.pop(type);
  }
  body.code.push([type ? 'return' : 'return-nothing']);
}

function liftJvmLegacyBreak(body, opcode, position, loop) {
  const { reader, flow, code } = body;
  if (!flow.inferTypes || position + 6 > loop.backedge) {
    return false;
  }
  const target = position + reader.view.getInt16(position + 1);
  // Jasmin may emit an unreachable second goto for the conditional join.
  if (
    flow.forwardJumps.get(position + 6) !== loop.exit ||
    (target !== position + 6 &&
      (target !== position + 9 ||
        target > loop.backedge ||
        flow.forwardJumps.get(target) !== target))
  ) {
    return false;
  }
  reader.take(target - reader.offset);
  const relation = body.branchCondition(opcode);
  requireEmptyJvmStack(body);
  const otherwise = `jvm_else${position}`;
  code.push(
    ['compare-jump', relation, otherwise],
    ['jump', `jvm_loop_done${loop.header}`],
    ['label', otherwise]
  );
  return true;
}

export function liftJvmBranch(body, opcode, position, limit, sharedExit, loop) {
  if (
    loop?.backedge === limit &&
    liftJvmLegacyBreak(body, opcode, position, loop)
  ) {
    return;
  }
  return body.branch(opcode, position, limit, sharedExit, loop);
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

function longLiteral(body, position) {
  const { source, view } = body.reader;
  const opcode = source[position];
  if (opcode === 0x09 || opcode === 0x0a) {
    return BigInt(opcode - 0x09);
  }
  if (opcode === 0x14) {
    const [tag, value] = body.pool[view.getUint16(position + 1)] ?? [];
    return tag === 5 ? value : undefined;
  }
}

function rangeSlotsArePrivate(body, { cursor, controls, term, bind, advance }) {
  const { source } = body.reader;
  return body.flow.starts.every((position) => {
    const slot = localSlot(source, position);
    if (slot === cursor) {
      return controls.includes(position);
    }
    return slot !== term || (position >= bind && position < advance);
  });
}

function longRangeLiterals(body, initial, bound, stride, branch) {
  const start = longLiteral(body, initial);
  const end = longLiteral(body, bound);
  const step = longLiteral(body, stride);
  if (
    ![start, end, step].every((value) => Number.isSafeInteger(Number(value))) ||
    step === 0n ||
    body.reader.source[branch] !== (step > 0n ? 0x9c : 0x9e)
  ) {
    return undefined;
  }
  const relation = step > 0n ? 'greaterOrEqual' : 'lessOrEqual';
  return { start, end, step, relation };
}

function rangeControls(body, header, condition, backedge) {
  const { source } = body.reader;
  const { starts } = body.flow;
  const first = starts.indexOf(header);
  const last = starts.indexOf(backedge);
  if (first < 2 || last < first + 10 || starts[first + 3] !== condition) {
    return undefined;
  }
  const [
    initial,
    initialize,
    test,
    bound,
    compare,
    branch,
    copy,
    bind,
    bodyStart,
  ] = starts.slice(first - 2, first + 7);
  const [advance, stride, addition, update] = starts.slice(last - 4, last);
  const literals = longRangeLiterals(body, initial, bound, stride, branch);
  if (!literals || source[compare] !== 0x94 || source[addition] !== 0x61) {
    return undefined;
  }
  const cursor = longLocal(source, test, false);
  const term = longLocal(source, bind, true);
  if (
    cursor === undefined ||
    term === undefined ||
    ![initialize, update].every(
      (position) => longLocal(source, position, true) === cursor
    ) ||
    ![copy, advance].every(
      (position) => longLocal(source, position, false) === cursor
    ) ||
    body.locals[cursor]?.value !== literals.start ||
    body.locals[term] !== undefined ||
    !rangeSlotsArePrivate(body, {
      cursor,
      controls: [initialize, test, copy, advance, update],
      term,
      bind,
      advance,
    })
  ) {
    return undefined;
  }
  return { cursor, term, ...literals, bodyStart, advance };
}

function termBounds(start, end, step) {
  const forward = step > 0n;
  const distance = forward ? end - start : start - end;
  const stride = forward ? step : -step;
  const hops = distance > 0n ? (distance - 1n) / stride : 0n;
  const last = start + step * hops;
  return forward ? [start, last] : [last, start];
}

function liftJvmRange(body, range, header, exit, entry) {
  const { cursor, term, start, end, step, relation, bodyStart, advance } =
    range;
  const { code, reader } = body;
  const cursorSlot = body.slots[cursor];
  const termSlot = body.slots[term];
  const top = `jvm_range_top${header}`;
  const done = `jvm_range_done${header}`;
  // Both the comparison and the private cursor update use two longs.
  reader.expect(
    body.stackLimit >= 4,
    true,
    'instruction stack exceeds max_stack'
  );
  body.validateLocal(term, 'long', body.locals[term]);
  body.push({ type: 'long', width: 2, bounds: termBounds(start, end, step) });
  code.push(['label', top], ['load', cursorSlot], ['push', Number(end)]);
  code.push(['compare-jump', relation, done], ['load', cursorSlot]);
  body.storeLocal(term, 'long', termSlot, undefined);
  body.branchLocals.delete(cursorSlot);
  body.branchLocals.delete(termSlot);
  reader.take(bodyStart - reader.offset);
  if (body.section(advance) !== undefined) {
    throw reader.error('range body must reach the cursor update');
  }
  requireEmptyJvmStack(body);
  validateLoopBackedge(body, entry);
  reader.take(exit - reader.offset);
  body.locals = entry;
  // A final overshoot can exceed the portable range. It fits in a native
  // long and is private to the loop, so lifting observes only the terms.
  code.push(
    ['load', cursorSlot],
    ['push', Number(step)],
    ['arithmetic', 'add']
  );
  code.push(['store', cursorSlot], ['jump', top], ['label', done]);
  body.branchDepth -= 1;
}

function liftLoopBody(body, loop) {
  const { reader } = body;
  if (body.section(loop.backedge, undefined, loop) !== undefined) {
    throw reader.error('loop body must reach the backedge');
  }
  if (!loop.tail) {
    body.validateFrame();
    reader.take(3);
  }
}

// Lift a threaded tail inside the arm that actually reaches it.
export function liftJvmLoopAt(body, position, end, currentLoop) {
  const tail = currentLoop?.tail;
  const threaded = tail?.header === position;
  const loop = threaded ? tail : body.flow.loops.get(position);
  if (!loop || position === currentLoop?.header) {
    return false;
  }
  liftJvmLoop(body, loop, end, threaded);
  return true;
}

export function liftJvmLoop(body, loop, limit, threaded = false) {
  const { header, condition, backedge, exit } = loop;
  const { reader, code } = body;
  const frame = loopFrame(body, header, exit, limit);
  const postTested = condition === backedge;
  const range =
    frame || postTested
      ? undefined
      : rangeControls(body, header, condition, backedge);
  requireEmptyJvmStack(body);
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
      return { ...local, value: undefined, bounds: undefined };
    }
    return local;
  });
  body.locals = [...entry];
  if (range) {
    liftJvmRange(body, range, header, exit, entry);
    return;
  }
  const guard = body.slotNames.length;
  body.slotNames.push(`jvm_loop_guard${guard}`);
  const top = `jvm_loop_top${header}`;
  const stop = `jvm_loop_stop${header}`;
  const again = `jvm_loop_again${header}`;
  const done = `jvm_loop_done${header}`;
  code.push(['push', 1], ['store', guard], ['label', top]);
  code.push(['load', guard], ['push', 0], ['compare-jump', 'equal', done]);
  if (body.section(condition, undefined, loop) !== undefined) {
    throw reader.error('loop must reach its condition');
  }
  body.validateFrame();
  const opcode = reader.u1();
  if (postTested || threaded) {
    // The scan matched this branch to the current or enclosing header.
    reader.take(2);
  } else if (frame) {
    jvmForwardTarget(body, condition, exit);
  } else {
    reader.take(2);
  }
  const relation = body.branchCondition(opcode);
  requireEmptyJvmStack(body);
  if (postTested) {
    // On fallthrough clear the next-entry guard. On the backedge it stays set.
    code.push(['compare-jump', relation, again], ['push', 0], ['store', guard]);
    code.push(['jump', stop], ['label', again], ['label', stop]);
  } else {
    code.push(['compare-jump', relation, stop]);
    liftLoopBody(body, loop);
    code.push(['jump', again], ['label', stop], ['push', 0], ['store', guard]);
    code.push(['label', again]);
  }
  requireEmptyJvmStack(body);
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
  code.push(['jump', top], ['label', done]);
  body.branchDepth -= 1;
}
