import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'test-anywhere';
import {
  javascriptSymbols,
  rustSymbols,
} from '../../scripts/parity/symbols.mjs';
import { buildInventory } from '../../scripts/parity/inventory.mjs';
import { readInventory } from '../../bin/sync.js';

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

  it('pairs TypeScript declarations with their implementation module and Rust methods', () => {
    const manifest = JSON.parse(
      readFileSync(new URL('parity.json', root), 'utf8')
    );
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

  it('regenerates every declaration and shared file without stale entries', () => {
    const manifest = JSON.parse(
      readFileSync(new URL('parity.json', root), 'utf8')
    );
    const recorded = readInventory(fileURLToPath(root), manifest);
    assert.deepEqual(buildInventory(root), recorded);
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
