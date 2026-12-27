import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { translate } from '../../js/src/index.js';

const [baselineModule, ...args] = process.argv.slice(2);
const pythonOnly = args[0] === '--python';
const [rust, directory] = pythonOnly ? args.slice(1) : args;
const baseline =
  baselineModule === '--current'
    ? undefined
    : await import(pathToFileURL(baselineModule).href);
const cases = JSON.parse(
  readFileSync(new URL('./original-mirror.json', import.meta.url), 'utf8')
);
const commit = '1d475861d7141ef2fafff293d9339f56e4b0f5db';
const mirror = 'https://raw.githubusercontent.com/acmeism/RosettaCodeData/';
function load(path) {
  const raw = directory
    ? readFileSync(join(directory, basename(path)), 'utf8')
    : execFileSync(
        'curl',
        [
          '-qfsS',
          '--max-time',
          '12',
          '--max-filesize',
          '4096',
          `${mirror + commit}/${path}`,
        ],
        { encoding: 'utf8', maxBuffer: 4096 }
      );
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
  5330: '[1900, 2000, 2024, 2025, 2100, 2400].map(isLeapYear).join(",")',
  1182: '["", "a", "aBC", "Rosetta code"].map(reverseStr).join("|")',
};
function runJavascript(program, pageid) {
  // Capture the exact characters sent to the shell console or document stream.
  const bindings =
    'globalThis.print = console.log; globalThis.document = { write: text => process.stdout.write(text) };';
  const option =
    [780, 977, 1331].includes(pageid) || calls[pageid] ? '-p' : '-e';
  const source = [bindings, program, calls[pageid]]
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
  assert.deepEqual(
    { status, stdout, stderr },
    { status: 0, stdout: expected.stdout, stderr: '' }
  );
}
const rows = pythonOnly
  ? cases.filter((row) => row.language === 'python')
  : cases;
assert.ok(rows.length, 'No matching mirror cases');
for (const row of rows) {
  const language = row.language ?? 'javascript';
  const source = load(row.path);
  checkDigest(source, row.original);
  if (baseline) {
    assert.throws(() => baseline.translate(source, language, language), {
      message: row.baselineError,
    });
  }
  const programs = {
    original: source,
    javascript: translate(source, language, language),
    rust: execFileSync(
      rust,
      ['translate', language, language, '-', '--all-or-nothing'],
      { input: source, encoding: 'utf8', timeout: 10000 }
    ),
  };
  for (const [engine, program] of Object.entries(programs)) {
    const expected =
      engine === 'rust' ? (row.rust ?? row.rustExpected) : row[engine];
    observe(program, expected, row.pageid, language);
    assert.equal(expected.stdout, row.original.stdout);
  }
  console.log(
    JSON.stringify({
      pageid: row.pageid,
      revision: row.revision,
      rustSha256: (row.rust ?? row.rustExpected).sha256,
      stdout: row.original.stdout,
    })
  );
}
