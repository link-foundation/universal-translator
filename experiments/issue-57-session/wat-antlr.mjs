import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import { importGrammarCatalog } from '../../scripts/import-grammar-catalog.mjs';

const [cachePath, jarPath, wabtPath] = process.argv.slice(2);
if (!cachePath || !jarPath) {
  throw new Error(
    'Usage: node experiments/issue-57-session/wat-antlr.mjs <grammar-cache> <antlr-complete.jar> [wat2wasm]'
  );
}
const cache = resolve(cachePath);
const jar = resolve(jarPath);
const wat2wasm = wabtPath ? resolve(wabtPath) : 'wat2wasm';
const data = (file) =>
  readFile(new URL(`../../data/grammars/${file}`, import.meta.url), 'utf8');
const entry = JSON.parse(await data('catalog.json')).sources.find(
  ({ id }) => id === 'wat'
);
const samples = JSON.parse(await data('wat/syntax-samples.json'));
const comments = JSON.parse(await data('wat/comment-samples.json'));
const directory = await mkdtemp(join(tmpdir(), 'wat-antlr-'));

function native(command, args, input, status = 0) {
  const result = spawnSync(command, args, {
    cwd: directory,
    input,
    encoding: 'utf8',
  });
  if (result.error || result.status !== status) {
    throw new Error(
      `${command} failed with status ${result.status}: ${result.error ?? result.stderr}`
    );
  }
  return result.stderr.trim();
}

function antlr(source) {
  return native(
    'java',
    [
      '-Xmx128m',
      '-cp',
      `${jar}:.`,
      'org.antlr.v4.gui.TestRig',
      'Wat',
      entry.startRule,
      '-encoding',
      'UTF-8',
    ],
    source
  );
}

try {
  const names = { 'grammar.g4': 'WatParser.g4', 'lexer.g4': 'WatLexer.g4' };
  const artifacts = new Map();
  for (const artifact of entry.artifacts) {
    const bytes = await readFile(join(cache, artifact.name));
    artifacts.set(artifact.url, bytes);
    await writeFile(join(directory, names[artifact.name]), bytes);
  }

  assert.equal(
    native('java', [
      '-Xmx192m',
      '-jar',
      jar,
      names['lexer.g4'],
      names['grammar.g4'],
    ]),
    ''
  );
  assert.equal(
    native('javac', [
      '-J-Xmx192m',
      '-encoding',
      'UTF-8',
      '-cp',
      jar,
      ...[
        'WatLexer',
        'WatParser',
        'WatParserListener',
        'WatParserBaseListener',
      ].map((name) => `${name}.java`),
    ]),
    ''
  );

  const input = {
    sources: [
      { ...entry, id: 'without-start', startRule: undefined },
      { ...entry, id: 'without-corrections' },
      entry,
    ],
  };
  const report = await importGrammarCatalog(
    input,
    directory,
    (url) => new globalThis.Response(artifacts.get(url.href))
  );
  assert.equal(report.failed, 0);
  assert.equal(report.incomplete, 2);
  assert.deepEqual(report.sources[2].lowering.unsupported, []);
  assert.equal(report.sources[2].status, 'converted');
  assert.deepEqual(report.sources[2].diagnostics.vocabularies, ['WatLexer']);
  assert.deepEqual(report.sources[1].lowering.unsupported, [
    'COMMENT: non-greedy quantifier',
  ]);
  const workspace = createGrammarWorkspace();
  for (const item of report.sources) {
    const source = await readFile(
      join(directory, item.id, 'executable.lino'),
      'utf8'
    );
    workspace.import({
      id: item.id,
      language: entry.language,
      format: 'links',
      source,
    });
    console.log(
      `${item.id}: ${item.rules} rules, start ${item.startRule}, ${item.status}`
    );
  }
  const options = { sourceId: entry.id };
  assert.equal(
    workspace.export('links', options),
    await data('wat/grammar.lino')
  );
  assert.equal(
    workspace.parse('(module)', { sourceId: 'without-start' }).ok,
    false
  );

  for (const [sample, expected] of samples) {
    const errors = antlr(sample);
    const result = workspace.parse(sample, options);
    assert.equal(!errors, expected, `Native ANTLR: ${sample}: ${errors}`);
    assert.equal(result.ok, expected, `Links: ${sample}`);
    assert.equal(reconstructConcrete(result.syntax), sample);
    console.log(
      `${expected ? 'accepted' : 'rejected'} in ANTLR and Links: ${JSON.stringify(sample)}`
    );
  }
  for (const { source, ok, antlr: upstream, priorLinks } of comments) {
    const errors = antlr(source);
    assert.equal(!errors, upstream, `Native ANTLR: ${source}: ${errors}`);
    native(wat2wasm, ['-', '-o', 'module.wasm'], source, ok ? 0 : 1);
    assert.equal(
      workspace.parse(source, { sourceId: 'without-corrections' }).ok,
      priorLinks,
      `Prior Links: ${source}`
    );
    const corrected = workspace.parse(source, options);
    assert.equal(corrected.ok, ok, `Corrected Links: ${source}`);
    assert.equal(reconstructConcrete(corrected.syntax), source);
    console.log(
      `ANTLR ${upstream}, prior Links ${priorLinks}, WABT and corrected Links ${ok}: ${JSON.stringify(source)}`
    );
  }
  const wabtVersion = spawnSync(wat2wasm, ['--version'], {
    encoding: 'utf8',
  }).stdout.trim();
  for (const { source, ok, wabt139 } of JSON.parse(
    await data('wat/string-samples.json')
  )) {
    const upstream = !antlr(source);
    const prior = workspace.parse(source, {
      sourceId: 'without-corrections',
    }).ok;
    const corrected = workspace.parse(source, options);
    console.log(
      JSON.stringify({ source, ok, upstream, prior, actual: corrected.ok })
    );
    // WABT 1.0.39 predates the fix for underscores between hex digits.
    const assembler = wabtVersion === '1.0.39' ? (wabt139 ?? ok) : ok;
    native(wat2wasm, ['-', '-o', 'module.wasm'], source, assembler ? 0 : 1);
    assert.equal(corrected.ok, ok, source);
    assert.equal(reconstructConcrete(corrected.syntax), source);
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
