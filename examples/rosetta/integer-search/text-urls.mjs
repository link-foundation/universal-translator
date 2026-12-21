import { TextEncoder } from 'node:util';
import { chunks, lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';
import { endrow, rows } from './text-rows.mjs';

// Traverse UTF-8 bytes in order, unpacking up to three from each signed
// 32-bit word. Only the original input is packed. Output is computed live.
const bytes = (text) => Array.from(new TextEncoder().encode(text));

function readBytes(data, jsBody, pyBody) {
  const words = chunks(data, 3, 256);
  return {
    js: `let remaining = ${data.length};
for (let slot = 0; slot < ${words.length}; slot++) {
  let packed = 0;
${select('slot', words).replace(/^/gmu, '  ')}
  for (let digit = 0; digit < 3; digit++) {
    if (remaining > 0) {
      const octet = packed % 256;
      packed = Math.trunc(packed / 256);
${jsBody.replace(/^/gmu, '      ')}
      remaining--;
    }
  }
}`,
    python: `pos = 0
while pos < ${data.length}:
    slot = pos // 3
    packed = 0
${indent(lookup('slot', words))}
    shift = pos % 3
    while shift > 0:
        packed = packed // 256
        shift = shift - 1
    octet = packed % 256
${indent(pyBody)}
    pos = pos + 1`,
  };
}

export function encodeUrl(text) {
  const data = bytes(text);
  const { js, python } = readBytes(
    data,
    `let plain = 0;
if (octet > 47) {
  if (octet < 58) {
    plain = 1;
  }
}
if (octet > 64) {
  if (octet < 91) {
    plain = 1;
  }
}
if (octet > 96) {
  if (octet < 123) {
    plain = 1;
  }
}
if (plain === 1) {
  console.log(octet);
}
if (plain === 0) {
  console.log(37);
  let place = 16;
  while (place > 0) {
    let code = Math.trunc(octet / place) % 16;
    if (code > 9) {
      code += 7;
    }
    console.log(code + 48);
    place = Math.trunc(place / 16);
  }
}`,
    `escape = 1
folded = octet
if folded > 96:
    folded = folded - 32
if folded > 64:
    if folded < 91:
        escape = 0
if octet > 47:
    if octet < 58:
        escape = 0
if escape == 0:
    print(octet)
if escape == 1:
    percent = 37
    print(percent)
    high = octet // 16
    low = octet % 16
    high = high + 48
    low = low + 48
    if high > 57:
        high = high + 7
    if low > 57:
        low = low + 7
    print(high)
    print(low)`
  );
  return {
    pageid: 7297,
    revision: 419986,
    expected: rows(
      encodeURIComponent(text).replace(
        /[!'()*._~-]/gu,
        (c) => `%${c.codePointAt(0).toString(16).toUpperCase()}`
      )
    ),
    js: `${js}
console.log(${endrow});`,
    python: `${python}
marker = ${endrow}
print(marker)`,
  };
}

export function decodeUrls(inputs) {
  // A raw LF separates encoded records. An escaped %0A remains data.
  if (!inputs.length || inputs.some((s) => s.includes('\n'))) {
    throw new Error('Expected single-line URL records');
  }
  const data = bytes([...inputs, ''].join('\n'));
  const { js, python } = readBytes(
    data,
    `if (left === 0) {
  if (octet === 10) {
    console.log(${endrow});
  }
  if (octet !== 10) {
    if (octet !== 37) {
      console.log(octet);
    }
    if (octet === 37) {
      left = 3;
      value = 0;
    }
  }
}
if (left > 0) {
  if (left < 3) {
    let nibble = octet - 48;
    if (nibble > 48) {
      nibble -= 32;
    }
    if (nibble > 9) {
      nibble -= 7;
    }
    value = value * 16 + nibble;
    if (left === 1) {
      console.log(value);
    }
  }
  left--;
}`,
    `before = state
if before == 0:
    if octet == 37:
        state = 1
    if octet != 37:
        if octet == 10:
            octet = marker
        print(octet)
if before > 0:
    nibble = octet - 48
    if octet > 64:
        nibble = octet % 32
        nibble = nibble + 9
    if before == 1:
        high = nibble * 16
        state = 2
    if before == 2:
        decoded = high + nibble
        print(decoded)
        state = 0`
  );
  return {
    pageid: 7298,
    revision: 420146,
    expected: inputs.flatMap((s) => [...bytes(decodeURIComponent(s)), endrow]),
    js: `let left = 0;
let value = 0;
${js}`,
    python: `state = 0
high = 0
marker = ${endrow}
${python}`,
  };
}

export const urlExamples = [
  encodeUrl('http://foo bar/'),
  decodeUrls([
    'http%3A%2F%2Ffoo%20bar%2F',
    'google.com/search?q=%60Abdu%27l-Bah%C3%A1',
    '%25%32%35',
  ]),
];
