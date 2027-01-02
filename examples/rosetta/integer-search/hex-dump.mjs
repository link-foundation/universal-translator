import { Buffer } from 'node:buffer';
import { chunks, select, lookup } from './packed.mjs';
import { endrow, rows } from './text-rows.mjs';

// Include the byte order mark and the two surrogate halves in the input.
const bytes = [
  ...Buffer.from(
    '\ufeffRosetta Code is a programming chrestomathy site 😀.',
    'utf16le'
  ),
];
const words = chunks(bytes, 3, 256);
// The Python fixture packs four ASCII code units per integer, with
// full-width UTF-16 units stored separately at their original indices.
const units = bytes
  .filter((_, i) => i % 2 === 0)
  .map((lo, i) => lo + 256 * bytes[2 * i + 1]);
const plain = chunks(
  units.map((u) => (u < 128 ? u : 0)),
  4,
  128
);
const wide = units
  .map((u, i) =>
    u < 128
      ? ''
      : `if unit == ${i}:
    value = ${u}`
  )
  .filter(Boolean)
  .join('\n');
const hex = (n, digits) => n.toString(16).padStart(digits, '0');

function canonical(offset = 0, length = bytes.length) {
  const end = Math.min(bytes.length, offset + length);
  const lines = [];
  for (let i = offset; i < end; i += 16) {
    const line = bytes.slice(i, Math.min(i + 16, end));
    const octets = line.map((n) => hex(n, 2));
    const left = octets.slice(0, 8).join(' ').padEnd(23);
    const right = octets.slice(8).join(' ').padEnd(23);
    const ascii = line
      .map((n) => (n >= 32 && n <= 126 ? String.fromCodePoint(n) : '.'))
      .join('');
    lines.push(`${hex(i, 8)}  ${left}  ${right}  |${ascii}|`);
  }
  return rows(...lines, hex(end, 8));
}

export const hexDump = {
  pageid: 20200,
  revision: 418562,
  expected: [...canonical(), ...canonical(3, 10)],
  js: `function byteAt(position) {
  let index = Math.trunc(position / 3);
  let packed = 0;
${select('index', words).replace(/^/gmu, '  ')}
  for (let i = 0; i < position % 3; i++) {
    packed = Math.trunc(packed / 256);
  }
  return packed % 256;
}
function hexDigit(value) {
  let code = 48 + value;
  if (value > 9) {
    code += 39;
  }
  return code;
}
for (let run = 0; run < 2; run++) {
  let offset = 0;
  let length = ${bytes.length};
  if (run === 1) {
    offset = 3;
    length = 10;
  }
  let stop = offset + length;
  if (stop > ${bytes.length}) {
    stop = ${bytes.length};
  }
  while (offset <= stop) {
    let scale = 268435456;
    while (scale > 0) {
      console.log(hexDigit(Math.trunc(offset / scale) % 16));
      scale = Math.trunc(scale / 16);
    }
    if (offset === stop) {
      console.log(${endrow});
      break;
    }
    console.log(32);
    for (let column = 0; column < 16; column++) {
      if (column === 8) {
        console.log(32);
      }
      console.log(32);
      if (offset + column < stop) {
        let value = byteAt(offset + column);
        console.log(hexDigit(Math.trunc(value / 16)));
        console.log(hexDigit(value % 16));
      } else {
        console.log(32);
        console.log(32);
      }
    }
    console.log(32);
    console.log(32);
    console.log(124);
    for (let i = 0; i < 16 && offset < stop; i++) {
      let code = byteAt(offset);
      if (code < 32 || code > 126) {
        code = 46;
      }
      console.log(code);
      offset++;
    }
    console.log(124);
    console.log(${endrow});
  }
}`,
  // Stream the hex and ASCII columns from the same byte reader.
  python: `marker = ${endrow}
space = 32
pipe = 124
count = 0
run = 0
while run < 2:
    offset = 0
    length = ${bytes.length}
    if run == 1:
        offset = 3
        length = 10
    stop = offset + length
    if stop > ${bytes.length}:
        stop = ${bytes.length}
    while offset <= stop:
        remaining = offset
        scale = 268435456
        while scale > 0:
            digit = remaining // scale
            remaining = remaining % scale
            code = digit + 48
            if digit > 9:
                code = digit + 87
            print(code)
            scale = scale // 16
        if offset < stop:
            print(space)
            print(space)
            count = stop - offset
            if count > 16:
                count = 16
            phase = 0
            while phase < 2:
                column = 0
                while column < count:
                    position = offset + column
                    unit = position // 2
                    index = unit // 4
                    packed = 0
${lookup('index', plain).replace(/^/gmu, '                    ')}
                    part = unit % 4
                    while part > 0:
                        packed = packed // 128
                        part = part - 1
                    value = packed % 128
${wide.replace(/^/gmu, '                    ')}
                    part = position % 2
                    if part == 1:
                        value = value // 256
                    value = value % 256
                    if phase == 0:
                        scale = 16
                        while scale > 0:
                            digit = value // scale
                            value = value % scale
                            code = digit + 48
                            if digit > 9:
                                code = digit + 87
                            print(code)
                            scale = scale // 16
                        print(space)
                        if column == 7:
                            print(space)
                    if phase == 1:
                        if value < 32:
                            value = 46
                        if value > 126:
                            value = 46
                        print(value)
                    column = column + 1
                if phase == 0:
                    missing = 16 - count
                    gap = missing * 3
                    gap = gap + 1
                    if count < 8:
                        gap = gap + 1
                    while gap > 0:
                        print(space)
                        gap = gap - 1
                print(pipe)
                phase = phase + 1
        print(marker)
        if offset == stop:
            offset = stop + 1
        if offset < stop:
            offset = offset + count
    run = run + 1`,
};
