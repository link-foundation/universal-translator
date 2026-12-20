import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { translateModule } from '../../experiments/issue-32/translate-source.mjs';
import { parseModule } from '../../experiments/issue-32/source-obligations.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { createGrammarTranslator } from '../src/translator.js';
import { parseLinks } from '../src/meta/links.js';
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
    const module = parseLinks(recovered.meta)[0];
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
