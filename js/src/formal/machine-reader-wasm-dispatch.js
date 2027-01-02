const comparisons = new Map([
  [0x51, 'equal'],
  [0x52, 'notEqual'],
  [0x53, 'less'],
  [0x55, 'greater'],
  [0x57, 'lessOrEqual'],
  [0x59, 'greaterOrEqual'],
]);

const label = (section) => `wasm_dispatch${section}`;

// Some acyclic functions start with a stack of blocks and use br_if
// to skip multiple arms of a short-circuit expression. Only switch to
// direct labels for a nonlocal exit. Keep ordinary structured blocks
// (including those with loops) on the general control path.
function hasOuterExit(cursor, limit) {
  for (let step = 0; step < limit; step++) {
    const opcode = cursor.byte();
    if (opcode === 0x20) {
      cursor.uint();
    } else if (opcode === 0x42) {
      cursor.leb(64, true);
    } else if (opcode === 0x0d) {
      if (cursor.uint() > 0) {
        return true;
      }
    } else if (
      !comparisons.has(opcode) &&
      ![0x7c, 0x7d, 0x7e, 0x7f, 0x81].includes(opcode)
    ) {
      return false;
    }
  }
  return false;
}

// The writer numbers its nested empty blocks from the inside out. The table
// jumps to the end of one of those blocks, with zero and the default entering
// the first section. Stores to the selector and branches back to this table
// can be replaced with direct jumps when no other instruction uses the slot.
export class WasmDispatch {
  static open(reader, values, code, i32, maxDepth, limit) {
    const header = reader.fork();
    const loop = header.takeIf(0x03);
    if (loop && !header.takeIf(0x40)) {
      return undefined;
    }
    let blocks = 0;
    while (header.takeIf(0x02)) {
      blocks += 1;
      if (blocks === maxDepth || !header.takeIf(0x40)) {
        return undefined;
      }
    }
    if (!loop && blocks >= 2 && hasOuterExit(header.fork(), limit)) {
      reader.offset = header.offset;
      return new WasmDispatch(
        reader,
        values.stack,
        code,
        undefined,
        i32,
        blocks
      );
    }
    if (!loop || blocks < 2 || !header.takeIf(0x20)) {
      return undefined;
    }
    const pc = values.localIndex(header.uint());
    if (
      pc < values.params + values.stateSlots.length ||
      values.locals[pc] !== i32 ||
      !header.takeIf(0x0e)
    ) {
      return undefined;
    }
    this.requireTable(header, blocks);
    reader.offset = header.offset;
    return new WasmDispatch(reader, values.stack, code, pc, i32, blocks - 1);
  }

  static requireTable(header, blocks) {
    if (header.uint() !== blocks) {
      throw header.error('unsupported dispatcher table size');
    }
    for (let target = 0; target < blocks; target += 1) {
      if (header.uint() !== target) {
        throw header.error('unsupported dispatcher table target');
      }
    }
    if (header.uint() !== 0 || !header.takeIf(0x0b)) {
      throw header.error('unsupported dispatcher default');
    }
  }

  constructor(reader, stack, code, pc, i32, sections) {
    this.reader = reader;
    this.stack = stack;
    this.code = code;
    this.pc = pc;
    this.i32 = i32;
    this.sections = sections;
    this.section = 0;
    this.closed = false;
  }

  get loop() {
    return this.pc !== undefined;
  }

  get remaining() {
    return this.sections - this.section;
  }

  requiresZero() {
    const labels = new Map();
    this.code.forEach(([operation, name], index) => {
      if (operation === 'label') {
        labels.set(name, index);
      }
    });
    return (slot) => {
      if (slot === this.pc) {
        return false;
      }
      const visited = new Uint8Array(this.code.length);
      const pending = [0];
      while (pending.length) {
        const index = pending.pop();
        if (
          index === undefined ||
          index >= this.code.length ||
          visited[index]
        ) {
          continue;
        }
        visited[index] = 1;
        const [operation, first, second] = this.code[index];
        if (operation === 'load' && first === slot) {
          return true;
        }
        if (operation === 'store' && first === slot) {
          continue;
        }
        if (operation === 'jump') {
          pending.push(labels.get(first));
        }
        if (['compare-jump', 'compare-real-jump'].includes(operation)) {
          pending.push(labels.get(second));
        }
        if (!['jump', 'return', 'return-nothing', 'trap'].includes(operation)) {
          pending.push(index + 1);
        }
      }
      return false;
    };
  }

  requireEmpty() {
    if (this.stack.length) {
      throw this.reader.error(
        'dispatcher branch requires an empty operand stack'
      );
    }
  }

  backward(cursor, extraDepth) {
    const target = Number(cursor.leb(32, true));
    if (!cursor.takeIf(0x21) || cursor.uint() !== this.pc) {
      return undefined;
    }
    if (
      target < 1 ||
      target > this.section ||
      !cursor.takeIf(0x0c) ||
      cursor.uint() !== this.remaining + extraDepth
    ) {
      throw cursor.error('invalid backward dispatcher branch');
    }
    return label(target);
  }

  conditional(cursor) {
    if (cursor.takeIf(0x0d)) {
      const depth = cursor.uint();
      if (depth >= this.remaining) {
        throw cursor.error('invalid forward dispatcher branch');
      }
      return label(this.section + depth + 1);
    }
    if (cursor.takeIf(0x04) && cursor.takeIf(0x40) && cursor.takeIf(0x41)) {
      const target = this.backward(cursor, 1);
      if (target && cursor.takeIf(0x0b)) {
        return target;
      }
    }
    return undefined;
  }

