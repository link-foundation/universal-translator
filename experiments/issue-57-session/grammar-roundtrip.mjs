import assert from 'node:assert/strict';
import { grammarConcrete } from '../../js/src/grammar/concrete.js';
import { mergeGrammarSyntax } from '../../js/src/grammar/roundtrip.js';
import { reconstructConcrete } from '../../js/src/translation/concrete-syntax.js';

const source = '🦊\r\n\uFEFFa';
const syntax = (id, ranges) =>
  grammarConcrete(
    source,
    'example',
    {
      ok: true,
      tree: {
        type: 'node',
        kind: id,
        start: 0,
        end: 10,
        children: ranges.map(([start, end]) => ({ type: 'token', start, end })),
      },
    },
    [{ id }]
  );
const one = syntax('one', [[0, 10]]);
const two = syntax('two', [
  [0, 4],
  [6, 10],
]);
const merged = mergeGrammarSyntax([one, two]);
assert.equal(reconstructConcrete(merged), source);
assert.deepEqual(
  merged.children.map(({ leaves }) => leaves),
  [
    [0, 0],
    [0, 1],
    [0, 2],
  ]
);
assert.equal(merged.readings[1].children[1].kind, 'Trivia');
assert.deepEqual(
  merged.productions.map(({ reading }) => reading),
  [0, 1]
);
assert.throws(() => mergeGrammarSyntax([]), /at least one/u);
assert.throws(
  () => mergeGrammarSyntax([one, { ...two, end: 9 }]),
  /same source/u
);
assert.throws(
  () =>
    mergeGrammarSyntax([
      { ...one, children: [{ ...one.children[0], end: 8 }] },
    ]),
  /leaf span/u
);
