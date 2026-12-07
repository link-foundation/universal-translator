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

const [cachePath, jarPath] = process.argv.slice(2);
if (!cachePath || !jarPath) {
  throw new Error(
    'Usage: node experiments/issue-57-session/wat-antlr.mjs <grammar-cache> <antlr-complete.jar>'
  );
}
const cache = resolve(cachePath);
const jar = resolve(jarPath);
const data = (file) =>
  readFile(new URL(`../../data/grammars/${file}`, import.meta.url), 'utf8');
const entry = JSON.parse(await data('catalog.json')).sources.find(
  ({ id }) => id === 'wat'
);
const samples = JSON.parse(await data('wat/syntax-samples.json'));
const directory = await mkdtemp(join(tmpdir(), 'wat-antlr-'));

function native(command, args, input) {
  const result = spawnSync(command, args, {
    cwd: directory,
    input,
    encoding: 'utf8',
  });
  if (result.error || result.status !== 0) {
    throw new Error(
      `${command} failed with status ${result.status}: ${result.error ?? result.stderr}`
    );
  }
  return result.stderr.trim();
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
    sources: [{ ...entry, id: 'without-start', startRule: undefined }, entry],
  };
  const report = await importGrammarCatalog(
    input,
    directory,
    (url) => new globalThis.Response(artifacts.get(url.href))
  );
  assert.equal(report.failed, 0);
  assert.equal(report.incomplete, 2);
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
    const errors = native(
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
      sample
    );
    const result = workspace.parse(sample, options);
    assert.equal(!errors, expected, `Native ANTLR: ${sample}: ${errors}`);
    assert.equal(result.ok, expected, `Links: ${sample}`);
    assert.equal(reconstructConcrete(result.syntax), sample);
    console.log(
      `${expected ? 'accepted' : 'rejected'} in ANTLR and Links: ${JSON.stringify(sample)}`
    );
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