  compare(opcode, integer) {
    const cursor = this.reader.fork();
    if (opcode === 0x0d || opcode === 0x04) {
      cursor.offset -= 1;
    }
    const target = this.conditional(cursor);
    if (!target) {
      return false;
    }
    const relation = comparisons.get(opcode);
    if (relation) {
      const right = this.stack.pop();
      const left = this.stack.pop();
      // The text host interns equal strings to the same i64 handle.
      const textEquality = [0x51, 0x52].includes(opcode) && left === 'text';
      if ((!textEquality && left !== integer) || right !== left) {
        throw cursor.error('dispatcher comparison requires two i64 operands');
      }
    } else {
      if (this.stack.pop() !== this.i32) {
        throw cursor.error('dispatcher condition requires an i32 operand');
      }
      this.code.push(['push', 0]);
    }
    this.requireEmpty();
    this.reader.offset = cursor.offset;
    this.code.push(['compare-jump', relation ?? 'notEqual', target]);
    return true;
  }

  // A temporary store between two tests of the same exit breaks the
  // short-circuit expression. Only inline an observation when its result
  // immediately feeds the branch, retaining the usual live-operand checks.
  testsPath([operation, name]) {
    if (
      operation !== 'host-io' ||
      !['is_file', 'is_directory', 'is_symlink'].includes(name)
    ) {
      return false;
    }
    const cursor = this.reader.fork();
    return (
      cursor.takeIf(0x42) &&
      cursor.leb(64, true) === 0n &&
      (cursor.takeIf(0x51) || cursor.takeIf(0x52)) &&
      this.conditional(cursor) !== undefined
    );
  }

  isDeferred([operation, operand]) {
    return (
      operation === 'load' ||
      operation === 'arithmetic' ||
      operation === 'negate' ||
      operation === 'real-arithmetic' ||
      operation === 'real-negate' ||
      // Keep calls and bounded draws in operand order, including draws
      // inside an index. Stores still cannot cross a live operand.
      operation === 'call' ||
      (operation === 'host-io' &&
        [
          'random_below',
          'show_integer',
          'join_text',
          'text_scalar_at',
          'text_scalar_slice',
          'text_scalar_length',
          'text_scalar_compare',
        ].includes(operand))
    );
  }

  checkOperation(instruction, produced) {
    const [operation, operand] = instruction;
    if (['load', 'store'].includes(operation) && operand === this.pc) {
      throw this.reader.error('unexpected use of the dispatcher selector');
    }
    const constant = ['push', 'push-real', 'text-value'].includes(operation);
    if (
      !constant &&
      !this.isDeferred(instruction) &&
      this.stack.length !== Number(!!produced)
    ) {
      throw this.reader.error(
        'unsupported live operands across dispatcher effects'
      );
    }
  }

  jump(target, cursor) {
    this.requireEmpty();
    // A terminal loop transfer can precede the enclosing if's join branch.
    if (![0x0b, 0x0c].includes(cursor.source[cursor.offset])) {
      throw cursor.error(
        'a dispatcher jump must precede another branch or the end of its section'
      );
    }
    this.reader.offset = cursor.offset;
    this.code.push(['jump', target]);
  }

  close(result) {
    this.requireEmpty();
    if (this.remaining > 0) {
      this.section += 1;
      this.code.push(['label', label(this.section)]);
      this.closed = !this.loop && this.remaining === 0;
    } else {
      if (result && this.reader.source[this.reader.offset] !== 0x00) {
        throw this.reader.error('invalid result dispatcher epilogue');
      }
      this.closed = true;
    }
  }

  endReturn(result) {
    if (result) {
      if (
        this.stack.length !== 1 ||
        this.stack[0] !== result ||
        ![0x0b, 0x0c].includes(this.reader.source[this.reader.offset])
      ) {
        throw this.reader.error('invalid dispatcher return value or position');
      }
      this.stack.pop();
      this.code.push(['return']);
      return;
    }
    this.requireEmpty();
    const { offset, end, source } = this.reader;
    if (
      this.remaining !== 0 ||
      end - offset !== 2 ||
      source[offset] !== 0x0b ||
      source[offset + 1] !== 0x0b
    ) {
      throw this.reader.error('unsupported early return in a dispatcher');
    }
  }

  finishResult(opcode) {
    // The final section must return before reaching the synthetic trap.
    if (!this.closed || opcode !== 0x00 || this.code.at(-1)?.[0] !== 'return') {
      throw this.reader.error('invalid result dispatcher epilogue');
    }
    this.reader.expect(0x0b, 'unsupported instructions after dispatcher');
  }

  read(opcode, integer, result) {
    if (this.closed) {
      return false;
    }
    if (opcode === 0x0b) {
      this.close(result);
      return true;
    }
    if (opcode === 0x0f) {
      this.endReturn(result);
      return true;
    }
    if (opcode === 0x0c) {
      const depth = this.reader.uint();
      if (depth >= this.remaining) {
        throw this.reader.error('invalid forward dispatcher jump');
      }
      this.jump(label(this.section + depth + 1), this.reader);
      return true;
    }
    if (this.loop && opcode === 0x41) {
      const cursor = this.reader.fork();
      const target = this.backward(cursor, 0);
      if (target) {
        this.jump(target, cursor);
        return true;
      }
    }
    if (
      (comparisons.has(opcode) || opcode === 0x04 || opcode === 0x0d) &&
      this.compare(opcode, integer)
    ) {
      return true;
    }
    if ([0x02, 0x03, 0x04, 0x05, 0x0d, 0x0e].includes(opcode)) {
      throw this.reader.error(
        'unsupported structured instruction inside a dispatcher'
      );
    }
    return false;
  }
}
