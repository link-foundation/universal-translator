import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  typedFile,
  attachTyped,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  fixtureObserver,
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

function fixture(pageid) {
  const row = (file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .find((line) => line.startsWith(`{"pageid":${pageid},`));
  const test = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  attachTyped(new Map([[pageid, test]]), [row(controlledFile)], row(typedFile));
  return test;
}

it('imports bounded draw helpers before declarations and links the C replay hook', () => {
  const test = fixture(6102);
  const { sources } = test;
  assert.match(sources.cpp, /extern "C"[\s\S]*uint64_t ut_host_random_below/);
  assert.match(sources['swift@1'], /^import Darwin\n/);
  assert.match(sources.dart, /import 'dart:math'[\s\S]*int ut_scalar_compare/);
  const engine = javascriptEngine();
  const observe = fixtureObserver();
  for (const id of ['cpp', 'swift@1', 'dart']) {
    verifySource(test, id, engine, observe);
  }
});

it('draws once before indexing the Pascal array', () => {
  const test = fixture(11933);
  assert.match(
    test.sources.pascal,
    /pos0 := ut_random_below\(20\);\s+WriteLn\(var0\[pos0\]\);/
  );
  verifySource(test, 'pascal', javascriptEngine(), fixtureObserver());
});
