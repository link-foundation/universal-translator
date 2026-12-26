import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';

const js = 'js/src/translation/corpus-frequencies.js';
const rust = 'rust/src/corpus_frequencies.rs';
const source = readSource(js);
const port = readSource(rust);
const forward = (input, load) =>
  translateTextModule(input, 'javascript', js, load);
const reverse = (input, load) => translateTextModule(input, 'rust', rust, load);

describe('frequency modules with a checked data dependency', () => {
  it('derives each complete repository module from the other through identical Links', () => {
    const result = forward(source);
    assert.ok(result);
    const back = reverse(port);
    assert.equal(result.output, port);
    assert.equal(back.output, source);
    assert.equal(result.meta, back.meta);
    const [tree] = readModules(result.meta);
    assert.deepEqual(
      tree.values.map(({ id }) => id),
      ['frequency-tables', 'count-or-zero', 'positive-form-counts']
    );
    for (const path of [js, rust]) {
      assert.equal(
        auditSource(path, readSource(path)).profile,
        'frequency-tables'
      );
    }
  });

  it('accepts different table keys, functions and paired parameter names', () => {
    const changed = source
      .replaceAll('frequencies', 'observations')
      .replaceAll('languageTasks', 'taskTotals')
      .replaceAll('readingCounts', 'findTotals')
      .replaceAll('phrase', 'query');
    const load = (path) => {
      assert.equal(path, 'data/translation/corpus-observations.json');
      return '{"code":{"taskTotals":{"x":4}},"prose":{"readings":{"item":[{"forms":["red"],"counts":{"a":1}}]}}}';
    };
    const { output, meta } = forward(changed, load);
    assert.match(output, /pub\(crate\) fn find_totals/u);
    assert.match(output, /task_totals: HashMap/u);
    assert.match(output, /form == query/u);
    assert.match(meta, /task-totals/u);
    assert.equal(reverse(output, load).output, changed);
  });

  it('refuses incomplete schema, inconsistent data, changed guards or captures', () => {
    for (const input of [
      source.replace('Object.hasOwn(table, id)', 'id in table'),
      source.replace('count > 0', 'count >= 0'),
      source.replace('entry.counts[meaning]', 'entry.counts[id]'),
      source.replace('const groups = frequencies.', 'const groups = other.'),
      source.replace('languageTasks', 'other'),
      source.replace('frequencies.json', '../sample.json'),
      source.replaceAll('phrase', 'groups'),
      source.replaceAll('frequencies', 'id'),
      `${source
        .slice(0, source.indexOf('export function readingCounts'))
        .trimEnd()}\n`,
      source.slice(source.indexOf('export function codeTaskFrequency')),
    ]) {
      assert.equal(forward(input), undefined, input);
    }
    for (const input of [
      port.replace('unwrap_or(0)', 'unwrap_or(1)'),
      port.replace('count > 0', 'count >= 0'),
      port.replace('.prose', '.other'),
      port.replaceAll('language_tasks', 'different_field'),
      port.replace('language_tasks:', 'different_field:'),
      port.replace('Vec<String>', 'String'),
    ]) {
      assert.equal(reverse(input), undefined, input);
    }
    for (const value of [-1, 0.5, 4294967296, '1', null]) {
      const bad = () =>
        JSON.stringify({
          code: { languageTasks: { p: value } },
          prose: { readings: {} },
        });
      assert.equal(forward(source, bad), undefined);
      assert.equal(reverse(port, bad), undefined);
    }
  });

  it('checks nested records, lossless unsigned spellings and the relative import root', () => {
    const raw =
      '{"code":{"languageTasks":{"js":1}},"prose":{"readings":{"item":[{"forms":["red"],"counts":{"a":1}}]}}}';
    for (const data of [
      raw.replace('["red"]', '[false]'),
      raw.replace('["red"]', '"red"'),
      raw.replace('"a":1', '"a":-1'),
      raw.replace('"a":1', '"a":1.0'),
      raw.replace('"a":1', '"a":0,"a":1'),
      raw.replace('"a":1', '"a":4294967296'),
      raw.replace('"counts"', '"other"'),
      raw.replace('"item"', '"\\ud800"'),
    ]) {
      assert.equal(
        forward(source, () => data),
        undefined
      );
      assert.equal(
        reverse(port, () => data),
        undefined
      );
    }
    assert.equal(
      translateTextModule(source, 'javascript', 'js/src/module.js'),
      undefined
    );
    assert.equal(
      translateTextModule(port, 'rust', 'rust/src/other/mod.rs'),
      undefined
    );
    const load = () => raw.replace('"a":1', '"a":4294967295');
    assert.equal(reverse(port, load).output, source);
  });
});
