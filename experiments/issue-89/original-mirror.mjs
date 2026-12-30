import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { downloadOriginal } from './mirror-download.mjs';
import { translate } from '../../js/src/index.js';

const [baselineModule, ...args] = process.argv.slice(2);
const languageFilter = ['--python', '--javascript'].includes(args[0])
  ? args[0].slice(2)
  : undefined;
const extended = args[0] === '--extended';
const [rust, directory] = languageFilter || extended ? args.slice(1) : args;
const baseline =
  baselineModule === '--current'
    ? undefined
    : await import(pathToFileURL(baselineModule).href);
const cases = JSON.parse(
  readFileSync(
    new URL(
      extended ? './original-extended.json' : './original-mirror.json',
      import.meta.url
    ),
    'utf8'
  )
);
// Published by Rosetta Code contributors. Each manifest pins the wiki revision
// and the mirrored file. The offline test checks its published block digest.
const commit = '1d475861d7141ef2fafff293d9339f56e4b0f5db';
const mirror = 'https://raw.githubusercontent.com/acmeism/RosettaCodeData/';
async function load(path) {
  const raw = directory
    ? readFileSync(join(directory, basename(path)), 'utf8')
    : await downloadOriginal(`${mirror + commit}/${path}`);
  return raw.trim();
}
function checkDigest(program, expected) {
  assert.equal(
    createHash('sha256').update(program).digest('hex'),
    expected.sha256
  );
}
// The harness is attached after translation, leaving published bytes unchanged.
const calls = {
  149: 'evens.join(",")',
  245: '[first(second), result].join(",")',
  552: '[multiply(-3, 4), multiply(0, 9), multiply(1.5, 4)].join(",")',
  560: 'JSON.stringify([[], [1], [10, 3, 11, 15, 19, 1], [2, -1, 2]].map(a => sort(a, (x, y) => Number(x < y))))',
  594: 'const q = new (typeof FIFO === "function" ? FIFO : fifo)(); q.enqueue(8); q.enqueue(3); [q.empty(), q.dequeue(), q.dequeue(), q.empty()].join(",")',
  612: 'const search = typeof binary_search_iterative === "function" ? binary_search_iterative : binarySearchIterative; JSON.stringify([-4, 0, 3, 9].map(x => search([-4, 0, 9], x)))',
  953: '[divByZero(5, 0), divByZero(-7, 0), divByZero(12, 3)].join(",")',
  1022: '[0, 1, 2, 3, 8, 12].map(fib).join(",")',
  1473: 'JSON.stringify([[], [5], [3, -2, 3, 1, 0]].map(selectionSort))',
  1914: '[0, 1, 3, 6, 10].map(fac).join(",")',
  1990: '[decode([]), decode([[3, "A"], [1, "B"], [2, "A"]])].join("|")',
  2478: 'output',
  2641: 'c.join(",")',
  7255: '[0, 1, 9, 10, 45, 55, 99, 100].map(n => isKaprekar(n)).join(",")',
  7293: '[countSubstring("aaaa", "aa"), countSubstring("ababab", "ab"), countSubstring("abc", "z")].join(",")',
  7434: 'squares.join(",")',
  7977: '[0, 1, 5, 10, 100].map(n => countcoins(n, [1, 5, 10, 25])).join(",")',
  9083: '[1, 2, 3, 4].map(deg => multifact(10, deg)).join(",")',
  9566: '[1, 10, 16, 1000].map(sm35).join(",")',
  10486:
    'const grid = new array(2, 3, 4); [grid.dimensions.join("x"), grid.values.length].join("=")',
  10539: '[[], [1, 2, 3], [3, 1], [-2, -2, 0]].map(jortSort).join(",")',
  5330: '[1900, 2000, 2024, 2025, 2100, 2400].map(isLeapYear).join(",")',
  1182: '["", "a", "aBC", "Rosetta code"].map(reverseStr).join("|")',
};
function runJavascript(program, pageid) {
  // Capture the exact characters sent to the shell console or document stream.
  const bindings =
    'globalThis.load = () => JSON; globalThis.alert = globalThis.print = console.log; globalThis.document = { write: (...parts) => process.stdout.write(parts.join("")) };';
  // Node provides JSON natively. Page 1130 also expects the powerset helper.
  const helpers =
    pageid === 1130
      ? 'globalThis.powerset = xs => xs.reduce((sets, x) => sets.concat(sets.map(s => [...s, x])), [[]]);'
      : '';
  // Integer sequence never terminates. Observe exactly twenty writes.
  const sequence =
    pageid === 6688
      ? 'let writes = 0; document.write = text => { process.stdout.write(text); if (++writes === 20) process.exit(0); };'
      : '';
  const option =
    [
      250, 564, 634, 780, 977, 1331, 3026, 3160, 5877, 6686, 7241, 8617, 10409,
      11650,
    ].includes(pageid) || calls[pageid]
      ? '-p'
      : '-e';
  // Preserve the directive prologue on the strict-mode closure example.
  const source = [
    pageid === 7461 ? null : bindings,
    helpers,
    sequence,
    program,
    calls[pageid],
  ]
    .filter(Boolean)
    .join('\n;\n');
  return spawnSync(
    process.execPath,
    ['--permission', '--no-addons', '--disable-proto=throw', option, source],
    { input: '', env: {}, encoding: 'utf8', timeout: 2500, maxBuffer: 4096 }
  );
}
function observe(program, expected, pageid, language) {
  checkDigest(program, expected);
  const result =
    language === 'python'
      ? spawnSync(
          '/usr/bin/python3',
          [
            '-ISu',
            fileURLToPath(new URL('./original-streams.py', import.meta.url)),
          ],
          {
            input: program,
            env: {},
            encoding: 'utf8',
            timeout: 6500,
            maxBuffer: 4096,
          }
        )
      : runJavascript(program, pageid);
  if (result.error) {
    throw result.error;
  }
  const { status, stdout, stderr } = result;
  assert.equal(status, 0);
  assert.equal(stderr, expected.stderr);
  if (expected.stdoutSha256) {
    assert.equal(
      createHash('sha256').update(stdout).digest('hex'),
      expected.stdoutSha256
    );
  } else {
    assert.equal(stdout, expected.stdout);
  }
  return stdout;
}
const rows = languageFilter
  ? cases.filter((row) => (row.language ?? 'javascript') === languageFilter)
  : cases;
