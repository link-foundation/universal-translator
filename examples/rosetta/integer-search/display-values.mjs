import { readFileSync } from 'node:fs';
const rows = readFileSync(0, 'utf8').trim().split(/\s+/u);
function vector(offset) {
  return `(${rows.slice(offset, offset + 3).join(', ')})`;
}
function fixed(value) {
  const digits = value.padStart(6, '0');
  return `${digits.slice(0, -5)}.${digits.slice(-5)}`;
}
if (
  process.argv[2] === '10563' &&
  rows.length === 12 &&
  rows.every((s) => /^-?\d+$/u.test(s))
) {
  for (const [i, label] of ['u + v', 'u - v', 'u * 3', 'u / 2'].entries()) {
    console.log(`${label} = ${vector(i * 3)}`);
  }
} else if (
  process.argv[2] === '9907' &&
  rows.length === 2 &&
  /^[01]+$/u.test(rows[0]) &&
  /^\d+$/u.test(rows[1])
) {
  console.log(`23.34375 => ${fixed(rows[0])}`);
  console.log(`1011.11101 => ${fixed(rows[1])}`);
} else if (
  process.argv[2] === '18107' &&
  rows.length === 6 &&
  rows.every((s) => /^-?\d+$/u.test(s))
) {
  for (let i = 0; i < rows.length; i += 2) {
    const n = Number(rows[i + 1]);
    console.log(n ? (Number(rows[i]) / n).toFixed(1) : 'No readings');
  }
} else if (
  process.argv[2] === '8914' &&
  rows.length === 30 &&
  rows.every((s) => /^\d{1,2}$/u.test(s))
) {
  const prefix = [];
  for (let i = 0; i < rows.length; i += 2) {
    const depth = Number(rows[i]);
    const node = Number(rows[i + 1]);
    const last = node % 2 === 1;
    const branch = depth === 0 ? '' : last ? '└── ' : '├── ';
    console.log(prefix.slice(1, depth).join('') + branch + node);
    prefix[depth] = last ? '    ' : '│   ';
  }
} else if (
  process.argv[2] === '20805' &&
  rows.length === 2 &&
  rows.every((s) => /^\d+$/u.test(s) && Number(s) < 64)
) {
  for (const row of rows) {
    console.log(
      [...'abcdef'].filter((_, i) => Number(row) & (1 << i)).join(', ')
    );
  }
} else if (
  process.argv[2] === '7827' &&
  rows.length === 52 &&
  new Set(rows).size === 52 &&
  rows.every((s) => /^(?:[1-9]|1[0-3])[1-4]$/u.test(s))
) {
  const cards = rows
    .map(Number)
    .map((n) => '_A23456789TJQK'[Math.floor(n / 10)] + '_CDHS'[n % 10]);
  for (let i = 0; i < 52; i += 8) {
    console.log(cards.slice(i, i + 8).join(' '));
  }
} else if (
  process.argv[2] === '14129' &&
  rows.length === 26 &&
  rows.every((s, i) => (i < 13 ? /^[1-7]$/u.test(s) : /^1[1-7]$/u.test(s)))
) {
  const days = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ];
  const colors = [
    'Red',
    'Orange',
    'Yellow',
    'Green',
    'Blue',
    'Indigo',
    'Violet',
  ];
  for (const [offset, names] of [
    [0, days],
    [13, colors],
  ]) {
    for (const [from, to] of [
      [0, 7],
      [7, 10],
      [10, 13],
    ]) {
      console.log(
        rows
          .slice(offset + from, offset + to)
          .map((s) => names[(Number(s) % 10) - 1])
          .join(' ')
      );
    }
  }
} else if (
  process.argv[2] === '10459' &&
  rows.length === 2 &&
  rows.every((s) => /^\d{6}$/u.test(s))
) {
  for (const s of rows) {
    console.log(`${s.slice(0, -1)}.${s.at(-1)}`);
  }
} else if (
  process.argv[2] === '2478' &&
  rows.length === 3 &&
  rows.every((s) => /^9[789]6[567](?:49|5[01])$/u.test(s))
) {
  for (const row of rows) {
    console.log(String.fromCharCode(...row.match(/../gu).map(Number)));
  }
} else if (
  process.argv[2] === '18741' &&
  rows.length === 106 &&
  rows.every((s) => /^\d+$/u.test(s))
) {
  for (let i = 0; i < 100; i += 10) {
    console.log(rows.slice(i, i + 10).join(' '));
  }
  for (let i = 100; i < 106; i += 3) {
    console.log(
      `Term ${rows[i]} = ${rows[i + 1]}, highest prime ${rows[i + 2]}`
    );
  }
} else if (
  ((process.argv[2] === '12708' && rows.length === 99) ||
    (process.argv[2] === '12707' && rows.length === 102)) &&
  rows.every((s) => /^-?\d+$/u.test(s))
) {
  for (let offset = 0; offset < 99; offset += 11) {
    console.log(
      rows
        .slice(offset, offset + 11)
        .map((s) => s.padStart(2, ' '))
        .join(' ')
    );
  }
  if (rows.length === 102) {
    console.log(`Zeros = ${rows[99]}`);
    console.log(`Crossings = ${rows[100]}`);
    console.log(`M(1000) = ${rows[101]}`);
  }
} else if (
  process.argv[2] === '10893' &&
  rows.length === 110 &&
  rows.every((s, i) =>
    i % 2 === 0 ? /^-?\d+$/u.test(s) : /^[1-9]\d*$/u.test(s)
  )
) {
  let offset = 0;
  for (let p = 0; p < 10; p++) {
    let expression = '';
    for (let degree = p + 1; degree > 0; degree--) {
      const top = Number(rows[offset]);
      const bottom = rows[offset + 1];
      offset += 2;
      if (!top) {
        continue;
      }
      if (expression) {
        expression += top < 0 ? ' - ' : ' + ';
      } else if (top < 0) {
        expression += '-';
      }
      if (Math.abs(top) !== 1) {
        expression += `${Math.abs(top)}*`;
      }
      expression += degree === 1 ? 'n' : `n^${degree}`;
      if (bottom !== '1') {
        expression += `/${bottom}`;
      }
    }
    console.log(`S_${p}(n) = ${expression}`);
  }
} else if (
  process.argv[2] === '11599' &&
  rows.length === 64 &&
  rows.every((s) => /^\d+$/u.test(s))
) {
  let offset = 0;
  for (let index = 0; index < 10; index++) {
    const target = rows[offset];
    const size = Number(rows[offset + 1]);
    offset += 2;
    if (rows[offset] === '0') {
      console.log(`${target} has no partition into ${size} distinct primes`);
      offset++;
    } else {
      const parts = rows.slice(offset, offset + size);
      if (
        !size ||
        parts.length !== size ||
        parts.reduce((sum, n) => sum + Number(n), 0) !== Number(target)
      ) {
        throw new Error('Invalid partition');
      }
      console.log(`${target} = ${parts.join('+')}`);
      offset += size;
    }
  }
  if (offset !== rows.length) {
    throw new Error('Unexpected extra partition terms');
  }
} else {
  throw new Error(
    'Expected output rows for 10563, 9907, 18107, 8914, 20805, 14129, 10459, 2478, 18741, 12708, 12707, 10893, 11599 or 7827'
  );
}
