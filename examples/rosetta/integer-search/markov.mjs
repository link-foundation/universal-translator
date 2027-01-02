import { lookup, pack, select } from './packed.mjs';
import { indent } from './primes.mjs';
import { endrow, rows, scalars } from './text-rows.mjs';

const words = 'now he is gone she said he is gone for good'.split(' ');
const vocabulary = [...new Set(words)];
const ids = words.map((word) => vocabulary.indexOf(word));
const corpus = pack(ids.slice().reverse(), 8);
const spellings = vocabulary.map((word) => pack(scalars(word), 128));

// A prefix is stored by its offset into the corpus, independent of width.
// Overlapping and repeated occurrences count separately.
export const generateByOffsets = `function token(pos) {
  let data = ${corpus};
  for (let i = 10; i > pos; i--) {
    data = Math.trunc(data / 8);
  }
  return data % 8;
}
function matches(a, b, width) {
  for (let i = 0; i < width; i++) {
    if (token(a + i) !== token(b + i)) {
      return 0;
    }
  }
  return 1;
}
function writeWord(id) {
  let packed = 0;
${select('id', spellings).replace(/^/gmu, '  ')}
  while (packed > 0) {
    console.log(packed % 128);
    packed = Math.trunc(packed / 128);
  }
}
function generate(width, limit) {
  let choices = 11 - width;
  let seed = (2 * 48271) % 32749;
  let start = seed % choices;
  for (let count = 0; count < limit; count++) {
    let pos = start + count;
    if (count >= width) {
      let size = 0;
      for (let k = 0; k < choices; k++) {
        size += matches(start, k, width);
      }
      if (size === 0) {
        return 0;
      }
      seed = (seed * 48271) % 32749;
      let rank = seed % size;
      let pick = 0;
      while (rank >= 0) {
        rank -= matches(start, pick, width);
        pick++;
      }
      start = pick;
      pos = start + width - 1;
    }
    if (count > 0) {
      console.log(32);
    }
    writeWord(token(pos));
  }
  return 1;
}
for (let width = 1; width <= 5; width++) {
  let limit = 14;
  if (width === 2) {
    limit = 8;
  }
  generate(width, limit);
  console.log(${endrow});
}`;

// The divisor place addresses the last emitted word in the packed corpus.
// A width-word window ending there is the quotient modulo base. Count
// every matching occurrence with a successor, then select the drawn rank
// in corpus order. Divisor 1 has no successor and is excluded from scans.
const generateByWindows = `const data = ${corpus};
let base = 1;
let first = ${8 ** (words.length - 1)};
for (let width = 1; width <= 5; width++) {
  base *= 8;
  let limit = 14;
  if (width === 2) {
    limit = 8;
  }
  let choices = ${words.length} - width;
  let seed = (2 * 48271) % 32749;
  let start = seed % choices;
  let place = ${8 ** (words.length - 1)};
  while (start > 0) {
    place = Math.trunc(place / 8);
    start--;
  }
  let count = 0;
  while (count < limit) {
    if (count < width) {
      if (count > 0) {
        place = Math.trunc(place / 8);
      }
    } else {
      let key = Math.trunc(data / place) % base;
      let size = 0;
      let scan = first;
      while (scan > 1) {
        if (Math.trunc(data / scan) % base === key) {
          size++;
        }
        scan = Math.trunc(scan / 8);
      }
      if (size === 0) {
        count = limit;
      } else {
        seed = (seed * 48271) % 32749;
        let rank = (seed % size) + 1;
        scan = first;
        while (rank > 0) {
          if (Math.trunc(data / scan) % base === key) {
            rank--;
          }
          scan = Math.trunc(scan / 8);
        }
        place = scan;
      }
    }
    if (count < limit) {
      if (count > 0) {
        console.log(32);
      }
      let id = Math.trunc(data / place) % 8;
      let packed = 0;
${select('id', spellings).replace(/^/gmu, '      ')}
      while (packed > 0) {
        console.log(packed % 128);
        packed = Math.trunc(packed / 128);
      }
      count++;
    }
  }
  console.log(${endrow});
  first = Math.trunc(first / 8);
}`;

export const markov = {
  pageid: 11308,
  revision: 415928,
  expected: rows(
    'she said he is gone she said he is gone for good',
    'gone she said he is gone she said',
    'she said he is gone she said he is gone she said he is',
    'he is gone for good',
    'now he is gone she said he is gone for good'
  ),
  js: generateByWindows,
  // Successive width-word windows are base-8 residues. Accumulate a
  // bitset of matching positions from the end of the corpus.
  python: `width = 1
base = 1
while width <= 5:
    suffix = base
    base = base * 8
    limit = 14
    if width == 2:
        limit = 8
    choices = 11 - width
    seed = 2
    seed = seed * 48271
    seed = seed % 32749
    start = seed % choices
    count = 0
    data = ${corpus}
    key = 0
    while count < limit:
        pos = start + count
        if width <= count:
            scan = data // 8
            flags = 0
            size = 0
            left = choices
            while left > 0:
                flags = flags * 2
                window = scan % base
                if window == key:
                    flags = flags + 1
                    size = size + 1
                scan = scan // 8
                left = left - 1
            if size == 0:
                count = limit
            if size > 0:
                seed = seed * 48271
                seed = seed % 32749
                rank = seed % size
                pos = width
                while 0 <= rank:
                    hit = flags % 2
                    rank = rank - hit
                    flags = flags // 2
                    pos = pos + 1
                pos = pos - 1
        if count < limit:
            if count > 0:
                symbol = 32
                print(symbol)
            scan = data
            while pos < 10:
                scan = scan // 8
                pos = pos + 1
            word = scan % 8
            key = key % suffix
            key = key * 8
            key = key + word
            packed = 0
${indent(lookup('word', spellings), 3)}
            while packed > 0:
                symbol = packed % 128
                print(symbol)
                packed = packed // 128
            count = count + 1
    symbol = ${endrow}
    print(symbol)
    width = width + 1`,
};
