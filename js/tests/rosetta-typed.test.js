import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  attachTyped,
  typedFile,
  typedProfiles,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const page = 11503;
const line = (file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .find((value) => value.startsWith('{"pageid":11503,'));
const recipe = line(controlledFile);
const entry = line(typedFile);
function contract() {
  const {
    revision,
    sources: { python },
    runs,
  } = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/11503.json', import.meta.url),
      'utf8'
    )
  );
  return { revision, sources: { python }, runs };
}

it('reads the independent array function in four typed profiles and javac bytecode', () => {
  const test = contract();
  attachTyped(new Map([[page, test]]), [recipe], entry);
  const engine = javascriptEngine();
  for (const profile of typedProfiles) {
    assert.match(test.sources[profile], /static int var0\(int\[\] var1\)/u);
    assert.ok(
      checkedTranslation(engine, test.sources[profile], profile, 'javascript')
    );
  }
  assert.equal(test.binaries['jvm-class'].length, test.runs.length);
  assert.ok(
    checkedTranslation(
      engine,
      Buffer.from(test.binaries['jvm-class'][0], 'base64'),
      'jvm-class',
      'javascript'
    )
  );
});
it('rejects changed recipes, classes, stale Python and duplicate sources', () => {
  const test = contract();
  const map = new Map([[page, test]]);
  const attach = (r, e) => attachTyped(map, [r], e);
  const changed = { ...JSON.parse(entry), jvm: 'yv66vg==' };
  assert.throws(
    () => attach(recipe, JSON.stringify(changed)),
    /Changed typed/u
  );
  assert.throws(
    () => attach(recipe.replace('["number","5"]', '["number","6"]'), entry),
    /Changed typed/u
  );
  test.sources.java = 'other';
  assert.throws(() => attach(recipe, entry), /Duplicate java/u);
  test.sources.python += '\n';
  assert.throws(() => attach(recipe, entry), /Stale typed/u);
});
