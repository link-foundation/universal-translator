// Lay out the numeric streams as rows, ASCII cells or products.
import { readFileSync } from 'node:fs';

const page = Number(process.argv[2]);
const cells = readFileSync(0, 'utf8').trim().split(/\r?\n/u);
const pattern = page === 18894 ? /^-?\d+$/u : /^\d+$/u;
if (
  cells.length !==
    {
      1058: 496,
      1239: 21,
      14341: 3,
      2957: 78,
      6475: 347,
      8788: 120,
      10001: 90,
      10002: 31,
      12963: 72,
      13882: 172,
      13989: 132,
      14046: 8,
      14083: 560,
      18894: 14,
    }[page] ||
  !cells.every((cell) => pattern.test(cell))
) {
  throw new Error('Expected a complete stream of decimal integers');
}

if (page === 1058) {
  if (cells.some((cell) => cell !== '32' && cell !== '42')) {
    throw new Error('Expected only spaces and stars');
  }
  while (cells.length) {
    console.log(
      String.fromCharCode(...cells.splice(0, 31).map(Number)).trimEnd()
    );
  }
} else if (page === 1239) {
  for (let row = 1; row <= 6; row++) {
    console.log(
      '  '.repeat(6 - row) +
        cells
          .splice(0, row)
          .map((cell) => cell.padStart(3))
          .join(' ')
    );
  }
} else if (page === 14341) {
  for (const cell of cells) {
    const digits = Number(cell).toString(16);
    if (!/^\d+$/u.test(digits)) {
      throw new Error('Invalid packed decimal');
    }
    console.log(`0x${digits}`);
  }
} else if (page === 2957) {
  for (let row = 1; row <= 12; row++) {
    const values = cells.splice(0, 13 - row).map((cell) => cell.padStart(3));
    console.log('    '.repeat(row - 1) + values.join(' '));
  }
} else if (page === 6475) {
  for (let row = 1; row <= 101; row++) {
    const end = cells.indexOf('0');
    if (end < 1) {
      throw new Error('Missing factors or row separator');
    }
    const factors = cells.splice(0, end);
    cells.shift();
    console.log(`${row === 101 ? 2144 : row} = ${factors.join(' × ')}`);
  }
  if (cells.length) {
    throw new Error('Extra factors after the last row');
  }
} else if (page === 8788) {
  for (const height of [5, 14]) {
    const start = (height * (height - 1)) / 2;
    const widths = cells
      .slice(start, start + height)
      .map((value) => value.length);
    for (let n = 1; n <= height; n++) {
      console.log(
        cells
          .splice(0, n)
          .map((cell, i) => cell.padStart(widths[i]))
          .join(' ')
      );
    }
    if (cells.length) {
      console.log();
    }
  }
} else if (page === 10001) {
  for (const label of [
    'Population counts of powers of 3',
    'Evil numbers',
    'Odious numbers',
  ]) {
    console.log(`${label}: ${cells.splice(0, 30).join(' ')}`);
  }
} else if (page === 10002) {
  console.log(cells.splice(0, 25).join(' '));
  console.log(cells.join(' '));
} else if (page === 13989) {
  while (cells.length) {
    const matches = [];
    for (let pair = 0; pair < 6; pair++) {
      matches.push(cells.splice(0, 2).join('-'));
    }
    console.log(matches.join(' '));
  }
} else if (page === 18894) {
  for (const width of [1, 2, 3, 3, 5]) {
    const point = cells.splice(0, width).map((cell) => Number(cell) / 1000);
    console.log(`(${point.join(', ')})`);
  }
} else if (page === 14083) {
  if (cells.some((cell) => cell !== '0' && cell !== '1')) {
    throw new Error('Expected bits');
  }
  for (const width of [4, 4, 4, 4, 66, 66, 66, 66]) {
    const pairs = cells.splice(0, width * 2);
    console.log(pairs.filter((_, i) => i % 2 === 0).join(''));
    console.log(pairs.filter((_, i) => i % 2 === 1).join(''));
  }
} else if (page === 14046) {
  for (const cell of cells) {
    if (cell !== '0' && cell !== '1') {
      throw new Error('Expected a boolean digit');
    }
    console.log(cell === '1');
  }
} else if (page === 13882) {
  for (const fraction of ['1/149', '1/6', '7/2', '8/4', '22/7']) {
    const whole = cells.shift();
    const end = cells.indexOf('10');
    if (
      whole === undefined ||
      end < 0 ||
      !cells.slice(0, end).every((digit) => digit.length === 1)
    ) {
      throw new Error('Expected decimal digits followed by a separator');
    }
    const digits = cells.splice(0, end).join('');
    cells.shift();
    const period = Number(cells.shift());
    if (!Number.isInteger(period) || period > digits.length) {
      throw new Error('Invalid period length');
    }
    const decimal = digits ? `.${digits}` : '';
    console.log(`${fraction} = ${whole}${decimal} (period ${period})`);
  }
  if (cells.length) {
    throw new Error('Extra digits after the last division');
  }
} else {
  console.log(cells.splice(0, 66).join(' '));
  for (const root of cells) {
    console.log(root.replace(/\B(?=(?:\d{3})+$)/gu, ','));
  }
}
