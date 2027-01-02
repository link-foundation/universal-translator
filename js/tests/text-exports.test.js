import { translationOnly } from './translation-only.js';
import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { translateModule } from '../../experiments/issue-32/translate-source.mjs';
import { parseModule } from '../../experiments/issue-32/source-obligations.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { createGrammarTranslator } from '../src/translator.js';
import { objpakRuntime } from '../src/formal/objpak-runtime.js';
import vocabulary from '../src/natural/sources-vocabulary.js';

const read = (file) =>
  readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const translator = createGrammarTranslator();
const load = (text) =>
  import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`);

describe('closed text modules through nested Links', () => {
  it('exports the entire vocabulary and reproduces its comments and contents', () => {
    const path = 'js/src/natural/sources-vocabulary.js';
    const js = read(path);
    const rs = translateModule(js, parseModule(js, path), translator);
    assert.ok(rs);
    const recovered = translateTextModule(rs, 'rust');
    assert.equal(recovered.output, js);
    const module = readModules(recovered.meta)[0];
    const binding = module.values.at(-1);
    assert.equal(binding.id, 'static-text-export');
    assert.equal(binding.values[0].id, 'default');
    assert.equal(binding.values[1].values[0].id, vocabulary);
    assert.equal(
      auditSource(path, js, translator).profile,
      'static-text-export'
    );
  });

  it('reads every Rust Objpak helper and executes the recovered JavaScript exports', async () => {
    const path = 'rust/src/formal/objpak_runtime.rs';
    const rs = read(path);
    const recovered = translateTextModule(rs, 'rust');
    assert.ok(recovered);
    if (!translationOnly) {
      const actual = await load(recovered.output);
      assert.deepEqual(
        Object.keys(actual).sort(),
        Object.keys(objpakRuntime)
          .map((id) => id.toUpperCase())
          .sort()
      );
      for (const [name, value] of Object.entries(objpakRuntime)) {
        assert.equal(actual[name.toUpperCase()], value);
      }
    }
    const forward = translateTextModule(recovered.output, 'javascript');
    assert.equal(forward.meta, recovered.meta);
    assert.equal(forward.output, rs);
    assert.equal(
      auditSource(path, rs, translator).profile,
      'static-text-export'
    );
  });

  it('distinguishes content resembling a Rust delimiter from actual code', () => {
    const value = 'a "##;\nprintln!("💡");\n"### in a value';
    const source = `export const WORD = ${JSON.stringify(value)};\nexport const EMPTY = "";\n`;
    const rs = translateTextModule(source, 'javascript').output;
    assert.ok(rs.includes('r####"'));
    assert.equal(translateTextModule(rs, 'rust').output, source);
    assert.equal(translateTextModule(`${rs}fn foo() {}\n`, 'rust'), undefined);
  });

  it('rejects imports, accessors, extra code, name collisions and lossy string conversions', () => {
    const a = 'export const WORD = "text";\n';
    for (const js of [
      `import './side-effect.js';\n${a}`,
      'export default getText();\n',
      'export const WORD = data.text;\n',
      'export const DEFAULT = "a";\n',
      `${a}${a}`,
      `${a}alert(1);\n`,
      'export default "\\ud800";\n',
      'export default "a\\rb";\n',
      `export default "\\"${'#'.repeat(255)}";\n`,
    ]) {
      assert.equal(translateTextModule(js, 'javascript'), undefined);
    }
    for (const rs of [
      'pub(crate) const WORD: &str = r##"x"##; unsafe {}\n',
      'pub(crate) const WORD: &str = r##"x"###;\n',
      'pub(crate) const WORD: &str = r##"x";\n',
    ]) {
      assert.equal(translateTextModule(rs, 'rust'), undefined);
    }
  });
});

