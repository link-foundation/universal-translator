import { translationOnly } from './translation-only.js';
import { execFileSync } from 'node:child_process';
import { expect, it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';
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
  expect(translator.translate(changed, 'php', 'php')).toContain(
    '$ys = [$xs[0], $xs[1]];'
  );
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

it('writes growth through a typed alias across registered target editions', () => {
  const source =
    'const xs = [1, 2]; const ys = xs; ys.push(7); console.log(xs.length);';
  const meta = translator.toMeta(source, 'javascript');
  expect(meta.main.statements[1].kind).toBe('ArrayAppend');
  expect(meta.main.statements[1].array.name).toBe('xs');
  for (const { id, versions = [] } of translator.languages()) {
    for (const to of [id, ...versions.map((v) => `${id}@${v.version}`)]) {
      const check = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      expect(check.differences).toEqual([]);
    }
  }
});

it('observes growth in order through aliases of a detached allocation', () => {
  const source =
    'xs = [1, 2]\nys = xs\nzs = ys\nprint(len(xs))\nxs = [8, 9]\nzs.append(ys[0])\nprint(len(ys))\nprint(ys[2])\nprint(len(xs))';
  const output = translator.translate(source, 'python', 'javascript');
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-e', output], { encoding: 'utf8' })
    ).toBe('2\n3\n1\n2\n');
  }
});

it('keeps conditional stores and appends on the original allocation', () => {
  const source =
    'const xs = [1, 2]; const ys = xs; if (ys[0] === 1) { ys[0] = 7; if (xs[0] === 7) ys.push(ys[0]); } else { ys[0] = 5; } console.log(xs[0]); console.log(xs.length);';
  const direct = source.replace('const ys = xs; ', '').replaceAll('ys', 'xs');
  const expected = translator.toMeta(direct, 'javascript');
  for (const target of ['php', 'python']) {
    const output = translator.translate(source, 'javascript', target);
    expect(output).not.toContain('ys');
    expect(
      meaningDifference(expected, translator.toMeta(output, target))
    ).toBeUndefined();
  }
});

it('leaves unproven and incompatible alias calls unresolved', () => {
  for (const effect of [
    'ys.push("a");',
    'ys.push(3, 4);',
    'if (true) ys.push("a");',
    'if (true) { const zs = ys; ys.push(3); }',
    'other(ys); ys.push(3);',
  ]) {
    const source = `const xs = [1, 2]; const ys = xs; ${effect} console.log(xs.length);`;
    expect(() =>
      translator.translate(source, 'javascript', 'python')
    ).toThrow();
  }
});

it('respects PHP copies before and after conditional stores', () => {
  const before = String.raw`<?php $xs = [1, 2]; $ys = $xs; if ($xs[0] === 1) { $ys[0] = 7; } echo $xs[0] . "\n"; echo $ys[0] . "\n";`;
  const after = String.raw`<?php $xs = [1, 2]; if ($xs[0] === 1) { $xs[0] = 7; } $ys = $xs; $xs[0] = 5; $zs = $ys; $ys[1] = 3; echo $zs[1] . "\n"; echo $ys[0] . "\n";`;
  expect(translator.translate(before, 'php', 'javascript')).toContain(
    'const ys = [1, 2];'
  );
  const output = translator.translate(after, 'php', 'javascript');
  expect(output).toContain('const ys = [xs[0], xs[1]];');
  expect(output).toContain('const zs = [ys[0], ys[1]];');
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-e', output], { encoding: 'utf8' })
    ).toBe('2\n7\n');
  }
});

