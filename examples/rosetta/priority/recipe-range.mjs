// ECMAScript, PHP and Perl support these brace-style loops.
export function range(a, value, keyword) {
  const id = value(a.variable);
  const step = a.step ? value(a.step) : '1';
  // Variable strides here are positive sieve increments.
  const op = step.startsWith('-') ? '>' : '<';
  if (
    a.last &&
    (a.last[0] !== 'subtract' ||
      a.last[1].right[0] !== 'number' ||
      a.last[1].right[1] !== '1')
  ) {
    throw new Error('Unexpected inclusive range');
  }
  const end = a.end ?? a.last[1].left;
  const update =
    step === '1' ? `${id}++` : step === '-1' ? `${id}--` : `${id} += ${step}`;
  return `for (${keyword}${id} = ${value(a.start)}; ${id} ${op} ${value(end)}; ${update})`;
}

export function braceLines(program, v, heading, statement, prologue) {
  const lines = [];
  let depth = 0;
  function close(target) {
    if (depth < target) {
      throw new Error('Invalid indentation');
    }
    while (depth > target) {
      depth--;
      lines.push(`${'  '.repeat(depth)}}`);
    }
  }
  for (const [indent, key, a] of program) {
    close(indent);
    const header = heading(key, a, v);
    lines.push(
      '  '.repeat(depth) + (header ? `${header} {` : `${statement(key, a, v)};`)
    );
    if (header) {
      depth++;
      const setup = prologue?.(key, a, v);
      if (setup) {
        lines.push('  '.repeat(depth) + setup);
      }
    }
  }
  close(0);
  return lines;
}

// Ruby and Julia both delimit blocks with end. Use explicit while loops
// when a stepped range cannot be represented by a literal range.
export function endLines(rows, v, heading, statement) {
  const lines = [];
  const loops = [];
  let depth = 0;
  function close(target) {
    if (depth < target) {
      throw new Error('Invalid indentation');
    }
    while (depth > target) {
      if (loops.at(-1)?.depth === depth) {
        const { update } = loops.pop();
        if (update) {
          lines.push('  '.repeat(depth) + update);
        }
      }
      depth--;
      lines.push(`${'  '.repeat(depth)}end`);
    }
  }
  for (const [indent, key, a] of rows) {
    close(indent + (key === 'else' ? 1 : 0));
    if (
      key === 'for-stepped' &&
      [a.start, a.end, a.step].some(([k]) => k !== 'number')
    ) {
      // Python range evaluates the bounds and stride once.
      const id = v(a.variable);
      const stride = v(a.step);
      const prefix = '  '.repeat(indent);
      const serial = lines.length;
      const limit = `limit${serial}`;
      const delta = `stride${serial}`;
      const test =
        a.step[0] === 'number'
          ? `${id} ${stride.startsWith('-') ? '>' : '<'} ${limit}`
          : `(${delta} > 0 && ${id} < ${limit}) || (${delta} < 0 && ${id} > ${limit})`;
      lines.push(
        `${prefix}${id} = ${v(a.start)}`,
        `${prefix}${limit} = ${v(a.end)}`,
        `${prefix}${delta} = ${stride}`,
        `${prefix}while ${test}`
      );
      depth++;
      loops.push({ depth, update: `${id} = ${id} + ${delta}` });
      continue;
    }
    // A continue jumps past the synthesized increment at the bottom of a
    // while loop. Inner native loops already handle their own increments.
    if (key === 'continue-loop' && loops.at(-1)?.update) {
      lines.push('  '.repeat(indent) + loops.at(-1).update);
    }
    const header = heading(key, a, v);
    lines.push('  '.repeat(indent) + (header ?? statement(key, a, v)));
    if (header) {
      depth = indent + 1;
      if (key === 'for' || key === 'for-stepped' || key === 'while') {
        loops.push({ depth });
      }
    }
  }
  close(0);
  return lines;
}

// Reconstruct nested blocks before emitting machine control flow.
export function recipeTree(rows) {
  const root = [];
  const stack = [root];
  for (const [level, kind, fields] of rows) {
    if (!stack[level]) {
      throw new Error('Invalid recipe block depth');
    }
    stack.length = level + 1;
    const body = [];
    stack[level].push({ kind, ...fields, body });
    stack[level + 1] = body;
  }
  return root;
}
