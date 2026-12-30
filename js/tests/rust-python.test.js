import { translationOnly } from './translation-only.js';
import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();
const read = (file) =>
  readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

it('translates the Rust storage benchmark and its imported module together', () => {
  const source = read('dev/log/issues/56/pulls/68/main.rs');
  const module = read('examples/translation/rust-modules/link_cli.rs');
  const result = translator.translatePartial(source, 'rust', 'python', {
    mode: 'context-dependent',
    fragment: true,
  });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(
    translator.unsupportedConcepts(source, 'rust', 'python'),
    []
  );
  assert.equal(result.coverage, 1);
  assert.equal(result.text, translator.translate(source, 'rust', 'python'));
  assert.equal(
    result.text,
    translator.translateFragment(source, 'rust', 'python')
  );
  assert.match(result.text, /from link_cli import LinkStorage/u);
  assert.match(result.text, /nonlocal seed/u);
  const dir = mkdtempSync(join(tmpdir(), 'ut-modules-'));
  try {
    writeFileSync(
      join(dir, 'link_cli.py'),
      translator.translate(module, 'rust', 'python')
    );
    writeFileSync(join(dir, 'main.py'), result.text);
    if (translationOnly) {
      return;
    }
    // Use a tiny graph with the original query, edit and repetition counts.
    const output = execFileSync('python3', ['main.py'], {
      cwd: dir,
      input: '# sample\n0 1\n1 2\n',
      encoding: 'utf8',
      timeout: 20000,
    });
    const lines = output.trim().split('\n');
    assert.equal(
      lines.shift(),
      'nodes_with_placeholders=3,original_edges=2,metadata_links=2,checksum=638491'
    );
    assert.equal(lines.shift(), 'backend,workload,median_ms,min_ms,max_ms');
    for (const backend of ['link-cli', 'indexed-graph']) {
      for (const workload of ['build_7', 'enumerate_100000', 'update_10000']) {
        const [name, operation, ...times] = lines.shift().split(',');
        assert.equal(name, backend);
        assert.equal(operation, workload);
        assert.equal(times.length, 3);
        for (const time of times) {
          assert.match(time, /^\d+\.\d{4}$/u);
        }
        const [median, min, max] = times.map(Number);
        assert.ok(min <= median && median <= max);
      }
    }
    assert.deepEqual(lines, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('preserves external aliases, module paths and unknown methods', () => {
  const source =
    'mod store; use crate::store::{Reader as Input, Writer}; pub fn transfer(r: Input, w: Writer) { w.save(r.fetch()); }';
  const text = translator.translate(source, 'rust', 'python');
  assert.match(text, /from store import Reader as Input/);
  assert.match(text, /from store import Writer/);
  assert.match(text, /w.save\(r.fetch\(\)\)/);
  assert.throws(() => translator.translate('fn bad( {', 'rust', 'python'));
});

it('preserves dependencies even when there are no executable statements', () => {
  for (const [source, expected] of [
    [
      'use network::client::{self, Reader as Source};',
      'from network.client import Reader as Source',
    ],
    ['pub use super::api::Item;', 'from ..api import Item'],
    ['pub mod parser;', 'import parser'],
  ]) {
    assert.ok(
      translator.translate(source, 'rust', 'python').includes(expected)
    );
    assert.ok(
      translator.translateFragment(source, 'rust', 'python').includes(expected)
    );
  }
});

it('links imported methods through multiple translated providers', () => {
  const sources = {
    factory: `pub struct Reader { value: i32 }
      impl Reader {
        pub fn new() -> Self { Self { value: 0 } }
        pub fn insert(&mut self, n: i32) { self.value = n; }
        pub fn copied(&self) -> Self { Self { value: self.value } }
      }`,
    bridge: `use crate::factory::Reader as Input;
      pub fn read(mut r: Input) -> i32 { r.insert(42); r.copied().value }`,
    main: `use crate::bridge::read;
      use crate::factory::Reader;
      fn main() { println!("{}", read(Reader::new())); }`,
  };
  const dir = mkdtempSync(join(tmpdir(), 'ut-providers-'));
  try {
    for (const [id, source] of Object.entries(sources)) {
      writeFileSync(
        join(dir, `${id}.py`),
        translator.translate(source, 'rust', 'python')
      );
    }
    if (translationOnly) {
      return;
    }
    assert.equal(
      execFileSync('python3', ['main.py'], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 5000,
      }),
      '42\n'
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('recovers complete items with their imports around an unsupported declaration', () => {
  const source = [
    'use vendor::{Reader as Input, Writer};',
    'pub fn read(r: Input) { r.lock(); }',
    'custom_declaration!(future_api);',
    'pub fn write(w: Writer) { w.insert(1); }',
  ].join('\n');
  const result = translator.translatePartial(source, 'rust', 'python');
  assert.equal(result.coverage, 0.75);
  assert.equal(result.complete, false);
  assert.deepEqual(
    result.errors.map(({ line, endLine }) => [line, endLine]),
    [[3, 3]]
  );
  assert.match(result.text, /from vendor import Reader as Input/);
  assert.match(result.text, /# custom_declaration!\(future_api\);/);
  assert.match(result.text, /r\.lock\(\)/);
  assert.match(result.text, /w\.insert\(1\)/);
  assert.throws(() => translator.translate(source, 'rust', 'python'));
});

it('retains the local binding for a library API without a Python mapping', () => {
  const text = translator.translate(
    'use std::fs as files; fn load() { files::read_to_string("in"); }',
    'rust',
    'python'
  );
  assert.match(text, /from std import fs as files/u);
  assert.match(text, /files\.read_to_string\("in"\)/u);
});

it('resolves scoped imports and qualified sibling modules independently', () => {
  const text = translator.translate(
    `fn first() -> i32 {use crate::left::read as fetch; fetch() }
     fn second() -> i32 { use crate::right::read as fetch; fetch() }
     fn third() -> i32 { crate::other::read() }`,
    'rust',
    'python'
  );
  for (const [fn, module] of [
    ['first', 'left'],
    ['second', 'right'],
  ]) {
    assert.ok(
      text.includes(
        `def ${fn}():\n    from ${module} import read as fetch\n    return fetch()`
      ),
      text
    );
  }
  assert.match(text, /^import other$/mu);
  assert.match(text, /return other\.read\(\)/u);
  const qualified = translator.translate(
    'fn add() { crate::store::Reader::new().insert(1); }',
    'rust',
    'python'
  );
  assert.match(qualified, /^import store$/mu);
  assert.match(qualified, /store\.Reader\.new\(\)\.insert\(1\)/u);
});

it('preserves imported receivers on fields, constructors and fallible calls', () => {
  const text = translator.translate(
    `use other::Blob;
     struct Boxed { item: Blob }
     impl Boxed { fn add(&mut self, n: i32) { self.item.insert(n); } }
     fn process() {
       Blob::new().insert(3);
       let mut r = Blob::open("x").unwrap();
       r.insert(4);
     }`,
    'rust',
    'python'
  );
  assert.match(text, /self\.item\.insert\(n\)/u);
  assert.match(text, /Blob\.new\(\)\.insert\(3\)/u);
  assert.match(text, /r = Blob\.open\("x"\)\s+r\.insert\(4\)/u);
});
