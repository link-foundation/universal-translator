import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { matlab: routine } = JSON.parse(
  readFileSync(
    new URL('../../data/runtime/real-printing.json', import.meta.url),
    'utf8'
  )
);
const samples = [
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
const buffer = Buffer.alloc(8);
for (let exponent = -1074; exponent <= 1023; exponent += 37) {
  buffer.writeDoubleLE(2 ** exponent);
  const power = buffer.readBigUInt64LE();
  for (const offset of [-1n, 0n, 1n]) {
    buffer.writeBigUInt64LE(power + offset);
    samples.push(buffer.readDoubleLE(), -buffer.readDoubleLE());
  }
}
let state = 57n;
for (let index = 0; index < 512; index++) {
  state = BigInt.asUintN(
    64,
    state * 6364136223846793005n + 1442695040888963407n
  );
  buffer.writeBigUInt64LE(state);
  const value = buffer.readDoubleLE();
  if (Number.isFinite(value)) {
    samples.push(value);
  }
}

const directory = mkdtempSync(join(tmpdir(), 'ut-octave-real-'));
try {
  const input = join(directory, 'values.bin');
  const script = join(directory, 'format.m');
  const bytes = Buffer.alloc(samples.length * 8);
  samples.forEach((value, index) => bytes.writeDoubleLE(value, index * 8));
  writeFileSync(input, bytes);
  writeFileSync(
    script,
    `1;
${routine.replaceAll('$TEXT$', 'ut_real_text')}
script_args = argv();
file = fopen(script_args{1}, 'rb');
values = fread(file, ${samples.length}, 'double=>double', 0, 'ieee-le');
fclose(file);
for value = reshape(values, 1, [])
    disp(ut_real_text(value));
end
`
  );
  const run = spawnSync(
    process.env.OCTAVE ?? 'octave',
    ['--quiet', script, input],
    {
      encoding: 'utf8',
    }
  );
  if (run.error) {
    throw run.error;
  }
  if (run.status !== 0) {
    throw new Error(run.stderr);
  }
  const actual = run.stdout.trimEnd().split('\n');
  if (actual.length !== samples.length) {
    throw new Error(`Expected ${samples.length} lines, got ${actual.length}`);
  }
  const failures = samples.flatMap((value, index) => {
    const expected = Object.is(value, -0) ? '-0' : String(value);
    if (expected === actual[index]) {
      return [];
    }
    const bits = bytes
      .readBigUInt64LE(index * 8)
      .toString(16)
      .padStart(16, '0');
    return [`0x${bits}: expected ${expected}, got ${actual[index]}`];
  });
  console.log(
    `Matched ${samples.length - failures.length} of ${samples.length} binary64 samples`
  );
  if (failures.length) {
    throw new Error(failures.join('\n'));
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
