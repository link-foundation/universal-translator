// The SQL reader accepts 64 integers per literal and 1024 per mutable
// vector. Reuse two columns across chunks to stay within the flow budget.
export function largeArray(flow, values, filledArray) {
  if (
    values.length > 1024 ||
    !values.every((v) => /^-?\d+$/u.test(v) && Number.isSafeInteger(Number(v)))
  ) {
    throw new Error('Unsupported SQL recipe: large array');
  }
  if (values.every((v) => v === values[0])) {
    return flow.bind(filledArray(values.length, values[0]));
  }
  const target = flow.bind(filledArray(values.length, 0));
  const cursor = flow.bind('0');
  let input;
  for (let offset = 0; offset < values.length; offset += 64) {
    const chunk = values.slice(offset, offset + 64);
    const value = `json_array(${chunk.join(', ')})`;
    if (offset === 0) {
      input = flow.bind(value);
    } else {
      flow.emit({ key: input, value });
    }
    const start = flow.steps.length;
    const branch = flow.emit({
      test: `(${cursor} < ${offset + chunk.length})`,
    });
    const index = `(${cursor} - ${offset})`;
    flow.arrayWrite(target, cursor, flow.element(input, index));
    flow.emit({ key: cursor, value: `(${cursor} + 1)` });
    // An explicit back edge represents a while loop. A counting loop
    // would declare a new counter for each chunk.
    flow.emit({ next: start });
    branch.next = flow.steps.length;
  }
  return target;
}
