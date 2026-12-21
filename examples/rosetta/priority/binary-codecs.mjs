import { subleq } from './subleq.mjs';
import { includeFile } from './include-file.mjs';
import { unescapeText } from './unescape.mjs';
import { byteStrings } from './byte-strings.mjs';
import { readPpm, writePpm } from './ppm.mjs';
import { tape } from './tape.mjs';
import { snusp } from './snusp.mjs';
import { utf8 } from './utf8.mjs';
import { checksum } from './crc32.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { bitStreams, repack } from './bit-streams.mjs';

// https://rosettacode.org/favicon.ico, captured as binary test data.
// Keep the original file offline so a site redesign cannot change the oracle.
const icon = gunzipSync(
  readFileSync(new URL('./rosettacode.ico.gz', import.meta.url))
);
if (
  createHash('sha256').update(icon).digest('hex') !==
  'ad2ab23659b568227dcc27c897183f1c28653ed34ba22499076a5b099b312f74'
) {
  throw new Error('Unexpected Rosetta Code icon');
}
const samples = [
  icon,
  Buffer.from([]),
  Buffer.from([255]),
  Buffer.from([0, 254]),
  Buffer.from([251, 255, 255]),
  Buffer.from(Array.from({ length: 256 }, (_, i) => i)),
];
const alphabet = Array.from(
  Buffer.from(
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  )
).join(', ');

const encode = {
  pageid: 9701,
  revision: 420639,
  runs: samples.map((bytes) => {
    const base64 = bytes.toString('base64');
    return {
      files: { 'input.bin': { base64 } },
      written: { 'output.b64': base64 },
      stdout: '',
    };
  }),
  javascript: `const data = readFileBytes("input.bin");
const length = data.length;
const digits = repack(data, 8, 6, length * 8);
const table = [${alphabet}];
const size = Math.floor((length + 2) / 3) * 4;
const encoded = new Array(size).fill(0);
for (let i = 0; i < size; i++) {
  if (i < digits.length) {
    encoded[i] = table[digits[i]];
  } else {
    encoded[i] = 61;
  }
}
writeFileBytes("output.b64", encoded);`,
  python: `data = read_file_bytes("input.bin")
count = len(data)
digits = repack(data, 8, 6, count * 8)
table = [${alphabet}]
size = (count + 2) // 3 * 4
output = [0] * size
for i in range(len(digits)):
    output[i] = table[digits[i]]
for j in range(len(digits), size):
    output[j] = 61
write_file_bytes("output.b64", output)`,
  go: `func main() {
  data := utReadFileBytes("input.bin")
  count := len(data)
  digits := repack(data, 8, 6, count * 8)
  table := []int{${alphabet}}
  size := (count + 2) / 3 * 4
  output := make([]int, size)
  for i := 0; i < size; i++ {
    output[i] = 61
    if i < len(digits) {
      output[i] = table[digits[i]]
    }
  }
  utWriteFileBytes("output.b64", output)
}`,
  rust: `fn main() {
  let data = read_file_bytes("input.bin");
  let length = data.len() as i64;
  let digits = repack(data, 8, 6, length * 8);
  let table = vec![${alphabet}];
  let size = (length + 2) / 3 * 4;
  let mut output = vec![0; size as usize];
  for i in 0..size {
    if i < digits.len() as i64 {
      let index = digits[i as usize];
      output[i as usize] = table[index as usize];
    } else {
      output[i as usize] = 61;
    }
  }
  write_file_bytes("output.b64", &output);
}`,
};

const decode = {
  pageid: 12173,
  revision: 420411,
  runs: encode.runs.map(({ files, written }) => ({
    files: written,
    written: files,
    stdout: '',
  })),
  javascript: `const text = readFileBytes("output.b64");
const table = [${alphabet}];
const index = new Array(256).fill(0);
for (let i = 0; i < table.length; i++) index[table[i]] = i;
let count = text.length;
while (count > 0 && text[count - 1] === 61) count--;
const digits = new Array(count).fill(0);
for (let j = 0; j < count; j++) digits[j] = index[text[j]];
const size = Math.floor(count * 6 / 8);
const data = repack(digits, 6, 8, size * 8);
writeFileBytes("input.bin", data);`,
  python: `encoded = read_file_bytes("output.b64")
table = [${alphabet}]
lookup = [0] * 256
for i in range(64):
    lookup[table[i]] = i
count = 0
while count < len(encoded) and encoded[count] != 61:
    count += 1
values = [0] * count
for j in range(count):
    values[j] = lookup[encoded[j]]
size = count * 3 // 4
data = repack(values, 6, 8, size * 8)
write_file_bytes("input.bin", data)`,
  go: `func main() {
  src := utReadFileBytes("output.b64")
  table := []int{${alphabet}}
  codes := make([]int, 256)
  for i := 0; i < len(table); i++ {
    codes[table[i]] = i
  }
  n := len(src)
  for n > 0 && src[n - 1] == 61 {
    n--
  }
  digits := make([]int, n)
  for j := 0; j < n; j++ {
    digits[j] = codes[src[j]]
  }
  count := n * 6 / 8
  data := repack(digits, 6, 8, count * 8)
  utWriteFileBytes("input.bin", data)
}`,
  rust: `fn main() {
  let text = read_file_bytes("output.b64");
  let table = vec![${alphabet}];
  let mut codes = vec![0; 256];
  for i in 0..64 {
    let c = table[i as usize];
    codes[c as usize] = i;
  }
  let mut n = 0;
  while n < text.len() as i64 && text[n as usize] != 61 {
    n += 1;
  }
  let mut digits = vec![0; n as usize];
  for j in 0..n {
    let symbol = text[j as usize];
    digits[j as usize] = codes[symbol as usize];
  }
  let size = n * 3 / 4;
  let data = repack(digits, 6, 8, size * 8);
  write_file_bytes("input.bin", &data);
}`,
};

export const binaryTasks = [
  subleq,
  bitStreams,
  encode,
  decode,
  checksum,
  tape,
  snusp,
  utf8,
  unescapeText,
  includeFile,
  byteStrings,
  readPpm,
  writePpm,
];
export function binaryFixture(task) {
  if (task === checksum) {
    const { revision, source, sources, runs } = task;
    return { revision, scope: 'priority', source, sources, runs };
  }
  const program = (lang) =>
    [bitStreams, encode, decode].includes(task)
      ? `${repack[lang]}\n\n${task[lang]}\n`
      : `${task[lang]}\n`;
  return {
    revision: task.revision,
    scope: 'priority',
    source: `import { readFileBytes, writeFileBytes } from "./common-library.mjs";\n\n${program('javascript')}`,
    sources: {
      python: `from common_library import read_file_bytes, write_file_bytes\n\n${program('python')}`,
      go: `package main\n\n${program('go')}`,
      rust: `mod common_library;\nuse common_library::{read_file_bytes, write_file_bytes};\n\n${program('rust')}`,
    },
    runs: task.runs,
  };
}
