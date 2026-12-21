import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';
import { termsOf } from '../src/meta/ontology.js';

const translator = createTranslator();

it('preserves standard error through the Rocq host runtime', () => {
  const { source: reference, sources } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/1623.json', import.meta.url))
  );
  const mixed = [
    'function report() { console.error("error"); }',
    'process.stdout.write("out");',
    'report();',
    'process.stderr.write("café {raw} 😃\\0");',
    'console.log("tail");',
  ].join('\n');
  for (const result of [
    checkEquivalence(translator, {
      source: sources.rocq,
      from: 'rocq',
      to: 'javascript',
      translation: reference,
    }),
    checkEquivalence(translator, {
      source: mixed,
      from: 'javascript',
      to: 'rocq',
    }),
  ]) {
    assert.ok(result.equivalent, JSON.stringify(result.differences));
  }
  assert.throws(
    () =>
      translator.toMeta(
        sources.rocq.replace('Load common_library_io.\n', ''),
        'rocq'
      ),
    /standard error requires Load common_library_io/u
  );
});

it('preserves literal standard error through OpenGML console file handles', () => {
  const { source: reference, sources } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/1623.json', import.meta.url))
  );
  const mixed = [
    'process.stdout.write("out");',
    'console.error("error");',
    'process.stderr.write("café \'quoted\' \\"text\\" \\\\n");',
    'console.log("tail");',
  ].join('\n');
  for (const result of [
    checkEquivalence(translator, {
      source: sources.gml,
      from: 'gml',
      to: 'javascript',
      translation: reference,
    }),
    checkEquivalence(translator, {
      source: mixed,
      from: 'javascript',
      to: 'gml',
    }),
  ]) {
    assert.ok(result.equivalent, JSON.stringify(result.differences));
  }
  const changedHandle = sources.gml.replace(
    'file_text_close(err)',
    'file_text_close(other)'
  );
  assert.ok(
    !termsOf(translator.toMeta(changedHandle, 'gml')).has('PrintError')
  );
});

it('preserves literal standard error scoped by SQLite output directives', () => {
  const source = [
    "SELECT 'out';",
    '.output stderr',
    "SELECT 'error'; SELECT 'again';",
    '.separator "|" ""',
    "SELECT 'café ''quoted''';",
    '.output stdout',
    "SELECT 'tail';",
  ].join('\n');
  const reference = [
    'console.log("out");',
    'console.error("error");',
    'console.error("again");',
    'process.stderr.write("café \'quoted\'");',
    'process.stdout.write("tail");',
  ].join('\n');
  for (const result of [
    checkEquivalence(translator, {
      source,
      from: 'sql',
      to: 'javascript',
      translation: reference,
    }),
    checkEquivalence(translator, {
      source: reference,
      from: 'javascript',
      to: 'sql',
    }),
  ]) {
    assert.ok(result.equivalent, JSON.stringify(result.differences));
  }
  for (const unsafe of [
    ".output log.txt\nSELECT 'error';",
    ".output stderr\nSELECT 'error'\n.output stdout",
    '.output stderr\nSELECT * FROM named_table;',
    '.output stderr\nSELECT 1;',
  ]) {
    assert.throws(() => translator.toMeta(unsafe, 'sql'), /SQLite|SQL/u);
  }
});

it('preserves literal standard error in Perl, R, and Swift', () => {
  const { source: reference, sources } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/1623.json', import.meta.url))
  );
  for (const language of ['perl', 'r', 'swift']) {
    const fragment = language === 'r' ? 'café {raw} 😃' : 'café {raw} 😃\\0';
    const mixed = `console.log("out");\nconsole.error("err");\nprocess.stderr.write("${fragment}");\n`;
    for (const result of [
      checkEquivalence(translator, {
        source: sources[language],
        from: language,
        to: 'javascript',
        translation: reference,
      }),
      checkEquivalence(translator, {
        source: mixed,
        from: 'javascript',
        to: language,
      }),
    ]) {
      assert.ok(
        result.equivalent,
        `${language}: ${JSON.stringify(result.differences)}`
      );
    }
  }
  const rFile = translator.toMeta('cat("file body", file = dest)\n', 'r');
  assert.ok(!termsOf(rFile).has('Print'));
  assert.ok(!termsOf(rFile).has('PrintError'));
  assert.throws(
    () =>
      translator.toMeta('CORE::print STDERR CORE::pack("H*", "ff");\n', 'perl'),
    /standard error requires literal UTF-8/u
  );
});

it('uses imported Darwin streams for Swift 1 diagnostics', () => {
  const source = 'console.error("err");\nprocess.stderr.write("café");';
  const swift = translator.translate(source, 'javascript', 'swift@1');
  assert.match(swift, /^import Darwin\n/u);
  assert.ok(swift.includes('Darwin.fputs("err\\n", Darwin.stderr)'));
  assert.ok(
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'swift@1',
      translation: swift,
    }).equivalent
  );
  for (const changed of [
    swift.replace('import Darwin', ''),
    swift.replaceAll('Darwin.stderr', 'Darwin.stdout'),
    swift.replace('import Darwin', 'import Darwin\nlet Darwin = 1'),
  ]) {
    assert.ok(
      !termsOf(translator.toMeta(changed, 'swift@1')).has('PrintError')
    );
  }
  assert.throws(
    () =>
      translator.translate('console.error("a\\0b");', 'javascript', 'swift@1'),
    /NUL/u
  );
});
