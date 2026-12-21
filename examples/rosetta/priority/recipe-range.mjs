// Both ECMAScript and PHP support these brace-style loops.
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
