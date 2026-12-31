import { translationOnly } from './translation-only.js';
import frames from '../../examples/rosetta/20085.json' with { type: 'json' };
import distance from '../../examples/rosetta/10052.json' with { type: 'json' };
import csv from '../../examples/rosetta/18312.json' with { type: 'json' };
import formatted from '../../examples/rosetta/13979.json' with { type: 'json' };
import zodiac from '../../examples/rosetta/11571.json' with { type: 'json' };
import allocation from '../../examples/rosetta/9712.json' with { type: 'json' };
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import declines from '../../examples/rosetta/20632.json' with { type: 'json' };
import flatten from '../../examples/rosetta/2564.json' with { type: 'json' };
import plot from '../../examples/rosetta/2998.json' with { type: 'json' };
import propose from '../../examples/rosetta/5428.json' with { type: 'json' };
import puzzle from '../../examples/rosetta/10176.json' with { type: 'json' };
import prefixes from '../../examples/rosetta/12412.json' with { type: 'json' };
import histogram from '../../examples/rosetta/13386.json' with { type: 'json' };
import lsystem from '../../examples/rosetta/20396.json' with { type: 'json' };
import latin from '../../examples/rosetta/12398.json' with { type: 'json' };
import scopes from '../../examples/rosetta/14232.json' with { type: 'json' };
import grid from '../../examples/rosetta/13943.json' with { type: 'json' };
import water from '../../examples/rosetta/11503.json' with { type: 'json' };
import pathSum from '../../examples/rosetta/9920.json' with { type: 'json' };
import linear from '../../examples/rosetta/10834.json' with { type: 'json' };
import ranges from '../../examples/rosetta/5320.json' with { type: 'json' };
import merge from '../../examples/rosetta/889.json' with { type: 'json' };
import multiply from '../../examples/rosetta/1778.json' with { type: 'json' };
import equilibrium from '../../examples/rosetta/5859.json' with { type: 'json' };
import compare from '../../examples/rosetta/8892.json' with { type: 'json' };
import strongComponents from '../../examples/rosetta/11581.json' with { type: 'json' };
import fibonacci from '../../examples/rosetta/8727.json' with { type: 'json' };
import nonoblock from '../../examples/rosetta/10078.json' with { type: 'json' };
import kolakoski from '../../examples/rosetta/11965.json' with { type: 'json' };
import deconvolution from '../../examples/rosetta/3847.json' with { type: 'json' };
import heapsort from '../../examples/rosetta/2337.json' with { type: 'json' };
import binomial from '../../examples/rosetta/18610.json' with { type: 'json' };
import components from '../../examples/rosetta/11579.json' with { type: 'json' };
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

function checkRows(task) {
  for (const from of ['javascript', 'rust']) {
    const source =
      from === 'javascript'
        ? task.source
        : translator.translate(task.source, 'javascript', from);
    const checked = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(checked.equivalent);
    assert.match(checked.translation, /json_extract\(v_utarraydata,/u);
    const readback = translator.translate(
      checked.translation,
      'sql',
      'javascript'
    );
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), readback, 'javascript', task.runs);
    }
  }
}

