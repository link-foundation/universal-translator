import { codePoints, numericElements } from './recipe-sql-terms.mjs';
import { unsupported } from './recipe-sql-render.mjs';

// Pack small nonnegative values into exact integers. The divisor table
// selects digits by the absolute index even across 64-cell chunk boundaries.
function packDigits(flow, values) {
  if (values.length <= 128 || values.some((v) => Number(v) < 0)) {
    return;
  }
  const base = Math.max(2, Math.max(...values) + 1);
  const powers = [1];
  while (
    powers.length < 16 &&
    Number.isSafeInteger(powers.at(-1) * base * base)
  ) {
    powers.push(powers.at(-1) * base);
  }
  if (powers.length < 2) {
    return;
  }
  const digits = powers.length;
  const divisors = flow.column(powers);
  const cells = [];
  for (let i = 0; i < values.length; i += digits) {
    cells.push(
      values
        .slice(i, i + digits)
        .reduce((cell, value, j) => cell + Number(value) * powers[j], 0)
    );
  }
  return {
    cells,
    digits,
    read(input, cursor, offset) {
      const cell = flow.element(input, `((${cursor} / ${digits}) - ${offset})`);
      const divisor = flow.element(divisors, `(${cursor} % ${digits})`);
      return `((${cell} / ${divisor}) % ${base})`;
    },
  };
}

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
  const packed = flow.dense && packDigits(flow, values);
  const { cells = values, digits = 1 } = packed || {};
  const cursor = flow.bind('0');
  let input;
  for (let offset = 0; offset < cells.length; offset += 64) {
    const chunk = cells.slice(offset, offset + 64);
    const value = `json_array(${chunk.join(', ')})`;
    if (offset === 0) {
      input = flow.bind(value);
    } else {
      flow.emit({ key: input, value });
    }
    const start = flow.steps.length;
    const branch = flow.emit({
      test: `(${cursor} < ${Math.min(values.length, (offset + chunk.length) * digits)})`,
    });
    const index = `(${cursor} - ${offset})`;
    flow.arrayWrite(
      target,
      cursor,
      packed ? packed.read(input, cursor, offset) : flow.element(input, index)
    );
    flow.emit({ key: cursor, value: `(${cursor} + 1)` });
    // An explicit back edge represents a while loop. A counting loop
    // would declare a new counter for each chunk.
    flow.emit({ next: start });
    branch.next = flow.steps.length;
  }
  if (packed) {
    // Release the scratch chunk before carrying state through the caller.
    flow.emit({ key: input, value: 'json_array(0)' });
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
  if (flow.dense && numbers.every((n) => n === numbers[0])) {
    return derived(() => String(numbers[0]));
  }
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

function slices(terms, text, share) {
  const values = text ? [0] : [],
    lengths = [],
    offsets = [];
  // Reuse a slice only when the caller proves all uses are read-only.
  // Keep each call's own offset and extent, including empty rows.
  const positions = new Map();
  for (const term of terms) {
    const entries = text ? codePoints(term[1]) : numericElements(term);
    if (!entries) {
      unsupported('projection argument');
    }
    lengths.push(entries.length);
    const key = share && JSON.stringify(entries);
    if (share && positions.has(key)) {
      offsets.push(positions.get(key));
    } else {
      if (share) {
        positions.set(key, values.length);
      }
      offsets.push(values.length);
      values.push(...entries);
    }
  }
  return { values, lengths, offsets };
}

export function packedVectors(flow, terms, text, share = false) {
  // Reserve room for look-behind and look-ahead in guards.
  const same = flow.compact && text && repeatedWord(flow, terms);
  if (same) {
    return same;
  }
  const { values, lengths, offsets } = slices(terms, text, share);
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
  const input = vectorSlices(flow, values, offsets, lengths, alphabet);
  if (!text) {
    input.rows = terms.map(numericElements);
  }
  return input;
}

export function vectorSlices(flow, values, offsets, lengths, alphabet) {
  // Several individually bounded inputs may overflow one concatenated
  // vector. Keep the digits packed and decode at each read. These slices
  // cannot accept json_set writes. Their offsets still count logical cells.
  const packed =
    values.length > 1024 &&
    values.length <= 16 * 1024 &&
    lengths.every((n) => n <= 1024) &&
    values.every((v) => /^\d+$/u.test(v)) &&
    packDigits(flow, values);
  const array = flow.column(packed ? packed.cells : values),
    starts = flow.column(offsets),
    sizes = flow.column(lengths);
  return {
    lengths,
    read: (select) => ({
      array,
      offset: select(starts),
      length: select(sizes),
      mutable: !alphabet && !packed,
      packed,
      alphabet,
    }),
  };
}

export function resetArray(flow, item, term) {
  const key = flow.tables.get(item);
  if (key === null) {
    const { length, fill } = item.value[1];
    const value = flow.share
      ? `printf('[%s]', rtrim(replace(hex(zeroblob(${term(length)})), '00', printf('%d,', ${term(fill)})), ','))`
      : term(item.value);
    return { array: flow.bind(value) };
  }
  const length = flow.bind(term(item.value[1].length));
  const counter = flow.bind('0');
  const start = flow.steps.length;
  const branch = flow.emit({ test: `(${counter} < ${length})` });
  flow.emit({
    key,
    value: `json_set(${key}, printf('$[%d]', ${counter}), ${term(item.value[1].fill)})`,
  });
  flow.emit({ key: counter, value: `(${counter} + 1)`, next: start });
  branch.next = flow.steps.length;
  return { array: key, length };
}
