import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { translate } from '../../js/src/index.js';
import { extractSolutions } from '../../scripts/rosetta-code.mjs';

const [baselineModule, rust] = process.argv.slice(2);
const baseline = await import(pathToFileURL(baselineModule).href);
const cases = JSON.parse(
  readFileSync(new URL('./original-blocks.json', import.meta.url), 'utf8')
);

function observe(language, program, reviewedDigest) {
  const sha256 = createHash('sha256').update(program).digest('hex');
  assert.equal(sha256, reviewedDigest);
  const runner = fileURLToPath(
    new URL('./original-streams.py', import.meta.url)
  );
  // The shell-style print function in the do-while block writes a line.
  const [command, ...args] =
    language === 'javascript'
      ? [
          process.execPath,
          '--permission',
          '--no-addons',
          '--disable-proto=throw',
          '-e',
          `globalThis.print = console.log;\n${program}`,
        ]
      : ['/usr/bin/python3', '-ISu', runner];
  const result = spawnSync(command, args, {
    input: language === 'python' ? program : '',
    encoding: 'utf8',
    timeout: 3000,
    maxBuffer: 4096,
    env: {},
  });
  if (result.error) {
    throw result.error;
  }
  const { status, stdout, stderr } = result;
  assert.equal(status, 0, result.signal || stderr);
  return { sha256, status, stdout, stderr };
}

for (const row of cases) {
  const { revision, language, index, baselineError } = row;
  const archive = new URL(
    // eslint-disable-next-line local/no-changelog-comments -- literal archive path
    `../../docs/case-studies/issue-57/data/2026-12-07-continuation/rosetta-revision-${revision}.wikitext.gz`,
    import.meta.url
  );
  const wiki = gunzipSync(readFileSync(archive), { maxOutputLength: 300000 });
  const source = extractSolutions(wiki.toString('utf8'))[language][index];
  assert.throws(() => baseline.translate(source, language, language), {
    message: baselineError,
  });
  const programs = {
    original: source,
    javascript: translate(source, language, language),
    rust: execFileSync(
      rust,
      ['translate', language, language, '-', '--all-or-nothing'],
      { input: source, encoding: 'utf8', timeout: 10000 }
    ),
  };
  for (const [name, program] of Object.entries(programs)) {
    const observed = observe(language, program, row[name].sha256);
    assert.deepEqual(observed, row[name]);
    assert.equal(observed.stdout, row.original.stdout);
    assert.equal(observed.stderr, '');
    console.log(JSON.stringify({ pageid: row.pageid, name, ...observed }));
  }
}
