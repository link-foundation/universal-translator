import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { meaningDifference } from '../src/meta/tree.js';

const translator = createTranslator();
const shared =
  'const xs = [1, 2]; const ys = xs; const zs = ys; zs[0] = 7; console.log(xs[0]);';

it('stores through a shared chain without rebinding the owner', () => {
  const expected = translator.toMeta(
    'const xs = [1, 2]; xs[0] = 7; console.log(xs[0]);',
    'javascript'
  );
  for (const [from, source] of [
    ['javascript@es6', shared],
    ['python@3.12', 'xs = [1, 2]\nys = xs\nys[0] = 7\nprint(xs[0])'],
    [
      'javascript',
      'const xs = [1, 2]; const ys = xs; xs[0] = 7; console.log(ys[0]);',
    ],
  ]) {
    const meta = translator.toMeta(source, from);
    expect(meaningDifference(expected, meta)).toBeUndefined();
    expect(meta.main.statements[0].mutable).toBe(false);
    expect(meta.main.statements[0].elementsAssigned).toBe(true);
    for (const target of ['php@5', 'rust', 'cpp', 'swift', 'python']) {
      const output = translator.translate(source, from, target);
      expect(
        meaningDifference(expected, translator.toMeta(output, target))
      ).toBeUndefined();
      expect(output).not.toContain('ys');
      if (target === 'rust') {
        expect(output).toContain('let mut xs');
      }
    }
  }
});

it('materializes independent PHP array values without sharing their writes', () => {
  const source =
    '<?php $xs = array(1, 2); $ys = $xs; $ys[0] = 7; echo $xs[0] . "\\n";';
  const output = translator.translate(source, 'php@5', 'javascript');
  expect(output).toContain('const ys = [1, 2];');
  expect(output).toContain('ys[0] = 7;');
  expect(output).toContain('console.log(xs[0]);');
});

it('does not redirect stores through a detached binding or replay a stale initializer', () => {
  const source =
    'let xs = [1, 2]; const ys = xs; xs = [8, 9]; ys[0] = 7; console.log(xs[0]);';
  const written = translator.translate(source, 'javascript', 'python');
  expect(written).toContain('utarray0 = [8, 9]');
  expect(written).toContain('xs[0] = 7');
  expect(written).toContain('print(utarray0[0])');
  const changed =
    '<?php $xs = [1, 2]; $xs[0] = 4; $ys = $xs; echo $ys[0] . "\\n";';
  expect(translator.translate(changed, 'php', 'php')).toContain('$ys = $xs;');
  expect(() =>
    translator.toMeta(source.replace('let', 'const'), 'javascript')
  ).toThrow('Cannot reassign constant');
});

it('keeps earlier stores visible through the original allocation across rebinding', () => {
  const source =
    'let xs = [1, 2]; const utarray0 = xs; utarray0[0] = 7; console.log(xs[0]); xs = [8, 9]; console.log(utarray0[0]); console.log(xs[0]);';
  const expected =
    'const xs = [1, 2]; xs[0] = 7; console.log(xs[0]); const utarray1 = [8, 9]; console.log(xs[0]); console.log(utarray1[0]);';
  const written = translator.translate(source, 'javascript', 'php');
  expect(
    meaningDifference(
      translator.toMeta(expected, 'javascript'),
      translator.toMeta(written, 'php')
    )
  ).toBeUndefined();
});
