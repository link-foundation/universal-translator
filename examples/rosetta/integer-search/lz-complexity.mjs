import { lookup, pack, select } from './packed.mjs';

const binary = [
  '111011111001111011111001',
  '101001010010111110',
  '1001111011000010',
  '1010101010',
  '1010101010101010',
  '1001111011000010000010',
  '100111101100001000001010',
  '0001101001000101',
  '1111111',
  '0001',
  '010',
  '1',
  '',
  '01011010001101110010',
];
// Length in the bottom six bits. Nonbinary rows use the first
// occurrence of a letter in its repeating block as the symbol ID.
const sequences = [
  'AZSEDRFTGYGUJIJOKB',
  'ABC'.repeat(6),
  ...binary,
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  'HELLO WORLD! '.repeat(4).trimEnd(),
];
const table = sequences.map(
  (s, i) => s.length + (i >= 2 && i < 16 ? 64 * pack([...s].map(Number), 2) : 0)
);

export const lzComplexity = {
  pageid: 21477,
  revision: 420847,
  expected: [16, 4, 6, 5, 6, 3, 3, 7, 8, 6, 2, 2, 3, 1, 0, 7, 26, 11],
  js: `for (let sample = 0; sample < 18; sample++) {
  let packed = 18;
  ${select('sample', table).split('\n').slice(6).join('\n').replaceAll('\n', '\n  ')}
  let size = packed % 64;
  const bits = Math.trunc(packed / 64);
  let start = 0;
  let phases = 0;
  while (start < size) {
    let longest = 0;
    for (let source = 0; source < start; source++) {
      let matched = 0;
      let active = 1;
      while (active > 0) {
        active = 0;
        if (start + matched < size) {
          let first = 0;
          let pos = source + matched;
          for (let turn = 0; turn < 2; turn++) {
            let letter = pos;
            if (sample === 0) {
              if (pos === 10) {
                letter = 8;
              }
              if (pos === 14) {
                letter = 12;
              }
            }
            if (sample === 1) {
              letter = pos % 3;
            }
            if (bits > 0) {
                let digits = bits;
                while (pos > 0) {
                  digits = Math.trunc(digits / 2);
                  pos--;
                }
                letter = digits % 2;
            }
            if (sample === 17) {
              letter = pos % 13;
              if (letter === 3) {
                letter = 2;
              }
              if (letter === 7) {
                letter = 4;
              }
              if (letter === 9) {
                letter = 2;
              }
              if (letter === 12) {
                letter = 5;
              }
            }
            if (turn === 1) {
              if (letter === first) {
                matched++;
                active = 1;
              }
            }
            first = letter;
            pos = start + matched;
          }
        }
      }
      if (matched > longest) {
        longest = matched;
      }
    }
    start += longest + 1;
    phases++;
  }
  console.log(phases);
}`,
  python: `sample = 0
while sample < 18:
    packed = 18
    ${lookup('sample', table).split('\n').slice(4).join('\n').replaceAll('\n', '\n    ')}
    size = packed % 64
    size = size - 1
    bits = packed // 64
    start = 0
    phrases = 0
    while start <= size:
        longest = 0
        length = 0
        source = 0
        while source < start:
            position = source + length
            previous = 0
            symbol = 0
            turn = 0
            while turn < 2:
                previous = symbol
                symbol = position
                if sample == 0:
                    if position == 10:
                        symbol = 8
                    if position == 14:
                        symbol = 12
                if sample == 1:
                    symbol = position % 3
                if bits > 0:
                    digits = bits
                    while position > 0:
                        digits = digits // 2
                        position = position - 1
                    symbol = digits % 2
                if sample == 17:
                    symbol = position % 13
                    if symbol == 3:
                        symbol = 2
                    if symbol == 7:
                        symbol = 4
                    if symbol == 9:
                        symbol = 2
                    if symbol == 12:
                        symbol = 5
                position = start + length
                turn = turn + 1
            if symbol == previous:
                if position == size:
                    source = start
                length = length + 1
                if length > longest:
                    longest = length
            if symbol != previous:
                source = source + 1
                length = 0
        start = start + longest
        start = start + 1
        phrases = phrases + 1
    print(phrases)
    sample = sample + 1`,
};
