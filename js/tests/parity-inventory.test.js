import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'test-anywhere';
import {
  javascriptSymbols,
  rustSymbols,
} from '../../scripts/parity/symbols.mjs';
import { parseLinks } from '../src/meta/links.js';
import { ontologySources } from '../src/meta/ontology-sources.js';
import { naturalSources } from '../src/natural/sources.js';
import { buildInventory } from '../../scripts/parity/inventory.mjs';
import { readInventory, readManifest } from '../../bin/sync.js';

const root = new URL('../../', import.meta.url);

describe('the complete parity inventory', () => {
  it('lists public declarations, aliases, destructured bindings and rule sets', () => {
    const source = `
export function read() {}
export const write = () => {};
export const meaningRules = [];
export const { one, nested: { two } } = values;
function local() {}
export { local as aliasName };
export { external } from './other.js';
`;
    const symbols = javascriptSymbols(source, 'module.js');
    assert.deepEqual(
      symbols.filter(({ kind }) => kind === 'function').map(({ name }) => name),
      ['read', 'write', 'local']
    );
    assert.equal(
      symbols.find(({ name }) => name === 'meaningRules').kind,
      'rule-set'
    );
    assert.ok(symbols.some(({ name }) => name === 'two'));
    assert.ok(
      symbols.some(
        ({ name, kind }) => name === 'aliasName' && kind === 'reexport'
      )
    );
  });

  it('retains the declared methods of a public TypeScript interface', () => {
    const symbols = javascriptSymbols(
      'export interface Translator { translate(text: string): string; }',
      'module.d.ts'
    );
    assert.ok(symbols.some(({ name }) => name === 'Translator.translate'));
  });

  it('lists Rust public functions including methods and crate visibility', () => {
    const source = `
// pub fn imaginary() {}
const DOC: &str = "pub fn imaginary() {}";
pub fn read() {}
pub(crate) async fn write() {}
impl Reader { pub fn parse(&self) {} }
fn internal() {}
`;
    assert.deepEqual(
      rustSymbols(source).map(({ name }) => name),
      ['read', 'write', 'parse']
    );
  });

  it('keeps Rust declarations after character literals, raw strings and nested comments', () => {
    const source = String.raw`
fn quote() { let ch = '\"'; }
pub fn after_char() {}
/* outer /* nested */ pub fn commented_out() {} */
const DOC: &str = r###"pub fn raw_example() {} " text"###;
pub fn after_raw() {}
pub extern "C" fn foreign() {}
pub fn lifetime<'a>(value: &'a str) -> &'a str { value }
`;
    assert.deepEqual(
      rustSymbols(source).map(({ name }) => name),
      ['after_char', 'after_raw', 'foreign', 'lifetime']
    );
  });

  it('includes implicit public trait methods and implementations without nested private functions', () => {
    const source = `
pub trait Reader { fn read(&self); fn defaulted(&self) { fn inner() {} } }
impl Reader for Parser { fn read(&self) {} }
trait Private { fn internal(&self); }
impl Parser { fn hidden(&self) {} pub fn visible(&self) {} }
`;
    assert.deepEqual(
      rustSymbols(source).map(({ name }) => name),
      ['read', 'defaulted', 'read', 'visible']
    );
  });
});

