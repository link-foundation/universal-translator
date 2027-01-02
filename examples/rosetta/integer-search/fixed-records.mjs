import { chunks, lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';
import { scalars } from './text-rows.mjs';

// The nine sample records plus a binary record with both extremes of
// the byte range, an embedded newline and a nonblank final column.
const records = [
  'Line 1...1.........2.........3.........4.........5.........6.........7.........8',
  'Line 2',
  'Line 3',
  'Line 4',
  '',
  'Line 6',
  'Line 7',
  '     Indented line 8............................................................',
  'Line 9                                                                 RT MARGIN',
  `${'\x00\n\xff'.padEnd(79)}\x80`,
].map((s) => scalars(s.padEnd(80)));
const bytes = records.flat();

// Forward runs, including runs that straddle a record boundary.
const runs = [];
for (let i = 0; i < bytes.length;) {
  let length = 1;
  while (length < 127 && bytes[i + length] === bytes[i]) {
    length++;
  }
  runs.push(length * 256 + bytes[i]);
  i += length;
}
const pairs = chunks(runs, 2, 32768);
export const fixedRecords = {
  pageid: 12109,
  revision: 414214,
  expected: records.flatMap((record) => record.slice().reverse()),
  js: `function read(offset) {
  for (let slot = 0; slot < ${pairs.length}; slot++) {
    let packed = 0;
${select('slot', pairs).replace(/^/gmu, '    ')}
    for (let i = 0; i < 2; i++) {
      let run = packed % 32768;
      offset -= Math.trunc(run / 256);
      if (offset < 0) {
        return run % 256;
      }
      packed = Math.trunc(packed / 32768);
    }
  }
  return 0;
}
for (let start = 0; start < ${bytes.length}; start += 80) {
  for (let pos = start + 79; pos >= start; pos--) {
    console.log(read(pos));
  }
}`,
  python: `start = 0
while start < ${bytes.length}:
    stop = start + 80
    index = ${runs.length}
    end = ${bytes.length}
    while end > start:
        index = index - 1
        slot = index // 2
        packed = 0
${indent(lookup('slot', pairs), 2)}
        half = index % 2
        if half == 1:
            packed = packed // 32768
        run = packed % 32768
        length = run // 256
        value = run % 256
        cursor = end
        end = end - length
        if cursor > stop:
            cursor = stop
        if cursor > start:
            while cursor > end:
                if cursor > start:
                    print(value)
                cursor = cursor - 1
    start = stop`,
};
