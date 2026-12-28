// The SQL reader accepts 64 integers per literal and 1024 per mutable
// vector. Reuse two columns across chunks to stay within the flow budget.
export function largeArray(flow, values, filledArray, compact) {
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
  // Keep the full allocation and its bounds check. Trailing padding
  // already has its final value after zero initialization.
  if (compact) {
    const last = values.findLastIndex((v) => Number(v) !== 0);
    values = values.slice(0, last + 1);
  }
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

// A batch can enumerate the Cartesian product of two columns. Retain
// each run or cycle once and derive the position from the input cursor.
export function packedNumbers(flow, numbers) {
  if (numbers.length > 64) {
    if (numbers.every((n, i) => n === numbers[0] + i)) {
      return {
        numbers,
        read: (_, i) => flow.bind(`(${i} + ${numbers[0]})`),
      };
    }
    for (let size = 1; size <= 64; size++) {
      if (numbers.every((n, i) => n === numbers[i % size])) {
        const column = flow.column(numbers.slice(0, size));
        return {
          numbers,
          read: (_, i) => flow.bind(flow.element(column, `(${i} % ${size})`)),
        };
      }
    }
    const run = numbers.findIndex((n) => n !== numbers[0]);
    if (run > 1 && numbers.every((n, i) => n === numbers[i - (i % run)])) {
      const column = flow.column(numbers.filter((_, i) => i % run === 0));
      return {
        numbers,
        read: (_, i) => flow.bind(flow.element(column, `(${i} / ${run})`)),
      };
    }
  }
  const column = flow.column(numbers);
  return { numbers, read: (select) => select(column) };
}