it('counts only executed append sites across both conditional branches', () => {
  const source =
    'const xs = [1, 2]; const ys = xs; if (ys[0] === 1) { ys[0] = 7; if (xs[0] === 7) ys.push(ys[0]); } else { ys.push(5); } console.log(xs[0]); console.log(xs.length);';
  const expected =
    'const xs = [1, 2, 0, 0]; let utcount0 = 2; if (xs[0] === 1) { xs[0] = 7; if (xs[0] === 7) { xs[utcount0] = xs[0]; utcount0 = utcount0 + 1; } } else { xs[utcount0] = 5; utcount0 = utcount0 + 1; } console.log(xs[0]); console.log(utcount0);';
  const read = (text) => translator.toMeta(text, 'javascript');
  expect(meaningDifference(read(expected), read(source))).toBeUndefined();
  for (const [input, stdout] of [
    [source, '7\n3\n'],
    [source.replace('=== 7', '=== 9'), '7\n2\n'],
    [source.replace('[1, 2]', '[4, 2]'), '4\n3\n'],
  ]) {
    const output = translator.translate(input, 'javascript', 'javascript');
    if (!translationOnly) {
      expect(
        execFileSync(process.execPath, ['-e', output], { encoding: 'utf8' })
      ).toBe(stdout);
    }
  }
});

it('leaves storage alone when the unused suffix might be observed or the cursor name is taken', () => {
  for (const extra of [
    'const UTCOUNT0 = 9;',
    'console.log(xs[2]);',
    'console.log(xs);',
    'xs[2] = 3;',
  ]) {
    const source = `const xs = [1, 2]; xs[0] = 7; if (xs[0] === 7) xs.push(5); ${extra} console.log(xs.length);`;
    const { statements } = translator.toMeta(source, 'javascript').main;
    expect(statements.at(-1).value.kind).toBe('Length');
    expect(statements[0].value.elements.length).toBe(2);
  }
});

it('resolves aliases and PHP copies across scalar branch conditions', () => {
  const source =
    'const xs = [1, 2]; const ys = xs; const flag = ys[0] === 1; if (flag) { ys[0] = 7; ys.push(5); } console.log(xs[0]); console.log(xs.length);';
  const direct = source.replace('const ys = xs; ', '').replaceAll('ys', 'xs');
  const output = translator.translate(source, 'javascript', 'php');
  expect(output).not.toContain('ys');
  expect(
    meaningDifference(
      translator.toMeta(direct, 'javascript'),
      translator.toMeta(output, 'php')
    )
  ).toBeUndefined();
  const copy = String.raw`<?php $xs = [1, 2]; $flag = true; if ($flag) { $xs[0] = 7; } $ys = $xs; $xs[0] = 3; echo $ys[0] . "\n";`;
  expect(translator.translate(copy, 'php', 'javascript')).toContain(
    'const ys = [xs[0], xs[1]];'
  );
});

it('directs later stores to the array selected by a conditional rebind', () => {
  for (const [source, direct] of [
    [
      'const xs = [1]; const zs = [2]; let ys = xs; if (ys[0] === 1) ys = zs; ys[0] = 7; console.log(xs[0]); console.log(zs[0]);',
      'const xs = [1]; const zs = [2]; if (xs[0] === 1) { zs[0] = 7; console.log(xs[0]); console.log(zs[0]); } else { xs[0] = 7; console.log(xs[0]); console.log(zs[0]); }',
    ],
    [
      'let xs = [1]; const utarray0 = xs; if (xs[0] === 1) { xs = [3]; xs[0] = 9; } else { xs = [4]; } utarray0[0] = 7; console.log(xs[0]); console.log(utarray0[0]);',
      'const xs = [1]; const utarray1 = [3]; const utarray2 = [4]; if (xs[0] === 1) { utarray1[0] = 9; xs[0] = 7; console.log(utarray1[0]); console.log(xs[0]); } else { xs[0] = 7; console.log(utarray2[0]); console.log(xs[0]); }',
    ],
  ]) {
    compareStorage(source, direct);
  }
});