assert.ok(rows.length, 'No matching mirror cases');
for (const row of rows) {
  const language = row.language ?? 'javascript';
  const source = await load(row.path);
  checkDigest(source, row.original);
  if (baseline) {
    assert.throws(() => baseline.translate(source, language, language), {
      message: row.baselineError,
    });
  }
  const programs = {
    javascript: translate(source, language, language),
    rust: execFileSync(
      rust,
      ['translate', language, language, '-', '--all-or-nothing'],
      { input: source, encoding: 'utf8', timeout: 10000 }
    ),
  };
  if (process.env.UT_TRANSLATION_ONLY === '1') {
    for (const [engine, program] of Object.entries(programs)) {
      assert.ok(
        program.trim(),
        `Empty ${engine} translation for ${row.pageid}`
      );
    }
    console.log('Translated', row.pageid, 'with both translators');
    continue;
  }
  const originalOutput = observe(source, row.original, row.pageid, language);
  for (const engine of ['javascript', 'rust']) {
    const expected = row[engine];
    const output = observe(programs[engine], expected, row.pageid, language);
    assert.equal(output, originalOutput);
    assert.equal(expected.stderr, row.original.stderr);
  }
  console.log(
    JSON.stringify({
      pageid: row.pageid,
      revision: row.revision,
      rustSha256: row.rust.sha256,
      stdout: row.original.stdout,
      stdoutSha256: row.original.stdoutSha256,
    })
  );
}
