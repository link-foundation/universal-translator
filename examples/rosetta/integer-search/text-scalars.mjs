import { lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

// Each input cell represents one scalar, even on UTF-16 hosts. A marker
// outside Unicode keeps empty results distinct from embedded newlines.
export const endrow = 0x110000;
export const scalars = (text) => Array.from(text, (c) => c.codePointAt(0));
export const rows = (...texts) => texts.flatMap((s) => [...scalars(s), endrow]);

function input(text) {
  const values = scalars(text);
  if (values.some((n) => n >= 0xd800 && n <= 0xdfff)) {
    throw new Error('Unpaired surrogate');
  }
  return {
    size: values.length,
    js: (depth, index = 'pos') =>
      ['let packed = 0;', select(index, values)]
        .filter(Boolean)
        .join('\n')
        .replace(/^/gmu, '  '.repeat(depth)),
    py: (depth) =>
      indent(
        ['packed = 0', lookup('pos', values)].filter(Boolean).join('\n'),
        depth
      ),
  };
}

export function reverseText(text) {
  const { size, js, py } = input(text);
  return {
    pageid: 1182,
    revision: 420276,
    expected: rows(Array.from(text).reverse().join('')),
    js: `let pos = ${size};
while (pos > 0) {
  pos--;
${js(1)}
  console.log(packed);
}
console.log(${endrow});`,
    python: `count = 0
while count < ${size}:
    pos = ${size} - count
    pos = pos - 1
${py(1)}
    print(packed)
    count = count + 1
marker = ${endrow}
print(marker)`,
  };
}

export function removeEnds(text) {
  const { size, js, py } = input(text);
  const chars = Array.from(text);
  return {
    pageid: 7245,
    revision: 418259,
    expected: rows(
      chars.slice(1).join(''),
      chars.slice(0, -1).join(''),
      chars.slice(1, -1).join('')
    ),
    js: `for (let variant = 0; variant < 3; variant++) {
  let pos = 0;
  let stop = ${size};
  if (variant !== 1) {
    pos++;
  }
  if (variant !== 0) {
    stop--;
  }
  while (pos < stop) {
${js(2)}
    console.log(packed);
    pos++;
  }
  console.log(${endrow});
}`,
    python: `variant = 0
marker = ${endrow}
while variant < 3:
    pos = 0
    while pos < ${size}:
${py(2)}
        keep = 1
        if pos == 0:
            if variant != 1:
                keep = 0
        pos = pos + 1
        if pos == ${size}:
            if variant != 0:
                keep = 0
        if keep == 1:
            print(packed)
    print(marker)
    variant = variant + 1`,
  };
}

export function stripControls(text) {
  const { size, js, py } = input(text);
  const printable = Array.from(text).filter((c) => c >= ' ' && c !== '\x7f');
  return {
    pageid: 7239,
    revision: 419909,
    expected: rows(
      printable.join(''),
      printable.filter((c) => c <= '~').join('')
    ),
    js: `let ceiling = ${endrow};
for (let variant = 0; variant < 2; variant++) {
  for (let pos = 0; pos < ${size}; pos++) {
${js(2)}
    if (packed > 31) {
      if (packed !== 127) {
        if (packed < ceiling) {
          console.log(packed);
        }
      }
    }
  }
  console.log(${endrow});
  ceiling = 127;
}`,
    python: `extended = 2
marker = ${endrow}
while extended > 0:
    pos = 0
    while pos < ${size}:
${py(2)}
        if packed > 31:
            if packed < 127:
                print(packed)
            if packed > 127:
                if extended == 2:
                    print(packed)
        pos = pos + 1
    print(marker)
    extended = extended - 1`,
  };
}

// Trim the six ASCII whitespace characters (9..13 and 32).
export function stripWhitespace(text) {
  const { size, js, py } = input(text);
  return {
    pageid: 7235,
    revision: 416073,
    expected: rows(
      text.replace(/^[\t-\r ]+/u, ''),
      text.replace(/[\t-\r ]+$/u, ''),
      text.replace(/^[\t-\r ]+|[\t-\r ]+$/gu, '')
    ),
    js: `let first = ${size};
let stop = 0;
for (let scan = 0; scan < ${size}; scan++) {
${js(1, 'scan')}
  let keep = 1;
  if (packed === 32) {
    keep = 0;
  }
  if (packed > 8) {
    if (packed < 14) {
      keep = 0;
    }
  }
  if (keep === 1) {
    if (scan < first) {
      first = scan;
    }
    stop = scan + 1;
  }
}
for (let variant = 0; variant < 3; variant++) {
  let start = first;
  let limit = stop;
  if (variant === 0) {
    limit = ${size};
  }
  if (variant === 1) {
    start = 0;
  }
  let pos = start;
  while (pos < limit) {
${js(2)}
    console.log(packed);
    pos++;
  }
  console.log(${endrow});
}`,
    python: `marker = ${endrow}
variant = 0
while variant < 3:
    pos = 0
    start = 0
    stop = ${size}
    while pos < ${size}:
${py(2)}
        blank = 0
        if packed == 32:
            blank = 1
        if packed > 8:
            if packed < 14:
                blank = 1
        if blank == 1:
            if start == pos:
                start = start + 1
        if blank == 0:
            stop = pos + 1
        pos = pos + 1
    if start == ${size}:
        stop = 0
    if variant == 0:
        stop = ${size}
    if variant == 1:
        start = 0
    pos = start
    while pos < stop:
${py(2)}
        print(packed)
        pos = pos + 1
    print(marker)
    variant = variant + 1`,
  };
}

export function sortText(text) {
  const { size, js, py } = input(text);
  return {
    pageid: 13736,
    revision: 420671,
    expected: [...scalars(text).sort((a, b) => a - b), endrow],
    // Select the smallest remaining scalar and count its occurrences.
    js: `let lower = 0;
while (lower < ${endrow}) {
  let best = ${endrow};
  let copies = 0;
  for (let pos = 0; pos < ${size}; pos++) {
${js(2)}
    if (lower <= packed) {
      if (packed < best) {
        best = packed;
        copies = 0;
      }
      if (packed === best) {
        copies++;
      }
    }
  }
  while (copies > 0) {
    console.log(best);
    copies--;
  }
  lower = best + 1;
}
console.log(${endrow});`,
    // Find each element's stable rank, resolving ties by original index.
    python: `wanted = 0
while wanted < ${size}:
    idx = 0
    while idx < ${size}:
        pos = idx
${py(2)}
        pivot = packed
        rank = 0
        pos = 0
        while pos < ${size}:
${py(3)}
            if packed < pivot:
                rank = rank + 1
            if packed == pivot:
                if pos < idx:
                    rank = rank + 1
            pos = pos + 1
        if rank == wanted:
            print(pivot)
        idx = idx + 1
    wanted = wanted + 1
marker = ${endrow}
print(marker)`,
  };
}

export const textScalars = [
  reverseText('asdf'),
  removeEnds('🌍a界🌿'),
  stripControls('\0 🌍A\x7f~\x1f'),
  stripWhitespace('\t a b \n'),
  sortText('bA aAb'),
];
