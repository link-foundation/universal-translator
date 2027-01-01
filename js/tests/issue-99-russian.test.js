import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { translatePair } from '../src/live/translate-pair.js';

const app = (input, allOrNothing = false) =>
  translatePair({
    input,
    from: 'auto',
    to: 'python',
    fragment: true,
    allOrNothing,
  });

it('detects Russian and keeps the direction of each inclusive comparison', () => {
  for (const [word, opposite, ascii, symbol] of [
    ['меньше', 'больше', '<=', '≤'],
    ['больше', 'меньше', '>=', '≥'],
  ]) {
    for (const comparison of [
      `не ${opposite}`,
      `${word} или равно`,
      `${word} либо равно`,
      `${word} или равен`,
      `${word} или равна`,
      ascii,
      symbol,
    ]) {
      const result = app(
        `Если n ${comparison} 1, сделать это:\n  Ничего не делать\n`
      );
      assert.equal(result.detected, 'russian', comparison);
      assert.equal(result.complete, true, comparison);
      assert.equal(result.text, `if n ${ascii} 1:\n    pass\n`, comparison);
    }
  }
});

it('retains a visible Russian gap in place unless strict translation is selected', () => {
  const gap = 'Летать к луне.';
  const input = `Написать 1 и закончить строку.\n${gap}\nНаписать 2 и закончить строку.\n`;
  const result = app(input);
  assert.equal(result.detected, 'russian');
  assert.equal(result.complete, false);
  assert.equal(result.coverage, 2 / 3);
  assert.equal(result.errors.length, 1);
  const [error] = result.errors;
  assert.equal(error.line, 2);
  assert.equal(error.source, `${gap}\n`);
  assert.equal(
    result.text,
    `print(1)\n# untranslated (line 2): ${error.message}\n# ${gap}\nprint(2)\n`
  );
  const strict = app(input, true);
  assert.ok(strict.error);
  assert.equal(strict.text, undefined);
});

it('composes all seven rule stages in one Russian to Python translation', () => {
  const rename = (find, replace, language = 'russian') => [
    { concept: 'Name', field: 'name', find, replace, language },
  ];
  const source = 'Когда n как минимум 1, сделать это:\n  Ничего не делать\n';
  const rules = {
    source: [{ language: 'russian', find: 'Когда', replace: 'Если' }],
    templates: {
      russian: { 'greater-or-equal': ['{left} как минимум {right}'] },
    },
    parsed: rename('n', 'first'),
    generalized: rename('first', 'second'),
    names: [{ find: 'second', replace: 'third' }],
    adapted: rename('third', 'fourth', 'python'),
    output: [{ language: 'python', find: 'fourth', replace: 'count' }],
  };
  const translate = (translator) =>
    translator.translate(source, 'russian', 'python');
  assert.equal(
    translate(createTranslator({ rules })),
    'if count >= 1:\n    pass\n'
  );
  assert.throws(() => translate(createTranslator()));
});
