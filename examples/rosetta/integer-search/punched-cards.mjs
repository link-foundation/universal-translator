import { chunks, lookup } from './packed.mjs';
import { indent } from './primes.mjs';
import { endrow, input, rows, scalars } from './text-rows.mjs';

const source = 'console.log("Hello World")';
const words = chunks(scalars(source), 4, 128);

// Hollerith row labels C, B, A stand for 12, 11, 0 respectively.
const codes = {
  c: 'CA3',
  o: 'CB6',
  n: 'CB5',
  s: 'BA2',
  l: 'CB3',
  e: 'CA5',
  g: 'CA7',
  H: 'C8',
  W: 'A6',
  r: 'CB9',
  d: 'CA4',
  '.': 'C38',
  '(': 'C58',
  ')': 'B58',
  '"': '78',
  ' ': '',
};
const template = Array.from('CBA123456789', (row) =>
  Array.from(source.padEnd(80), (ch) =>
    codes[ch].includes(row) ? '#' : '.'
  ).join('')
);

export const punchedCards = {
  pageid: 21760,
  revision: 417564,
  expected: rows(...template),
  // Derive the zone and digit of each letter separately.
  js: `function punch(ch, row) {
  let zone = 0;
  let digit = 0;
  let extra = 0;
  if (ch > 64) {
    if (ch > 96) {
      ch -= 32;
      extra = 10;
      if (ch > 73) {
        extra = 12;
      }
      if (ch > 82) {
        extra = 11;
      }
    }
    zone = 12;
    digit = ch - 64;
    if (ch > 73) {
      zone = 11;
      digit -= 9;
    }
    if (ch > 82) {
      zone = 10;
      digit -= 8;
    }
  }
  if (ch === 46) {
    zone = 12;
    digit = 3;
    extra = 8;
  }
  if (ch === 40) {
    zone = 12;
    digit = 5;
    extra = 8;
  }
  if (ch === 41) {
    zone = 11;
    digit = 5;
    extra = 8;
  }
  if (ch === 34) {
    digit = 7;
    extra = 8;
  }
  if (row === zone) {
    return 35;
  }
  if (row === digit) {
    return 35;
  }
  if (row === extra) {
    return 35;
  }
  return 46;
}
for (let line = 0; line < 12; line++) {
  let row = line - 2;
  if (line < 3) {
    row = 12 - line;
  }
  for (let pos = 0; pos < 80; pos++) {
    let ch = 32;
    if (pos < ${source.length}) {
${input(source).js(3)}
      ch = packed;
    }
    console.log(punch(ch, row));
  }
  console.log(${endrow});
}`,
  // Masks from the top of the card down. Punctuation uses row 8 (1024).
  python: `line = 1
while line < 4096:
    pos = 0
    packed = 0
    while pos < 80:
        code = 0
        if pos < ${source.length}:
            left = pos % 4
            if left == 0:
                slot = pos // 4
${indent(lookup('slot', words), 4)}
            ch = packed % 128
            packed = packed // 128
            if ch == 46:
                code = 1057
            if ch == 40:
                code = 1153
            if ch == 41:
                code = 1154
            if ch == 34:
                code = 1536
            if ch > 64:
                index = ch % 32
                index = index - 1
                group = index // 9
                bit = index % 9
                if group == 2:
                    bit = bit + 1
                code = 8
                while bit > 0:
                    code = code * 2
                    bit = bit - 1
                if group == 0:
                    code = code + 1
                    if ch > 96:
                        code = code + 4
                if group == 1:
                    code = code + 2
                    if ch > 96:
                        code = code + 1
                if group == 2:
                    code = code + 4
                    if ch > 96:
                        code = code + 2
        mark = code // line
        mark = mark % 2
        symbol = 46
        if mark == 1:
            symbol = 35
        print(symbol)
        pos = pos + 1
    symbol = ${endrow}
    print(symbol)
    line = line * 2`,
};
