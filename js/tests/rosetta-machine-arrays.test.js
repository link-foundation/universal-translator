import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const recipes = readFileSync(controlledFile, 'utf8').split('\n');

function checkArrays(pageid) {
  const line = recipes.find((row) => row.startsWith(`{"pageid":${pageid},`));
  const { rows } = JSON.parse(line);
  const { runs } = JSON.parse(
    readFileSync(new URL(`../${pageid}.json`, controlledFile), 'utf8')
  );
  const engine = javascriptEngine();
  const observe = fixtureObserver();
  for (const id of ['jvm', 'cil', 'llvm', 'arm64', 'gas', 'nasm']) {
    const source = profiles[id].render(rows);
    const js = checkedTranslation(engine, source, id, 'javascript');
    assertBehavior(observe, js, 'javascript', runs);
    assert.deepEqual(rows, JSON.parse(line).rows);
  }
}

it('infers the empty word list from later calls without changing the machine recipe', () => {
  checkArrays(9746);
});

it('preserves nonzero integer fills in machine inputs', () => {
  checkArrays(13483);
});

it('consumes one bounded draw before reading the chosen text element', () => {
  checkArrays(11933);
});