it('keeps computed replacements after the writes they depend on', () => {
  const source =
    'let xs = [1]; const ys = xs; if (xs[0] === 1) { ys[0] = 4; xs = [xs[0]]; } ys[0] = 7; console.log(xs[0]);';
  const direct =
    'const xs = [1]; const utarray0 = [0]; if (xs[0] === 1) { xs[0] = 4; utarray0[0] = xs[0]; xs[0] = 7; console.log(utarray0[0]); } else { xs[0] = 7; console.log(xs[0]); }';
  compareStorage(source, direct);
  expect(() =>
    translator.toMeta(source.replace('let', 'const'), 'javascript')
  ).toThrow('Cannot reassign constant');
});

it('snapshots PHP copies after stores at known immutable indices', () => {
  const write = (binding) =>
    translator.translate(
      String.raw`<?php $xs = [1]; ${binding} $xs[$i] = 4; $ys = $xs; $xs[0] = 7; echo $ys[0] . "\n";`,
      'php',
      'javascript'
    );
  for (const binding of ['$i = 0;', '$j = 0; $i = $j;']) {
    const output = write(binding);
    expect(output).toContain('const ys = [xs[0]];');
    if (!translationOnly) {
      expect(
        execFileSync(process.execPath, ['-e', output], { encoding: 'utf8' })
      ).toBe('4\n');
    }
  }
  for (const binding of ['$i = 1;', '$i = 0; $i = 1;']) {
    expect(write(binding)).not.toContain('const ys = [xs[0]];');
  }
});

function compareStorage(source, direct) {
  const expected = translator.toMeta(direct, 'javascript');
  for (const target of ['php', 'python']) {
    const written = translator.translate(source, 'javascript', target);
    expect(
      meaningDifference(expected, translator.toMeta(written, target))
    ).toBeUndefined();
  }
}

it('preserves the original alias on every path through successive rebindings', () => {
  const source =
    'let xs = [1]; const ys = xs; if (xs[0] === 2) xs = [3]; if (ys[0] === 2) xs = [4]; ys[0] = 7; console.log(xs[0]);';
  const direct =
    'const xs = [1]; const utarray0 = [4]; const utarray1 = [3]; if (xs[0] === 2) { if (xs[0] === 2) { xs[0] = 7; console.log(utarray0[0]); } else { xs[0] = 7; console.log(utarray1[0]); } } else { if (xs[0] === 2) { xs[0] = 7; console.log(utarray0[0]); } else { xs[0] = 7; console.log(xs[0]); } }';
  compareStorage(source, direct);
});

it('keeps long chains linear while switching between new and existing arrays', () => {
  const branch =
    'if (xs[0] === 1) { xs = [xs[0] + 1, xs[1] + 1]; } else { xs = ys; } ';
  for (const [count, stdout] of [
    [12, '7\n2\n'],
    [13, '2\n3\n'],
  ]) {
    const source = `let xs = [1, 2]; const ys = xs; const utbuffer0 = 7; ${branch.repeat(count)}ys[0] = utbuffer0; console.log(xs[0]); console.log(xs[1]);`;
    const meta = translator.toMeta(source, 'javascript');
    const [pool] = meta.main.statements;
    expect(pool.name).toBe('utbuffer1');
    expect(pool.value.elements.length).toBe(2 * (count + 1));
    const php = translator.translate(source, 'javascript', 'php');
    expect(php.split('if (').length - 1).toBe(count);
    expect(
      meaningDifference(meta, translator.toMeta(php, 'php'))
    ).toBeUndefined();
    const output = translator.translate(source, 'javascript', 'javascript');
    if (!translationOnly) {
      expect(
        execFileSync(process.execPath, ['-e', output], { encoding: 'utf8' })
      ).toBe(stdout);
    }
  }
});

it('avoids offset lowering for escaping arrays and out-of-slice indices', () => {
  const branch = 'if (xs[0] === 1) xs = [2]; ';
  for (const read of ['xs', 'xs[1]', 'xs.length']) {
    const source = `let xs = [1, 2]; const ys = xs; ${branch.repeat(4)}ys[0] = 7; console.log(${read});`;
    const { statements } = translator.toMeta(source, 'javascript').main;
    expect(statements[0].name).toBe('xs');
  }
});