const pairedModules = [
  ['bin/universal-translator.js', 'rust/src/main.rs'],
  ['bin/sync.js', 'bin/parity.js', 'rust/src/live.rs'],
  [
    'js/src/questions/discovery.js',
    'js/src/questions/search.js',
    'rust/src/live.rs',
  ],
  ['js/src/questions/source.js', 'rust/src/questions/source.rs'],
  ['js/src/questions/lookup.js', 'rust/src/questions.rs'],
  [
    'js/src/formal/argument-passing.js',
    'rust/src/formal/rules/argument_passing.rs',
  ],
  [
    'js/src/formal/dialects/scalar-reader.js',
    'rust/src/formal/scalar/reader.rs',
  ],
  [
    'js/src/formal/dialects/elixir-state.js',
    'rust/src/formal/scalar/elixir.rs',
    'rust/src/formal/dialects/scalar/elixir_state.rs',
  ],
  [
    'js/src/formal/dialects/scalar-writer.js',
    'rust/src/formal/dialects/scalar.rs',
  ],
  [
    'js/src/formal/python-recovery.js',
    'rust/src/formal/parser/concrete/python_recovery.rs',
  ],
  ['js/src/formal/rust-maps.js', 'rust/src/formal/common_library/rust_maps.rs'],
  [
    'js/src/grammar/tree-sitter-syntax.js',
    'js/src/grammar/tree-sitter-coverage.js',
    'js/src/grammar/tree-sitter-data.js',
    'rust/src/grammar_workspace/tree_sitter.rs',
  ],
  [
    'js/src/common-library.mjs',
    'common-library/common-library.d.mts',
    'common-library/common-library.mjs',
    'common-library/common-library.ts',
    'common-library/common-library.cjs',
    'common-library/common_library.rs',
  ],
  ['js/src/natural/sources-vocabulary.js', 'rust/src/natural/catalog.rs'],
  [
    'js/src/formal/lexer/interpolation.js',
    'rust/src/formal/interpolation.rs',
    'js/src/formal/parse-text-literal.js',
  ],
  [
    'js/src/formal/machine-reader-jvm-pool.js',
    'rust/src/formal/machine_reader_jvm_class.rs',
    'rust/src/formal/machine_reader_jvm_methods.rs',
  ],
  [
    'js/src/formal/machine-reader-wasm-binary.js',
    'rust/src/formal/machine_reader_wasm_signature.rs',
    'rust/src/formal/machine_reader_wasm_numeric.rs',
  ],
  ['js/src/formal/machine-wasm-abi.js', 'rust/src/formal/machine_wasm.rs'],
  [
    'js/src/formal/statement-spellings.js',
    'rust/src/formal/text_writing.rs',
    'rust/src/formal/quotes.rs',
    'rust/src/formal/prelude.rs',
  ],
  ['js/src/meta/natural-syntax.js', 'rust/src/natural/schema.rs'],
  [
    'js/src/formal/dialects/sql-aliases.js',
    'rust/src/formal/dialects/sql/aliases.rs',
  ],
  [
    'js/src/formal/dialects/sql-frame.js',
    'rust/src/formal/dialects/sql/frame.rs',
  ],
  [
    'js/src/formal/dialects/sql-steps.js',
    'rust/src/formal/dialects/sql/steps.rs',
  ],
  ['js/src/meta/sql-recurrence.js', 'rust/src/meta/sqlite_recurrence.rs'],
  [
    'js/src/formal/type-metadata.js',
    'rust/src/formal/type_metadata.rs',
    'rust/src/formal/parser/types.rs',
  ],
];

