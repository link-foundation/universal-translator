import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { crystalSource } from '../../examples/rosetta/priority/recipe-crystal.mjs';
import { zigSource } from '../../examples/rosetta/priority/recipe-zig.mjs';
import {
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

it('reads Zig and Crystal callback signatures and captured composition back into runnable programs', () => {
  const engine = javascriptEngine();
  const recipes = readFileSync(controlledFile, 'utf8').split('\n');
  for (const [id, signature, proc] of [
    [245, '*const fn (i64) i64', /->var\d+\(Int64\)/u],
    [796, '*const fn (f64) f64', /->var\d+\(Float64\)/u],
    [1917, 'ut_fn_bind(&ut_fn_eval', /->\(var\d+ : Int64\) \{ .*\.call\(/u],
    [7434, '*const fn (i64) i64', /->var\d+\(Int64\)/u],
    [10163, '*const fn () void', /->var\d+,/u],
    [22236, '*const fn (i64, i64) i64', /->var\d+\(Int64, Int64\)/u],
  ]) {
    const row = recipes.find((line) => line.startsWith(`{"pageid":${id},`));
    const { rows } = JSON.parse(row);
    const zig = zigSource(rows);
    const crystal = crystalSource(rows);
    assert.match(crystal, proc, String(id));
    assert.ok(zig.includes(signature), String(id));
    const fixture = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
        'utf8'
      )
    );
    for (const id of ['zig', 'crystal']) {
      verifySource({ ...fixture, sources: { zig, crystal } }, id, engine);
    }
  }
});
