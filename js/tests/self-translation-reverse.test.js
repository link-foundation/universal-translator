import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'test-anywhere';
import { derivedModules } from '../../experiments/issue-32/module-paths.mjs';
import { parseModule } from '../../experiments/issue-32/source-obligations.mjs';
import { translateStaticModule } from '../../experiments/issue-32/static-module.mjs';
import {
  reverseStaticModule,
  arithmeticExports,
  inputs,
} from '../../experiments/issue-57-session/self-translation.mjs';

import { createGrammarTranslator } from '../src/translator.js';

const translator = createGrammarTranslator();
const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const forward = (source) =>
  translateStaticModule(parseModule(source, 'module.js'), translator);
const reverse = (source) => reverseStaticModule(source, translator);
const load = (source) =>
  import(
    `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  );

describe('bidirectional engine translation', () => {
  it('runs the JS recovered from each independent Rust module and regenerates both ways', async () => {
    for (const [js, rs] of derivedModules) {
      const original = await import(new URL(js, root).href);
      const recovered = reverse(read(rs));
      const actual = await load(recovered);
      assert.deepEqual(Object.keys(actual), Object.keys(original));
      for (const name of Object.keys(original)) {
        assert.deepEqual(actual[name], original[name]);
        assert.ok(Object.isFrozen(actual[name]));
      }
      assert.equal(forward(recovered), read(rs));
      assert.equal(reverse(forward(read(js))), recovered);
    }
  });

  it('preserves string values and rejects changed bounds, expressions and extra items', async () => {
    const rust = forward(
      String.raw`export const WORDS = Object.freeze(['\u0000', 'a"b', '\u{1f680}']);`
    );
    assert.deepEqual((await load(reverse(rust))).WORDS, [
      '\u0000',
      'a"b',
      '\u{1f680}',
    ]);
    for (const invalid of [
      `//! comment\u2028run()\n${rust}`,
      rust.replace('; 3', '; 2'),
      rust.replace('"\\u{0}"', 'read()'),
      `${rust}fn other() {}\n`,
    ]) {
      assert.equal(reverse(invalid), undefined);
    }
  });

  it('checks project arithmetic exports against the upstream grammar and executes their round trips', async () => {
    for (const { name, fragment, rust, original } of arithmeticExports(
      translator
    )) {
      const returned = translator.translateFragment(rust, 'rust', 'javascript');
      const expected = translator.toMeta(fragment, 'javascript').functions;
      assert.equal(expected[0].body.statements[0].value.operator, name);
      assert.deepEqual(translator.toMeta(rust, 'rust').functions, expected);
      assert.deepEqual(
        translator.toMeta(returned, 'javascript').functions,
        expected
      );
      const actual = await load(`export ${returned}`);
      for (const [a, b] of inputs) {
        assert.equal(actual[name](a, b), original(a, b));
      }
    }
  });
});
