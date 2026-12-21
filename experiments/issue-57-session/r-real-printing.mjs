import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { r: routine } = JSON.parse(
  readFileSync(
    new URL('../../data/runtime/real-printing.json', import.meta.url),
    'utf8'
  )
);
const values = [
  0,
  -0,
  Infinity,
  -Infinity,
  NaN,
  0.1 + 0.2,
  17.828125,
  1e-6,
  1e-7,
  1e20,
  1e21,
  Number.MAX_VALUE,
];
const encoded = Buffer.alloc(8);
for (let exponent = -1074; exponent <= 1023; exponent += 37) {
  encoded.writeDoubleLE(2 ** exponent);
  const bits = encoded.readBigUInt64LE();
  for (const offset of [-1n, 0n, 1n]) {
    encoded.writeBigUInt64LE(bits + offset);
    values.push(encoded.readDoubleLE(), -encoded.readDoubleLE());
  }
}

let state = 57n;
for (let index = 0; index < 512; index++) {
  state = BigInt.asUintN(
    64,
    state * 6364136223846793005n + 1442695040888963407n
  );
  encoded.writeBigUInt64LE(state);
  const value = encoded.readDoubleLE();
  if (Number.isFinite(value)) {
    values.push(value);
  }
}

const directory = mkdtempSync(join(tmpdir(), 'ut-r-real-'));
try {
  const input = join(directory, 'values.bin');
  const script = join(directory, 'format.R');
  const bytes = Buffer.alloc(values.length * 8);
  values.forEach((value, index) => bytes.writeDoubleLE(value, index * 8));
  writeFileSync(input, bytes);
  writeFileSync(
    script,
    `${routine.replaceAll('$TEXT$', 'ut_real_text')}
values <- readBin(commandArgs(trailingOnly = TRUE)[1], "double", n = ${values.length}L, size = 8L, endian = "little")
writeLines(vapply(values, ut_real_text, character(1)))
`
  );
  const run = spawnSync(
    process.env.RSCRIPT ?? 'Rscript',
    ['--vanilla', script, input],
    { encoding: 'utf8' }
  );
  if (run.error) {
    throw run.error;
  }
  if (run.status !== 0) {
    throw new Error(run.stderr);
  }
  const lines = run.stdout.trimEnd().split('\n');
  if (lines.length !== values.length) {
    throw new Error(`Expected ${values.length} lines, got ${lines.length}`);
  }
  let mismatches = 0;
  values.forEach((value, index) => {
    const expected = Object.is(value, -0) ? '-0' : String(value);
    if (expected !== lines[index]) {
      mismatches++;
      const bits = bytes
        .readBigUInt64LE(index * 8)
        .toString(16)
        .padStart(16, '0');
      console.error(`0x${bits}: expected ${expected}, got ${lines[index]}`);
    }
  });
  console.log(
    `Matched ${values.length - mismatches} of ${values.length} binary64 samples`
  );
  if (mismatches) {
    process.exitCode = 1;
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
