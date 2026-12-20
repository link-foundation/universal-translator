import { endrow, input, rows } from './text-rows.mjs';
import { indent } from './primes.mjs';

// Labels 0, 1, 2 mean nonletter, consonant and vowel. Classification is
// explicitly English ASCII. Other scalars survive the removal operation.
const classify = `let folded = packed;
if (folded > 64) {
  if (folded < 91) {
    folded += 32;
  }
}
let kind = 0;
if (folded > 96) {
  if (folded < 123) {
    kind = 1;
  }
}
${[97, 101, 105, 111, 117]
  .map(
    (n) => `if (folded === ${n}) {
  kind = 2;
}`
  )
  .join('\n')}`;

// Both ASCII cases have the same low five bits.
const classifyPython = `letter = 0
if packed > 64:
    if packed < 91:
        letter = 1
if packed > 96:
    if packed < 123:
        letter = 1
vowel = 0
if letter == 1:
    ordinal = packed % 32
    if ordinal == 1:
        vowel = 1
    if ordinal == 5:
        vowel = 1
    if ordinal == 9:
        vowel = 1
    if ordinal == 15:
        vowel = 1
    if ordinal == 21:
        vowel = 1`;

export function countLetters(text) {
  const { size, js, py } = input(text);
  return {
    pageid: 13743,
    revision: 420651,
    expected: [
      text.match(/[aeiou]/giu)?.length ?? 0,
      text.match(/[b-df-hj-np-tv-zB-DF-HJ-NP-TV-Z]/gu)?.length ?? 0,
    ],
    js: `let vowels = 0;
let consonants = 0;
for (let pos = 0; pos < ${size}; pos++) {
${js(1)}
${classify.replace(/^/gmu, '  ')}
  if (kind === 1) {
    consonants++;
  }
  if (kind === 2) {
    vowels++;
  }
}
console.log(vowels);
console.log(consonants);`,
    python: `total = 0
vowels = 0
pos = 0
while pos < ${size}:
${py(1)}
${indent(classifyPython)}
    total = total + letter
    vowels = vowels + vowel
    pos = pos + 1
others = total - vowels
print(vowels)
print(others)`,
  };
}

export function removeVowels(text) {
  const { size, js, py } = input(text);
  return {
    pageid: 12981,
    revision: 420668,
    expected: rows(text.replace(/[aeiou]/giu, '')),
    js: `for (let pos = 0; pos < ${size}; pos++) {
${js(1)}
${classify.replace(/^/gmu, '  ')}
  if (kind !== 2) {
    console.log(packed);
  }
}
console.log(${endrow});`,
    python: `pos = 0
while pos < ${size}:
${py(1)}
${indent(classifyPython)}
    if vowel == 0:
        print(packed)
    pos = pos + 1
marker = ${endrow}
print(marker)`,
  };
}

export function splitRuns(text) {
  const { size, js, py } = input(text);
  return {
    pageid: 11547,
    revision: 417644,
    expected: rows((text.match(/(.)\1*/gsu) ?? []).join(', ')),
    js: `let previous = ${endrow};
for (let pos = 0; pos < ${size}; pos++) {
${js(1)}
  if (pos > 0) {
    if (packed !== previous) {
      console.log(44);
      console.log(32);
    }
  }
  console.log(packed);
  previous = packed;
}
console.log(${endrow});`,
    // Buffer a run and flush it when the character changes or the input ends.
    python: `last = 0
count = 0
comma = 44
space = 32
pos = 0
marker = ${endrow}
while pos <= ${size}:
${py(1)}
    if pos == ${size}:
        packed = marker
    if packed != last:
        while count > 0:
            print(last)
            count = count - 1
        if pos > 0:
            if pos < ${size}:
                print(comma)
                print(space)
        last = packed
    count = count + 1
    pos = pos + 1
print(marker)`,
  };
}

export function replaceOccurrences(text) {
  const { size, js, py } = input(text);
  const changes = { a: ['A', 'B', 'a', 'C', 'D'], b: ['E'], r: ['r', 'F'] };
  const seen = { a: 0, b: 0, r: 0 };
  const result = text.replace(/[abr]/gu, (c) => changes[c][seen[c]++] ?? c);
  return {
    pageid: 14285,
    revision: 419777,
    expected: rows(result),
    js: `let acount = 0;
let bcount = 0;
let rcount = 0;
for (let pos = 0; pos < ${size}; pos++) {
${js(1)}
  if (packed === 97) {
    acount++;
    if (acount < 3) {
      packed = acount + 64;
    }
    if (acount > 3) {
      if (acount < 6) {
        packed = acount + 63;
      }
    }
  }
  if (packed === 98) {
    bcount++;
    if (bcount === 1) {
      packed = 69;
    }
  }
  if (packed === 114) {
    rcount++;
    if (rcount === 2) {
      packed = 70;
    }
  }
  console.log(packed);
}
console.log(${endrow});`,
    python: `acount = 0
bcount = 0
rcount = 0
pos = 0
while pos < ${size}:
${py(1)}
    output = packed
    if packed == 97:
        acount = acount + 1
        if acount == 1:
            output = 65
        if acount == 2:
            output = 66
        if acount == 4:
            output = 67
        if acount == 5:
            output = 68
    if packed == 98:
        bcount = bcount + 1
        if bcount == 1:
            output = 69
    if packed == 114:
        rcount = rcount + 1
        if rcount == 2:
            output = 70
    print(output)
    pos = pos + 1
marker = ${endrow}
print(marker)`,
  };
}

export const textEdits = [
  countLetters('A quick Fox!'),
  removeVowels('Blue OAK!'),
  splitRuns('gHHH5YY++///\\'),
  replaceOccurrences('abracadabra'),
];
