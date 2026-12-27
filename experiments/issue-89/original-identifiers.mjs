import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { translate } from '../../js/src/index.js';

const [baselineModule, rust] = process.argv.slice(2);
const baseline = await import(pathToFileURL(baselineModule).href);
const engines = {
  baseline: baseline.translate,
  javascript: translate,
  rust: (input, from, to) =>
    execFileSync(rust, ['translate', from, to, '-', '--all-or-nothing'], {
      input,
      encoding: 'utf8',
      timeout: 10000,
    }),
};
const directory = mkdtempSync(join(tmpdir(), 'ut-original-'));
const digest = (input) => createHash('sha256').update(input).digest('hex');
function run(command, args, input) {
  const { status, stdout, stderr } = spawnSync(command, args, {
    input,
    encoding: 'utf8',
    timeout: 10000,
    maxBuffer: 8192,
  });
  assert.equal(status, 0, stderr);
  assert.equal(stderr, '');
  return { status, stdout, stderr };
}
function observe(language, input) {
  const sha256 = digest(input);
  const program = join(directory, 'dogs');
  if (language === 'rust') {
    assert.ok(
      [
        '45ba0a0c95fb74e4f9f8b16a16cd97d4621d640f9e74d93cef1374e46b422c1d',
        '576cf8ad597eed45f0669d270cbef003922924c655117a3c4b262414dd8ab335',
        '551c3176b9e31a21a8db923b973b24f522a500ab60e5e4b5a0cc78391610c9c1',
      ].includes(sha256)
    );
    run('rustc', ['--edition=2021', '-Awarnings', '-o', program, '-'], input);
    return { sha256, ...run(program, [], '') };
  }
  if (language === 'ruby') {
    assert.equal(input, 'print "Goodbye, World!"\n');
    return { sha256, ...run('ruby', ['--disable-gems', '-'], input) };
  }
  assert.equal(language, 'python');
  const script = fileURLToPath(
    new URL('./original-streams.py', import.meta.url)
  );
  return {
    sha256,
    ...run('/usr/bin/python3', ['-I', '-S', '-u', script], input),
  };
}

function replay(pageid, language, pivot) {
  const task = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  const source = task.sources[language].slice(0, -1);
  const original = observe(language, source);
  assert.equal(original.stdout, task.runs[0].stdout);
  const row = { pageid, revision: task.revision, language, pivot, original };
  for (const [name, write] of Object.entries(engines)) {
    const translated = write(source, language, pivot);
    const intermediate = observe(pivot, translated);
    const result =
      language === pivot
        ? intermediate
        : observe(language, write(translated, pivot, language));
    if (language !== pivot) {
      assert.equal(intermediate.stdout, original.stdout);
    }
    if (name === 'baseline') {
      assert.notEqual(result.stdout, original.stdout);
    } else {
      assert.equal(result.stdout, original.stdout);
    }
    row[name] = language === pivot ? { result } : { intermediate, result };
  }
  return row;
}
try {
  const rows = [replay(6667, 'rust', 'rust'), replay(7485, 'python', 'ruby')];
  console.log(JSON.stringify(rows, null, 2));
} finally {
  rmSync(directory, { recursive: true, force: true });
}
