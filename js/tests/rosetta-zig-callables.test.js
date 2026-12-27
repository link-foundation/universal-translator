import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { zigSource } from '../../examples/rosetta/priority/recipe-zig.mjs';
import {
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

it('reads Zig callback signatures and captured composition back into runnable programs', () => {
  const engine = javascriptEngine();
  const recipes = readFileSync(controlledFile, 'utf8').split('\n');
  for (const [id, signature] of [
    [245, '*const fn (i64) i64'],
    [796, '*const fn (f64) f64'],
    [1917, 'ut_fn_bind(&ut_fn_eval'],
    [7434, '*const fn (i64) i64'],
    [10163, '*const fn () void'],
    [22236, '*const fn (i64, i64) i64'],
  ]) {
    const row = recipes.find((line) => line.startsWith(`{"pageid":${id},`));
    const zig = zigSource(JSON.parse(row).rows);
    assert.ok(zig.includes(signature), String(id));
    const fixture = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
        'utf8'
      )
    );
    verifySource({ ...fixture, sources: { zig } }, 'zig', engine);
  }
});
