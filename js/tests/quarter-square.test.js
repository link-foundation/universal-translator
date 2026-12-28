import { translationOnly } from './translation-only.js';
import { readFileSync } from 'node:fs';
import { it, expect } from 'test-anywhere';
import fixture from '../../examples/rosetta/22873.json' with { type: 'json' };
import { runRustSource } from '../../examples/programs/compiled-source.mjs';

it('links the native Rust replay object before its Linux runtime dependencies', () => {
  const commands = [];
  const driver = {
    compileNativeRandomDriver: () => 'replay.o',
    run: (tool, args) => commands.push([tool, ...args]),
    executeNativeReplay: () => {},
  };
  runRustSource('test.rs', fixture.runs[0], driver);
  runRustSource('test.rs', {}, driver);
  const [replay, plain] = commands;
  expect(replay).toContain('link-arg=replay.o');
  if (process.platform === 'linux') {
    expect(replay.slice(replay.indexOf('link-arg=replay.o') + 1)).toEqual([
      '-C',
      'link-arg=-lgcc',
      '-C',
      'link-arg=-lc',
      'test.rs',
    ]);
  }
  expect(plain).toEqual(['rustc', '-o', 'test.rs.out', 'test.rs']);
});

it('multiplies every pair of unsigned bytes using only quarter-square lookups', () => {
  const reference = readFileSync(
    new URL(
      '../../examples/rosetta/quarter-square/product.js',
      import.meta.url
    ),
    'utf8'
  );
  expect(fixture.source).toBe(reference);
  // Only the checked-in reference implementation before its random demonstration.
  const [algorithm, demonstration] = reference.split('for (let trial');
  expect(Boolean(demonstration)).toBe(true);
  expect(/[*/%]|Math\./u.test(algorithm)).toBe(false);
  if (translationOnly) {
    return;
  }
  const { product, quarters } = new Function(
    `${algorithm}\nreturn {product,quarters};`
  )();
  expect(quarters.length).toBe(511);
  for (let n = 0; n < 511; n++) {
    expect(quarters[n]).toBe(Math.floor((n * n) / 4));
  }
  for (let a = 0; a < 256; a++) {
    for (let b = 0; b < 256; b++) {
      const value = product(quarters, a, b);
      if (value !== a * b) {
        throw new Error(`Wrong product for ${a} times ${b}`);
      }
    }
  }
});

import assert from 'node:assert/strict';
import { createTranslator, checkEquivalence } from '../src/index.js';

const translator = createTranslator();
const checkLookup = (source, translation) =>
  checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
    translation,
  });

it('materializes a single ordered draw stream for bounded SQLite lookups', () => {
  const other = fixture.source
    .replaceAll('511', '21')
    .replaceAll('256', '11')
    .replace('trial < 10', 'trial < 3')
    .replaceAll('quarters', 'values')
    .replace('fill(0)', 'fill(7)')
    .replace('+ index - 1', '+ index - 4');
  for (const source of [fixture.source, other]) {
    const result = checkLookup(source);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const sql = result.translation;
    assert.ok(sql.includes('AS MATERIALIZED'));
    assert.equal((sql.match(/ut_random_below/g) ?? []).length, 2);
    assert.ok(
      !checkLookup(source, sql.replace('ut_index + 2 - ', 'ut_index + 2 - 9'))
        .equivalent
    );
    for (const broken of [
      sql.replace(' AS MATERIALIZED', ' AS'),
      sql.replace('a.ut_serial + 1', 'a.ut_serial + 2'),
      sql.replace('abs(', 'round('),
      sql.replace('ORDER BY a.ut_serial', 'ORDER BY b.ut_draw'),
      sql.replace('ut_random_below(', 'ut_random_below(1 + '),
    ]) {
      assert.throws(() => translator.toMeta(broken, 'sql'));
    }
  }
  assert.ok(
    checkLookup(
      fixture.source,
      readFileSync(
        new URL(
          '../../examples/rosetta/quarter-square/product.sql',
          import.meta.url
        ),
        'utf8'
      )
    ).equivalent
  );
});

it('rejects unproved lookup ranges, modified control flow and extra effects', () => {
  for (const source of [
    fixture.source.replaceAll('511', '510'),
    fixture.source.replace('index < 511', 'index < 510'),
    fixture.source.replace('trial < 10', 'trial < 0'),
    fixture.source.replace('trial < 10', 'trial < 999999'),
    fixture.source.replace('index - 2', 'index - 3'),
    fixture.source.replace('gap < 0', 'gap > 0'),
    fixture.source.replace('return table', 'console.log(gap); return table'),
    fixture.source.replace(
      'const direct = left * right',
      'const direct = right * right'
    ),
    fixture.source.replace('256', '255'),
  ]) {
    assert.throws(() => translator.translate(source, 'javascript', 'sql'));
  }
});
