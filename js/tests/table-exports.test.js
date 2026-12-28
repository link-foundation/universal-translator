import { translationOnly } from './translation-only.js';
import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';

const path = 'rust/src/natural/levels.rs';
const source = readSource(path);
const reverse = (text) => translateTextModule(text, 'rust', path);
const forward = (text) => translateTextModule(text, 'javascript', 'queries.js');
const run = (text) =>
  import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`);

describe('closed, ordered lookup tables', () => {
  it('retains ordered declarations, visibility, comments and typed dependencies', () => {
    const { meta, output } = reverse(source);
    const [{ values }] = readModules(meta);
    assert.deepEqual(
      values.slice(1).map((item) => item.values[1].id),
      [
        'enumeration',
        'tagged-record',
        'record-table',
        'first-index-or-last',
        'first-containing-index',
        'pair-table',
        'pair-table',
        'first-pair',
        'first-pair',
        'first-inverse-pair',
      ]
    );
    assert.match(
      meta,
      /first-inverse-pair operator-of-template key BINARY UNARY/u
    );
    const back = forward(output);
    assert.equal(back.meta, meta);
    assert.equal(back.output, source);
    const result = auditSource(path, source);
    assert.equal(result.status, 'roundtrip');
    assert.equal(result.profile, 'ordered-table-lookups');
  });
  it('searches by name or member with distinct defaults and first-match precedence', async () => {
    const { output } = reverse(source);
    if (translationOnly) {
      return;
    }
    const api = await run(output);
    assert.deepEqual(Object.keys(api), [
      'Associativity',
      'LEVELS',
      'Level',
      'binaryTemplate',
      'levelIndex',
      'levelOfTemplate',
      'operatorOfTemplate',
      'unaryTemplate',
    ]);
    assert.equal(api.levelIndex('comparison'), 4);
    assert.equal(api.levelIndex('missing'), 9);
    assert.equal(api.levelOfTemplate('greater-or-equal'), 4);
    assert.equal(api.levelOfTemplate('missing'), undefined);
    assert.equal(api.binaryTemplate('realDivide'), 'real-divide');
    assert.equal(api.operatorOfTemplate('divide'), 'divide');
    assert.equal(api.operatorOfTemplate('not'), 'not');
    assert.equal(api.unaryTemplate('divide'), undefined);
    assert.equal(api.LEVELS[3].associativity, api.Associativity.Prefix);
    assert.ok(api.LEVELS[3] instanceof api.Level);
    assert.throws(() => api.LEVELS[0].templates.push('x'), TypeError);
    assert.throws(() => {
      api.LEVELS[0].name = 'changed';
    }, TypeError);
  });
  it('translates independent pair tables with repeated keys in either direction', async () => {
    const rust = `const FRUIT: [(&str, &str); 2] = [("fig", "black"), ("fig", "green")];

pub fn skin_color(fruit: &str) -> Option<&'static str> {
    FRUIT
        .iter()
        .find(|(name, _)| *name == fruit)
        .map(|(_, key)| *key)
}
`;
    const { output } = reverse(rust);
    if (!translationOnly) {
      const api = await run(output);
      assert.equal(api.skinColor('fig'), 'black');
      assert.equal(api.skinColor('pear'), undefined);
    }
    const changed = output.replace('black', 'purple');
    const result = forward(changed);
    assert.equal(result.output, rust.replace('black', 'purple'));
    assert.equal(reverse(result.output).output, changed);
  });
  it('rejects invalid variants, stale fields, shadowing, changed lookup order and extraneous statements', () => {
    for (const bad of [
      source.replace('Associativity::Left', 'Associativity::Wrong'),
      source.replace('level.name', 'level.field'),
      source.replace('level.name == name', 'level.name != name'),
      source
        .replace('BINARY.iter()', 'NOTHING.iter()')
        .replace('UNARY.iter()', 'NOTHING.iter()'),
      source.replace('(&str, &str); 15', '(&str, &str); 11'),
      source.replace('unwrap_or(LEVELS.len() - 1)', 'unwrap_or(0)'),
      source.replaceAll('Associativity', 'Object'),
      source
        .replace('operator: &str', 'name: &str')
        .replace('== operator', '== name'),
      `${source}fn unrelated() {}\n`,
    ]) {
      assert.equal(reverse(bad), undefined);
    }
    const { output } = reverse(source);
    for (const bad of [
      output.replace('.find(', '.findLast('),
      output.replace('Object.freeze([...templates])', 'templates'),
      output.replace('index < 0', 'index <= 0'),
      `${output}run();\n`,
    ]) {
      assert.equal(forward(bad), undefined);
    }
  });
});
