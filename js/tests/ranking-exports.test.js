import { translationOnly } from './translation-only.js';
import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';

const path = 'js/src/translation/referents.js';
const source = readSource(path);
const forward = (text) => translateTextModule(text, 'javascript', path);
const reverse = (text) => translateTextModule(text, 'rust', 'ranking.rs');
const run = (text) =>
  import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`);

describe('closed record ranking modules', () => {
  it('roundtrips all helpers through nested frequency, confidence, ordering and selection operations', () => {
    const { meta, output } = forward(source);
    const [{ values }] = readModules(meta);
    assert.deepEqual(
      values.map(({ id }) => id),
      [
        'bounded-frequency',
        'minimum-confidence',
        'evidence-order',
        'rank-by-prefix',
      ]
    );
    assert.match(meta, /observation frequency sourceEvidence/u);
    assert.match(meta, /descending lower/u);
    assert.match(meta, /tie ascending/u);
    assert.match(output, /pub fn rank_interpretations\(/u);
    const back = reverse(output);
    assert.equal(back.meta, meta);
    assert.equal(back.output, source);
    assert.equal(forward(back.output).output, output);
    assert.equal(auditSource(path, source).profile, 'evidence-ranking');
    assert.equal(auditSource('ranking.rs', output).status, 'roundtrip');
  });
  it('supports independent fields, evidence sources, scales, comparator keys, diagnostic strings and declaration order', async () => {
    const [freq, score, , rank] = source.trimEnd().split('\n\n');
    const renamed = freq
      .replaceAll('frequency', 'fraction')
      .replaceAll('count', 'wins')
      .replaceAll('total', 'games')
      .replace('4294967295', '100')
      .replace('Invalid corpus observation', 'Invalid results');
    const estimate = score
      .replaceAll('score', 'estimate')
      .replaceAll('context', 'prior')
      .replaceAll('frequency', 'fraction')
      .replaceAll('1000000', '10')
      .replace('sourceEvidence', 'home')
      .replace('targetEvidence', 'away')
      .replace('    prior,', '    fraction(candidate.extra),\n    prior,');
    const compare = `function comparePlayers(left, right) {
  return (
    left.range[1] - right.range[1] ||
    Number(right.exact) - Number(left.exact)
  );
}`;
    const choose = rank
      .replace('rankInterpretations', 'choosePlayers')
      .replaceAll('score(candidate)', 'estimate(candidate)')
      .replaceAll('compareEvidence', 'comparePlayers')
      .replaceAll('roundTrip', 'exact')
      .replaceAll('confidence', 'range')
      .replaceAll('candidate.id', 'candidate.code')
      .replaceAll('candidate.type', 'candidate.teams')
      .replaceAll('candidate.back', 'candidate.games')
      .replace('left.id < right.id', 'right.code < left.code')
      .replace('left.id > right.id', 'right.code > left.code');
    const changed = `${[choose, compare, renamed, estimate].join('\n\n')}\n`;
    const { meta, output } = forward(changed);
    assert.match(meta, /ascending upper/u);
    assert.match(meta, /observation fraction extra/u);
    assert.match(output, /minimum \* 10.0/u);
    assert.match(output, /right.id.cmp\(&left.id\)/u);
    const back = reverse(output);
    assert.equal(back.output, changed);
    if (translationOnly) {
      return;
    }
    const { choosePlayers } = await run(back.output);
    const row = {
      teams: ['club'],
      games: ['played'],
      home: { wins: 5, games: 10 },
      away: null,
      prior: 0.75,
      extra: { wins: 1, games: 4 },
    };
    const list = [
      { code: 'a', ...row },
      { code: 'z', ...row },
      { code: 'x', ...row, extra: null },
    ];
    const result = choosePlayers('played', list);
    assert.deepEqual(
      result.preferred.map((v) => v.code),
      ['z', 'a']
    );
    assert.deepEqual(
      result.candidates.map((v) => v.range),
      [
        [0, 0.3],
        [0, 0.3],
        [0, 0.5],
      ]
    );
    assert.equal(result.preferred[0], result.candidates[0]);
    assert.equal(result.candidates[0].teams, row.teams);
    assert.throws(
      () =>
        choosePlayers('played', [
          { ...list[0], home: { wins: 5, games: 101 } },
        ]),
      /Invalid results/u
    );
  });
  it('rejects altered guards, stale references, shadowing, changed operations and ambiguity', () => {
    for (const bad of [
      source.replace('count > total', 'count >= total'),
      source.replace('4294967295', '0'),
      source.replaceAll('1000000', '9007199254740992'),
      source.replace(
        'frequency(candidate.sourceEvidence)',
        'other(candidate.sourceEvidence)'
      ),
      source.replaceAll('frequency', 'context'),
      source.replace('right.confidence[0]', 'right.confidence[1]'),
      source.replace('ranked[0]', 'ranked[1]'),
      source.replace('Math.min', 'Math.max'),
      source.replace('candidate.back.includes(source)', 'false'),
      source.replace('identifiers.has', 'identifiers.delete'),
      source.replaceAll('roundTrip', 'constructor'),
      `${source}observe();\n`,
    ]) {
      assert.equal(forward(bad), undefined);
    }
    const { output } = forward(source);
    for (const bad of [
      output.replace('count > total', 'count >= total'),
      output.replace('field(&row, "total")', 'field(&row, "count")'),
      output.replace('value.unwrap_or(bound)', 'value.unwrap_or(0.0)'),
      output.replace('item.record.clone()', 'item.record'),
      output.replace('ranked[0]', 'ranked[1]'),
      output.replace('left.id.cmp(&right.id)', 'left.id.cmp(&left.id)'),
      output.replace('Rc<RefCell<Record>>', 'Record'),
    ]) {
      assert.equal(reverse(bad), undefined);
    }
  });
});
