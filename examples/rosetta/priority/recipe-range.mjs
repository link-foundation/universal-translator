// ECMAScript, PHP and Perl support these brace-style loops.
export function range(a, value, keyword) {
  const id = value(a.variable);
  const step = a.step ? value(a.step) : '1';
  // Variable strides here are positive sieve increments.
  const op = step.startsWith('-') ? '>' : '<';
  if (a.last && (a.last[0] !== 'subtract' || value(a.last[1].right) !== '1')) {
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