describe('text tables through nested Links', () => {
  it('translates the generated scalar keywords in declaration order', async () => {
    const path = 'js/src/meta/scalar-keywords.js';
    const js = read(path);
    const forward = translateTextModule(js, 'javascript');
    assert.ok(forward);
    assert.equal(forward.profile, 'text-table-export');
    assert.equal(
      translateModule(js, parseModule(js, path), translator),
      forward.output
    );
    assert.equal(auditSource(path, js, translator).profile, forward.profile);
    const recovered = translateTextModule(forward.output, 'rust');
    assert.equal(recovered.meta, forward.meta);
    assert.equal(recovered.output, js);
    if (!translationOnly) {
      const { scalarKeywords } = await load(recovered.output);
      const table = readModules(recovered.meta)[0].values.at(-1);
      assert.deepEqual(
        table.values
          .slice(1)
          .map((pair) => pair.values.map((field) => field.id)),
        Object.entries(scalarKeywords)
      );
    }
  });

  it('preserves single-quoted text without changing key order or accepting effects', () => {
    const table = (body) => `export const texts = {\n  ${body}\n};\n`;
    const js = table("z: 'a\\'b\\\\c\\n\"##💡',\n  a: '',");
    const forward = translateTextModule(js, 'javascript');
    assert.ok(forward);
    assert.equal(translateTextModule(forward.output, 'rust').output, js);
    for (const body of [
      "z: 'one',\n  z: 'two',",
      "a: 'one',\n  b: `two`,",
      "a: 'one',\n  [b]: 'two',",
      "a: 'one',\n  __proto__: 'two',",
      "a: 'one',\n  b: call(),",
    ]) {
      assert.equal(translateTextModule(table(body), 'javascript'), undefined);
    }
  });

  it('reconstructs the ordered ontology documents and their binding', async () => {
    const path = 'js/src/meta/ontology-sources.js';
    const js = read(path);
    const rs = translateModule(js, parseModule(js, path), translator);
    assert.ok(rs);
    const recovered = translateTextModule(rs, 'rust');
    assert.equal(recovered.profile, 'text-table-export');
    assert.equal(recovered.output, js);
    const table = readModules(recovered.meta)[0].values.at(-1);
    assert.equal(table.id, 'text-table-export');
    assert.equal(table.values[0].id, 'ontology-sources');
    if (!translationOnly) {
      const { ontologySources } = await load(recovered.output);
      assert.deepEqual(
        table.values.slice(1).map((pair) => pair.values.map((item) => item.id)),
        Object.entries(ontologySources)
      );
    }
    assert.equal(auditSource(path, js, translator).profile, recovered.profile);
  });

  it('keeps canonical literal tables distinct from accessors and effects', () => {
    const table = (body) => `export const texts = {\n${body}\n};\n`;
    const js = table('  "one": "a\\"##",\n  "two": "",');
    const result = translateTextModule(js, 'javascript');
    assert.ok(result.output.includes('r###"'));
    assert.equal(translateTextModule(result.output, 'rust').output, js);
    assert.equal(
      translateTextModule(`${result.output}fn act() {}\n`, 'rust'),
      undefined
    );
    for (const body of [
      '  "b": "second",\n  "a": "first",',
      '  "a": "one",\n  "a": "two",',
      '  "__proto__": "object",',
      '  "1": "numeric",',
      '  "a": call(),',
      '  get a() { return "name"; },',
      '  ["a"]: "computed",',
      '  ...other,',
    ]) {
      assert.equal(translateTextModule(table(body), 'javascript'), undefined);
    }
  });
});

describe('ordered template tables through nested Links', () => {
  it('preserves every runtime, its original enumeration order and comments', async () => {
    const path = 'js/src/formal/objpak-runtime.js';
    const js = read(path);
    const forward = translateTextModule(js, 'javascript');
    assert.ok(forward);
    const recovered = translateTextModule(forward.output, 'rust');
    assert.equal(recovered.meta, forward.meta);
    assert.equal(recovered.output, js);
    const table = readModules(recovered.meta)[0].values.at(-1);
    assert.equal(table.id, 'template-table-export');
    assert.deepEqual(
      table.values.slice(1).map((pair) => pair.values.map((field) => field.id)),
      Object.entries(objpakRuntime)
    );
    if (!translationOnly) {
      const actual = await load(recovered.output);
      assert.deepEqual(
        Object.entries(actual.objpakRuntime),
        Object.entries(objpakRuntime)
      );
    }
    assert.equal(auditSource(path, js, translator).profile, table.id);
  });

  it('round-trips escapes and rejects dynamic expressions and duplicate fields', () => {
    const table = (body) => `export const texts = {\n  ${body}\n};\n`;
    const js = table('z: `\\${name} \\` \\\\ "##💡`,\n  a: ``,');
    const result = translateTextModule(js, 'javascript');
    assert.ok(result);
    assert.equal(translateTextModule(result.output, 'rust').output, js);
    for (const body of [
      'a: `${effect()}`,',
      'a: `one`,\n  a: `two`,',
      'a: `one`,\n  "b": "two",',
      'a: `one`,\n  [b]: `two`,',
      'a: `one`,\n  __proto__: `two`,',
      'a: `one`,\n  b() {},',
    ]) {
      assert.equal(translateTextModule(table(body), 'javascript'), undefined);
    }
  });
});