describe('parity between implementation files', () => {
  it('pairs TypeScript declarations with their implementation module and Rust methods', () => {
    const manifest = readManifest(fileURLToPath(root));
    const modules = readInventory(fileURLToPath(root), manifest);
    const translator = modules.find((module) =>
      module.files.javascript?.some(
        ({ path }) => path === 'js/src/translator.js'
      )
    );
    assert.ok(
      translator.files.javascript.some(
        ({ path }) => path === 'js/src/translator.d.ts'
      )
    );
    const toMeta = translator.api.find(({ name }) => name === 'tometa');
    assert.ok(
      toMeta.implementations.javascript.some(
        ({ name }) => name === 'GrammarTranslator.toMeta'
      )
    );
    assert.ok(
      toMeta.implementations.rust.some(({ name }) => name === 'to_meta')
    );
    assert.equal(
      translator.api.filter(({ name }) => name === 'translate').length,
      1
    );
  });

  it('connects split ports without losing indirect siblings or unpaired files', () => {
    const manifest = readManifest(fileURLToPath(root));
    const modules = readInventory(fileURLToPath(root), manifest);
    const owners = new Map();
    for (const entry of modules.filter(({ kind }) => kind === 'module')) {
      for (const file of [...entry.files.javascript, ...entry.files.rust]) {
        owners.set(file.path, entry);
      }
    }
    for (const [source, ...ports] of pairedModules) {
      const owner = owners.get(source);
      assert.ok(owner, source);
      for (const port of ports) {
        assert.equal(owners.get(port)?.id, owner.id, `${source} and ${port}`);
      }
    }
    const library = owners.get('js/src/common-library.mjs');
    const readLine = library.api.find(({ name }) => name === 'readline');
    assert.deepEqual(
      readLine.implementations.javascript.map(({ path }) => path),
      [
        'common-library/common-library.cjs',
        'common-library/common-library.d.mts',
        'common-library/common-library.mjs',
      ]
    );
    assert.equal(readLine.implementations.rust[0].name, 'read_line');
    for (const [source, directory, entries] of [
      ['js/src/meta/ontology-sources.js', 'ontology', ontologySources],
      ['js/src/natural/sources.js', 'natural', naturalSources],
    ]) {
      const rust = owners
        .get(source)
        .files.rust.map(({ path }) => readFileSync(new URL(path, root), 'utf8'))
        .join('\n');
      for (const key of Object.keys(entries)) {
        const path = `../../../data/${directory}/${key}`;
        assert.ok(rust.includes(`include_str!("${path}")`), path);
      }
    }
    assert.ok(owners.has('js/src/grammar/tree-sitter-syntax.js'));
  });
});

// Inspect raw links before the compatibility reader interprets relation
// heads. A named child would define its id globally for the whole shard.
function checkHeads(links) {
  for (const { id, values } of links) {
    if (values.length) {
      assert.equal(id, null, `Unexpected nested definition: ${id}`);
      assert.ok(values[0].id && !values[0].values.length);
      checkHeads(values.slice(1));
    }
  }
}

describe('regeneration of the parity inventory', () => {
  it('regenerates every declaration and shared file without stale entries', () => {
    const manifest = readManifest(fileURLToPath(root));
    const recorded = readInventory(fileURLToPath(root), manifest);
    const [document] = parseLinks(
      readFileSync(new URL('parity.lino', root), 'utf8')
    );
    assert.equal(document.id, 'parity');
    checkHeads(document.values);
    for (const { path } of manifest.inventory) {
      assert.match(path, /\.lino$/u);
      const source = readFileSync(new URL(path, root), 'utf8');
      assert.ok(source.startsWith('modules:\n  '));
      checkHeads(parseLinks(source)[0].values);
      assert.ok(source.split('\n').length - 1 <= 1500);
    }
    assert.deepEqual(buildInventory(root), recorded);
    // Check the grammar inputs independently of the manifest's extension list.
    const scalar = 'data/grammars/scalar/';
    const sources = readdirSync(new URL(scalar, root))
      .filter((name) => /\.(?:ebnf|keywords)$/u.test(name))
      .map((name) => `${scalar}${name}`);
    const rules = recorded
      .filter(({ kind }) => kind === 'rule-set')
      .flatMap(({ files }) => files.shared.map(({ path }) => path));
    assert.deepEqual(
      rules.filter((path) => sources.includes(path)).sort(),
      sources.sort()
    );
    const declarations = new Set();
    const owned = new Set();
    for (const module of recorded) {
      if (module.kind === 'module') {
        for (const files of Object.values(module.files)) {
          for (const { path } of files) {
            assert.ok(!owned.has(path), `duplicate file ${path}`);
            owned.add(path);
          }
        }
      }
      for (const row of module.api ?? []) {
        for (const [engine, implementations] of Object.entries(
          row.implementations
        )) {
          for (const { path, name, line } of implementations) {
            const id = `${engine}:${path}:${name}:${line}`;
            assert.ok(!declarations.has(id), `duplicate declaration ${id}`);
            declarations.add(id);
          }
        }
      }
    }
    assert.ok(declarations.size > 500);
  });
});
