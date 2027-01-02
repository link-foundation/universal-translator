import { translationOnly } from './translation-only.js';
import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import * as original from '../src/translation/source-spans.js';

const jsPath = 'js/src/translation/source-spans.js';
const rsPath = 'rust/src/source_spans.rs';
const js = readSource(jsPath);
const rs = readSource(rsPath);
const forward = (text) => translateTextModule(text, 'javascript', jsPath);
const reverse = (text) => translateTextModule(text, 'rust', rsPath);

const load = (text) =>
  import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`);

describe('half-open interval operations', () => {
  it('roundtrips complete modules with distinct offset tables and record conventions', () => {
    for (const [path, source, translate, back, ids] of [
      [
        jsPath,
        js,
        forward,
        reverse,
        [
          'utf16-byte-offsets',
          'merge-intervals',
          'subtract-intervals',
          'indexed-lines',
          'remap-indexed-intervals',
        ],
      ],
      [
        rsPath,
        rs,
        reverse,
        forward,
        [
          'offset-pair',
          'merge-named-intervals',
          'subtract-named-intervals',
          'line-record',
          'ecmascript-utf8-lines',
          'remap-named-intervals',
        ],
      ],
    ]) {
      const { meta, output } = translate(source);
      assert.deepEqual(
        readModules(meta)[0].values.map(({ id }) => id),
        ids
      );
      const returned = back(output);
      assert.equal(returned.meta, meta);
      assert.equal(returned.output, source);
      const row = auditSource(path, source);
      assert.equal(row.status, 'roundtrip', row.reason);
      assert.equal(row.profile, 'half-open-intervals');
    }
  });
  it('resolves renamed dependencies in a reordered subset', () => {
    const source = `${js
      .split('\n\n')
      .slice(1, 3)
      .reverse()
      .join('\n\n')
      .replaceAll('mergeSpans', 'combineRanges')
      .replaceAll('subtractSpans', 'clipRanges')
      .replaceAll('spans', 'ranges')
      .replaceAll('excluded', 'cutsToSkip')}\n`;
    const { meta, output } = forward(source);
    assert.match(meta, /merge combine-ranges/u);
    assert.match(output, /let cuts = combine_ranges\(cuts_to_skip\);/u);
    assert.equal(reverse(output).output, source);
  });
  it('keeps strict intersections separate from adjacent ranges', async () => {
    const changed = rs.replace('start <= last', 'start < last');
    const { meta, output } = reverse(changed);
    assert.match(meta, /overlap overlap-only/u);
    assert.match(reverse(rs).meta, /overlap touch-or-overlap/u);
    assert.equal(forward(output).output, changed);
    if (translationOnly) {
      return;
    }
    const { merge } = await load(output);
    const adjacent = [
      [1, 4],
      [4, 9],
    ];
    assert.deepEqual(merge(adjacent), adjacent);
    assert.deepEqual(original.mergeSpans(adjacent), [[1, 9]]);
  });
  it('runs translated merges, exclusions, Unicode line indexing and remapping', async () => {
    const { output } = reverse(rs);
    if (translationOnly) {
      return;
    }
    const translated = await load(output);
    const spans = [
      [4, 7],
      [2, 4],
      [12, 14],
      [3, 5],
      [0, 0],
      [8, 6],
    ];
    const cuts = [
      [5, 6],
      [1, 3],
      [6, 7],
      [13, 17],
    ];
    const input = JSON.stringify([spans, cuts]);
    assert.deepEqual(translated.merge(spans), [
      [2, 7],
      [12, 14],
    ]);
    assert.deepEqual(translated.subtract(spans, cuts), [
      [4, 5],
      [3, 4],
      [12, 13],
      [3, 5],
    ]);
    assert.equal(JSON.stringify([spans, cuts]), input);
    for (const text of ['', '   😃\r\n\té\n', '\u3000字\r']) {
      assert.deepEqual(translated.lines(text), original.spanLines(text));
    }
    const spaces = '\ufeffx\n\u0085x';
    assert.deepEqual(translated.lines(spaces), original.spanLines(spaces));
    assert.deepEqual(
      original.spanLines(spaces).map((row) => row.indent),
      [3, 0]
    );
    const before = translated.lines('   abc\r\nmiss\n  dé\nmore');
    const after = translated.lines('\tdé\n  a');
    const positions = [2, undefined, 1, 0];
    assert.deepEqual(translated.remap([[0, 50]], before, after, positions), [
      [1, 4],
      [7, 8],
    ]);
  });
  it('rejects capture, stale references, mismatched types, added statements and altered semantics', () => {
    for (const bad of [
      js.replace('mergeSpans(result)', 'byteOffsets(result)'),
      js.replaceAll('byteOffsets', 'offsets'),
      js.replaceAll('spans', 'result'),
      js.replace('start <= last', 'start > last'),
      js.replace('return offsets;', 'throw offsets;'),
      `${js}stop();\n`,
    ]) {
      assert.equal(forward(bad), undefined);
    }
    for (const bad of [
      rs.replaceAll('Span', 'Option'),
      rs.replace('Vec<Line>', 'Vec<Other>'),
      rs.replace('start <= last', 'start > last'),
      rs.replace('text.trim_start_matches(space)', 'text.trim()'),
      rs.replace('merge(excluded)', 'unknown(excluded)'),
    ]) {
      assert.equal(reverse(bad), undefined);
    }
  });
});

it('retains Unicode White_Space for sources that use Rust trim_start', async () => {
  const unicode = rs
    .replace(/ {4}\/\/ Match ECMAScript[^\n]+\n {4}let space = [^\n]+\n/u, '')
    .replace('trim_start_matches(space)', 'trim_start()');
  const { output, meta } = reverse(unicode);
  assert.match(meta, /\butf8-lines\b/u);
  assert.equal(forward(output).output, unicode);
  if (!translationOnly) {
    const translated = await load(output);
    assert.deepEqual(
      translated.lines('\ufeffx\n\u0085x').map((row) => row.indent),
      [0, 2]
    );
  }
});
