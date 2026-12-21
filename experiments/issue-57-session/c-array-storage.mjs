// Exercise the original million-element recurrence under an 8 MiB stack,
// then verify that the byte writer excludes the padding of empty buffers.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import {
  checkedTranslation,
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [, , input, binary] = process.argv;
const fixture = JSON.parse(gunzipSync(readFileSync(input)));
// The original base-10000 variant overflows a 32-bit array at n = 13.
const convolution = JSON.parse(
  gunzipSync(
    readFileSync(
      new URL(
        // eslint-disable-next-line local/no-changelog-comments -- The date identifies the input dataset on disk.
        '../../docs/case-studies/issue-57/data/2026-12-20/round30-priority-9850-red.json.gz',
        import.meta.url
      )
    )
  )
);
const engines = [javascriptEngine()];
if (binary) {
  engines.push(rustEngine(binary));
}
const cwd = mkdtempSync(join(tmpdir(), 'ut-local-arrays-'));
function run(engine, source, target, instrument = '', portable = false) {
  let output = checkedTranslation(engine, source, 'javascript', target);
  if (portable) {
    // Select the atexit implementation without changing system headers.
    output = output
      .replaceAll('#if defined(__GNUC__) || defined(__clang__)', '#if 0')
      .replaceAll('#if !defined(__GNUC__) && !defined(__clang__)', '#if 1');
    assert.match(output, /#if 1\n {4}if \(dest->data/u);
  }
  const extension = target === 'c' ? 'c' : 'm';
  const file = `sample.${extension}`;
  writeFileSync(join(cwd, file), instrument + output);
  execFileSync(
    target === 'c' ? 'cc' : 'clang',
    [
      '-std=c11',
      '-Wall',
      '-Werror',
      '-I',
      resolve('common-library'),
      file,
      '-o',
      'sample',
      '-lm',
    ],
    { cwd }
  );
  return execFileSync(
    'sh',
    ['-ec', 'ulimit -c 0; ulimit -s 8192; ulimit -v 131072; exec ./sample'],
    { cwd, encoding: 'utf8' }
  );
}

try {
  for (const engine of engines) {
    console.log(engine.name);
    const replace = `function step(data) { return [data[0] + data.length]; }
function run(seed, count) {
  let state = seed;
  for (let i = 0; i < count; i++) { state = step(state); }
  return state[0] * 100 + state.length;
}
const original = [3, 5];
console.log(run(original, 0));
console.log(run(original, 4));
console.log(original[0]);`;
    for (const portable of [false, true]) {
      assert.equal(run(engine, replace, 'c', '', portable), '302\n801\n3\n');
      console.log(
        'c',
        portable ? 'atexit' : 'scoped',
        'borrow, update length and preserve original input'
      );
    }
    for (const target of ['cpp', 'java']) {
      verifyPair(convolution, target, engine);
      console.log(target, '9850, exact convolution digits');
    }
    for (const target of ['c', 'objc']) {
      assert.equal(
        run(engine, convolution.source, target),
        convolution.runs[0].stdout
      );
      console.log(target, '9850, exact convolution digits');
      for (const length of ['0', 'n', 'n - 2']) {
        const expected = length === 'n' ? [65, 65] : [];
        const source = `import {writeFileBytes} from "./common-library.mjs";
${length === '0' ? '' : 'const n = 2;'}
const bytes = new Array(${length}).fill(65);
writeFileBytes("out", bytes);`;
        run(engine, source, target);
        const bytes = [...readFileSync(join(cwd, 'out'))];
        console.log(target, length, 'bytes', bytes.length);
        assert.deepEqual(bytes, expected);
      }
      // Exercise all three local forms and the managed file buffer. The
      // high bits of a modified file element must survive a function call.
      writeFileSync(join(cwd, 'input'), Buffer.from([8, 9]));
      const wide = `import {readFileBytes, writeFileBytes} from "./common-library.mjs";
function first(a) { return a[0]; }
const input = readFileBytes("input");
input[0] = 4294967297;
console.log(first(input));
input[0] = 7;
writeFileBytes("copy", input);
const n = 2;
const bytes = new Array(n).fill(65);
writeFileBytes("dynamic", bytes);
const pair = [0, 255];
writeFileBytes("local", pair);
writeFileBytes("literal", [128, 1]);`;
      assert.equal(run(engine, wide, target), '4294967297\n');
      for (const [file, expected] of Object.entries({
        copy: [7, 9],
        dynamic: [65, 65],
        local: [0, 255],
        literal: [128, 1],
      })) {
        assert.deepEqual([...readFileSync(join(cwd, file))], expected);
      }
      console.log(target, 'wide file elements and four exact byte arrays');
      // The physical count includes a padding element. Reject it before
      // conversion to int. Intercept malloc to avoid any large allocation.
      const limit = `const n = 2147483647;
const a = new Array(n).fill(2);
console.log(a.length);`;
      const trap = `#include <stdlib.h>
#define malloc(size) (exit(27), (void *)0)
#define abort() exit(28)
`;
      assert.throws(() => run(engine, limit, target, trap), { status: 28 });
      console.log(target, 'rejected oversized padded length before allocation');
      const result = run(engine, fixture.source, target);
      assert.equal(result, fixture.runs[0].stdout);
      console.log(target, '3967, 1048577 elements, exact stdout');
    }
  }
} finally {
  rmSync(cwd, { force: true, recursive: true });
}
