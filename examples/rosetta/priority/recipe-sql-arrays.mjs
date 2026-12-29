import { codePoints, numericElements } from './recipe-sql-terms.mjs';
import { unsupported } from './recipe-sql-render.mjs';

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
  const derived = (expression) => ({
    numbers,
    expression,
    read: (_, index) => flow.bind(expression(index)),
  });
  if (numbers.length > 64) {
    if (numbers.every((n, i) => n === numbers[0] + i)) {
      return derived((i) => `(${i} + ${numbers[0]})`);
    }
    for (let size = 1; size <= 64; size++) {
      if (numbers.every((n, i) => n === numbers[i % size])) {
        const column = flow.column(numbers.slice(0, size));
        return derived((i) => flow.element(column, `(${i} % ${size})`));
      }
    }
    const run = numbers.findIndex((n) => n !== numbers[0]);
    if (run > 1 && numbers.every((n, i) => n === numbers[i - (i % run)])) {
      const column = flow.column(numbers.filter((_, i) => i % run === 0));
      return derived((i) => flow.element(column, `(${i} / ${run})`));
    }
  }
  const column = flow.column(numbers);
  return { numbers, read: (select) => select(column) };
}

// A repeated immutable word can share its code points across calls. Keep
// lengths and offsets in character units, including non-BMP input.
function repeatedWord(flow, terms) {
  const first = terms[0]?.[1];
  if (terms.length < 2 || !terms.every(([, word]) => word === first)) {
    return;
  }
  const chars = codePoints(first);
  const array = flow.column([0, ...chars, 0]);
  const alphabet = new Set(first);
  return {
    lengths: terms.map(() => chars.length),
    read: () => ({
      array,
      alphabet,
      offset: '1',
      length: String(chars.length),
    }),
  };
}

export function packedVectors(flow, terms, text) {
  // Reserve room for look-behind and look-ahead in guards.
  const same = flow.compact && text && repeatedWord(flow, terms);
  if (same) {
    return same;
  }
  const values = text ? [0] : [],
    lengths = [],
    offsets = [];
  for (const term of terms) {
    const entries = text ? codePoints(term[1]) : numericElements(term);
    if (!entries) {
      unsupported('projection argument');
    }
    lengths.push(entries.length);
    offsets.push(values.length);
    values.push(...entries);
  }
  if (text && values.length < 1024) {
    values.push(0);
  }
  if (!text) {
    values.push(
      ...Array(
        Math.min(Math.max(1, ...lengths), Math.max(0, 1024 - values.length))
      ).fill(0)
    );
  }
  const alphabet = text
    ? new Set(terms.flatMap(([, value]) => Array.from(value)))
    : undefined;
  if (text && lengths.every((n) => n === lengths[0])) {
    const array = flow.column(values);
    return {
      lengths,
      read: (_select, index) => ({
        array,
        alphabet,
        offset: `(1 + (${index} * ${lengths[0]}))`,
        length: String(lengths[0]),
      }),
    };
  }
  const array = flow.column(values),
    starts = flow.column(offsets),
    sizes = flow.column(lengths);
  return {
    lengths,
    read: (select) => ({
      array,
      offset: select(starts),
      length: select(sizes),
      mutable: !text,
      alphabet,
    }),
  };
}