it('packs byte rows and keeps scalar arguments private to each SQLite call', () => {
  checkRows(frames);
  for (const changed of [
    frames.source.replace('encode([11, 22', 'encode([256, 22'),
    frames.source.replace(
      'encode([], 0)',
      `encode([${'0, '.repeat(1024)}0], 0)`
    ),
  ]) {
    assert.notEqual(changed, frames.source);
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('keeps nested scans of integer parameters and checks each subscript', () => {
  checkRows(distance);
  const invalid = distance.source.replace('a[symbol]', 'a[symbol + width]');
  assert.notEqual(invalid, distance.source);
  assert.throws(() => translator.translate(invalid, 'javascript', 'sql'));
});

it('passes a fresh vector to a read-only SQLite helper', () => {
  checkRows(histogram);
  const { source } = histogram;
  for (const changed of [
    source.replace('return counts;', 'return data;'),
    source.replace('let pos = 0;', 'data[i] = 1; let pos = 0;'),
    source.replace('let low =', 'counts[0] = 2; let low ='),
    source.replace(
      'let pos = 0;',
      'if (i > 0) { return counts; } let pos = 0;'
    ),
  ]) {
    assert.notEqual(source, changed);
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('shares increasing SQLite prefixes only after proving each original bound', () => {
  checkRows(prefixes);
  const { source } = prefixes;
  for (const changed of [
    source.replace('prior = last[term]', 'prior = last[3]'),
    source.replace('i - prior', 'n - prior'),
    source.replace('i - prior', 'last.length - prior'),
    source.replace('van_eck(2)', 'van_eck(12)'),
    source.replaceAll('term', 'utarrayrow'),
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('specializes shared CSV delimiters across distinct SQLite word arrays', () => {
  checkRows(csv);
  for (const changed of [
    csv.source.replace('cells[j] === cr', 'cells[j] === "!"'),
    csv.source.replace('"\\r"));', '"!"));'),
    csv.source.replace('const n =', 'cr = "!"; const n ='),
    csv.source.replace(
      'let begin = i;',
      'if (i === 0) { cr = "!"; } let begin = i;'
    ),
  ]) {
    assert.notEqual(changed, csv.source);
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('copies long multi-chunk arrays within the vector work budget', () => {
  checkRows(declines);
});

it('gives each SQLite invocation an isolated writable array including the empty row', () => {
  checkRows(heapsort);
});

it('batches arrays with scalar arguments in either order and preserves empty scratch arrays', () => {
  checkRows(fibonacci);
  checkRows(nonoblock);
});

it('exits a helper loop on the first mismatch and resets its result for each call', () => {
  checkRows(kolakoski);
});

it('rejects out-of-bounds reads, mutating helper parameters and name collisions', () => {
  for (const changed of [
    components.source.replace('edges[cursor[v]]', 'edges[edges.length]'),
    components.source.replace('edges[cursor[v]]', 'edges[-1]'),
    fibonacci.source.replace('values[k]', 'values[k + 1]'),
    nonoblock.source.replace('shift[pivot] ===', 'shift[pivot - 1] ==='),
    kolakoski.source.replace('return items', 'i++;\n  return items'),
    heapsort.source.replace('a[k]', 'a[k + 1]'),
    heapsort.source.replace('a[k]', 'a[k - 1]'),
    heapsort.source.replaceAll('root', 'utarrayrow'),
  ]) {
    assert.throws(
      () => translator.translate(changed, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('keeps paired arrays independent across writes and empty arguments', () => {
  checkRows(components);
  checkRows({
    source: `function combine(a, b) {
  if (b.length > 0) {
    b[0] = a[0] + b[0];
    a[0] = b[0] + b.length;
  }
  return a[0];
}

console.log(combine([1], [5, 6]));
console.log(combine([2], []));
console.log(combine([1], [5]));
`,
    runs: [{ stdout: '8\n2\n7\n' }],
  });
});

it('preserves guarded reads, empty output, carry division and early predicate exits', () => {
  for (const task of [
    water,
    pathSum,
    linear,
    merge,
    multiply,
    equilibrium,
    compare,
    strongComponents,
    ranges,
  ]) {
    checkRows(task);
  }
});

it('floors named integers in array loops, including negative values', () => {
  checkRows(plot);
  checkRows({
    source: `function bucket(a) {
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    const n = a[i] - 5;
    total += Math.floor(n / 3);
  }
  return total;
}

console.log(bucket([1, 2]));
console.log(bucket([5, 9]));
console.log(bucket([4]));
`,
    runs: [{ stdout: '-3\n1\n-1\n' }],
  });
});

it('keeps each text formatter private across numeric array columns', () => {
  checkRows(formatted);
  const invalid = formatted.source.replace(
    'decimal(c[i])',
    'decimal(c[c.length])'
  );
  assert.throws(() => translator.translate(invalid, 'javascript', 'sql'));
});

it('batches wide arrays with distinct width and span arguments', () => {
  checkRows(grid);
});

it('keeps three input columns independent and checks the last array bounds', () => {
  checkRows(flatten);
  const invalid = flatten.source.replace(
    'values[node]',
    'values[values.length]'
  );
  assert.throws(() => translator.translate(invalid, 'javascript', 'sql'));
  checkRows({
    source: `function combine(left, scale, right) {
  left[0] = left[0] * scale;
  return left[0] + right[0];
}

console.log(combine([5], 4, [2, 3]));
console.log(combine([1, 6], 3, [7]));
`,
    runs: [{ stdout: '22\n10\n' }],
  });
});

it('checks every scalar column before removing guards or dividing', () => {
  checkRows(propose);
  checkRows(puzzle);
  checkRows(latin);
  checkRows({
    source: `function choose(a, mode, divisor, offset) {
  const n = a[0] - offset;
  if (mode === 0) {
    return n;
  }
  return Math.floor(n / divisor);
}

console.log(choose([1], 1, 3, 5));
console.log(choose([4], 0, 2, 1));
`,
    runs: [{ stdout: '-2\n3\n' }],
  });
});

it('exits only the current array call on a nested return', () => {
  const source = `function first(values) {
  let i = 0;
  while (i < values.length) {
    if (values[i] > 0) { return values[i]; }
    i++;
  }
  return 0;
}
console.log(first([2, 1]));
console.log(first([0]));
console.log(first([0, 3]));`;
  checkRows({ source, runs: [{ stdout: '2\n0\n3\n' }] });
  const collision = source.replaceAll('values', 'utreturned');
  assert.throws(() => translator.translate(collision, 'javascript', 'sql'));
});

it('dispatches array calls in order with independent local variables', () => {
  checkRows(scopes);
  const [first, second] = scopes.source.split('function reset');
  const renamed = `${first}function reset${second.replaceAll('values', 'items')}`;
  checkRows({ ...scopes, source: renamed });
  const invalid = renamed.replace('items[i]', 'items[items.length]');
  assert.throws(() => translator.translate(invalid, 'javascript', 'sql'));
});

for (const id of [
  9835, 8192, 2311, 5919, 10147, 10551, 18956, 10230, 13953, 7183, 11753, 6730,
  19517,
]) {
  it(`binds independent literal vectors for Rosetta Code task ${id}`, () => {
    const task = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${id}.json`, import.meta.url)
      )
    );
    for (const from of ['javascript', 'rust']) {
      const source =
        from === 'javascript'
          ? task.source
          : translator.translate(task.source, 'javascript', from);
      const result = checkEquivalence(translator, { source, from, to: 'sql' });
      assert.ok(result.equivalent);
      const readback = translator.translate(
        result.translation,
        'sql',
        'javascript'
      );
      if (!translationOnly) {
        assertBehavior(fixtureObserver(), readback, 'javascript', task.runs);
      }
    }
  });
}

it('checks scalar bounds inside a word-list formatter', () => {
  const { source } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/13953.json', import.meta.url))
  );
  const changed = source.replace(', digit);', ', digit + 10);');
  assert.throws(
    () => translator.translate(changed, 'javascript', 'sql'),
    /non-query-program/u
  );
});

it('keeps wrapper effects and argument order when packing word arrays', () => {
  const { source } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/10230.json', import.meta.url))
  );
  const line = 'return leaderboard(scores, names, 0);';
  for (const change of [
    'return leaderboard(scores, scores, 0);',
    'return leaderboard(names, scores, 0);',
    `console.log(1); ${line}`,
  ]) {
    assert.throws(
      () =>
        translator.translate(source.replace(line, change), 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('rejects writes to bound vectors and reads past an independent length', () => {
  const { source } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/9835.json', import.meta.url))
  );
  for (const changed of [
    source.replace('out += days[i];', 'days[i] = gifts[0]; out += days[i];'),
    source.replace('out += gifts[j];', 'out += gifts[j + 1];'),
  ]) {
    assert.throws(
      () => translator.translate(changed, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('counts distinct words against the SQLite array literal limit', () => {
  const batch = (n) => {
    const words = JSON.stringify(
      Array.from({ length: n }, (_, i) => `word${i}`)
    );
    return `function show(names, i) { let out = ""; out += names[i]; return out; }
console.log(show(${words}, 99));
console.log(show(${words}, 0));`;
  };
  const sql = translator.translate(batch(100), 'javascript', 'sql');
  assert.match(sql, /v_utarraywords/u);
  assert.match(translator.translate(sql, 'sql', 'javascript'), /word99/u);
  assert.throws(
    () => translator.translate(batch(101), 'javascript', 'sql'),
    /non-query-program/u
  );
});

it('rejects word mutations and offsets beyond the current call', () => {
  const { source } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/10147.json', import.meta.url))
  );
  for (const changed of [
    source.replace('output += order[next]', 'output += order[order.length]'),
    source.replace(
      'output += items[p]',
      'items[p] = "new"; output += items[p]'
    ),
  ]) {
    assert.notEqual(changed, source);
    assert.throws(
      () => translator.translate(changed, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('expands each update into the branch that calls it with fresh locals', () => {
  checkRows(binomial);
  const source = binomial.source
    .replaceAll('transform', 'adjust')
    .replaceAll('items', 'numbers')
    .replaceAll('values', 'work')
    .replaceAll('size', 'count');
  checkRows({ ...binomial, source });
});

it('rejects an observable second alias, a different return and helper output', () => {
  const { source } = binomial;
  for (const changed of [
    source.replace('k < values.length', 'k < data.length'),
    source.replace('transform(values, 1)', 'transform(values, mode)'),
    source.replace('items[j - 1]', 'items[j + 1]'),
    source.replaceAll('size', 'utinline0xsize'),
    source.replace('j--;', 'sign = 0; j--;'),
    source.replace('return items;', 'return [1];'),
    source.replace('return items;', 'console.log(sign);\n  return items;'),
  ]) {
    assert.notEqual(changed, source);
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('floors array offsets using a local divisor and rejects zero on any row', () => {
  checkRows(allocation);
  const source = `function position(values, widths) {
  const columns = widths.length;
  const offset = values[0] - 5;
  return Math.floor(offset / columns);
}

console.log(position([1], [1, 2, 3]));
console.log(position([9], [1, 2]));
`;
  checkRows({ source, runs: [{ stdout: '-2\n2\n' }] });
  checkRows({
    source: source.replace('widths.length', '0 - widths.length'),
    runs: [{ stdout: '1\n-2\n' }],
  });
  assert.throws(() =>
    translator.translate(source.replace('[1, 2]', '[]'), 'javascript', 'sql')
  );
});

it('binds indexed text helper arguments before appending a guarded result', () => {
  checkRows(deconvolution);
  // A helper-local name can shadow an identifier in the caller.
  checkRows({
    ...deconvolution,
    source: deconvolution.source.replaceAll(/\btop\b/gu, 'scale'),
  });
  for (const changed of [
    deconvolution.source.replace('fraction(values[t]', 'fraction(values[n]'),
    deconvolution.source.replace('let x = a;', 'a = 0; let x = a;'),
    deconvolution.source.replace('let x = a;', 'let x = scale;'),
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('batches integer arguments with shared words and literal Unicode scalars', () => {
  for (const from of ['javascript', 'rust']) {
    const source =
      from === 'javascript'
        ? zodiac.source
        : translator.translate(zodiac.source, 'javascript', from);
    const checked = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(checked.equivalent);
    assert.equal(checked.translation.match(/'Rat'/gu)?.length, 1);
    assert.match(checked.translation, /json_array\('甲', '乙'/u);
    const readback = translator.translate(
      checked.translation,
      'sql',
      'javascript'
    );
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), readback, 'javascript', zodiac.runs);
    }
  }
  const different = translator.translate(
    zodiac.source.replace('"Rat"', '"Mouse"'),
    'javascript',
    'sql'
  );
  assert.match(different, /'Mouse'/u);
  assert.match(different, /'Rat'/u);
  for (const changed of [
    zodiac.source.replace('pos % 10', '10'),
    zodiac.source.replace('const pos =', 'animals[0] = "Mouse"; const pos ='),
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('formats signed integers in SQLite without capturing helper names', () => {
  const task = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/1658.json', import.meta.url))
  );
  const dynamic =
    task.source.split('function representations')[0] +
    [
      'function format(utradix0, base) {',
      '  const answer = ut_format_integer_radix(utradix0, base);',
      '  return answer;',
      '}',
      'console.log(format(-35, 36));',
      'console.log(format(0, 2));',
      'console.log(format(42, 1));',
      'console.log(format(42, 37));',
      'console.log(format(9007199254740991, 16));',
    ].join('\n');
  for (const { source, runs } of [
    task,
    { source: dynamic, runs: [{ stdout: '-z\n0\n\n\n1fffffffffffff\n' }] },
  ]) {
    for (const from of ['javascript', 'rust']) {
      const input =
        from === 'javascript'
          ? source
          : translator.translate(source, 'javascript', 'rust');
      const checked = checkEquivalence(translator, {
        source: input,
        from,
        to: 'sql',
      });
      assert.ok(checked.equivalent);
      assert.match(checked.translation, /json_extract\(v_utradix\d+,/u);
      const js = translator.translate(checked.translation, 'sql', 'javascript');
      if (!translationOnly) {
        assertBehavior(fixtureObserver(), js, 'javascript', runs);
      }
    }
  }
});

it('parses signed digits in SQLite without skipping the rest of a procedure', () => {
  const task = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/2221.json', import.meta.url))
  );
  const call = 'return ut_parse_integer_radix(digits, base);';
  const binding = 'const answer = ut_parse_integer_radix(digits, base);';
  for (const source of [
    task.source,
    task.source.replace(call, `${binding}\n  return answer;`),
  ]) {
    for (const from of ['javascript', 'rust']) {
      const input =
        from === 'javascript'
          ? source
          : translator.translate(source, 'javascript', from);
      const checked = checkEquivalence(translator, {
        source: input,
        from,
        to: 'sql',
      });
      assert.ok(checked.equivalent);
      assert.match(checked.translation, /json_extract\(v_utinput/u);
      const readback = translator.translate(
        checked.translation,
        'sql',
        'javascript'
      );
      if (!translationOnly) {
        assertBehavior(fixtureObserver(), readback, 'javascript', task.runs);
      }
    }
  }
  for (const changed of [
    `${binding}\n  return base;`,
    'return ut_parse_integer_radix(digits, 10);',
  ]) {
    assert.throws(
      () =>
        translator.translate(
          task.source.replace(call, changed),
          'javascript',
          'sql'
        ),
      /non-query-program/u
    );
  }
});

it('keeps four parallel vector arguments separate across SQLite calls', () => {
  checkRows(lsystem);
  const changed = lsystem.source.replace(
    'actions[word[index]]',
    'actions[actions.length]'
  );
  assert.notEqual(changed, lsystem.source);
  assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
});
