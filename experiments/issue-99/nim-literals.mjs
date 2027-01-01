// Verify the old digest before refreshing only the Nim literal spelling.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  typedFile,
  typedInputs,
} from '../../examples/rosetta/priority/typed-inputs.mjs';

const lines = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
const recipes = new Map(lines(controlledFile).map((r) => [r.pageid, r]));
const updated = lines(typedFile).map((record) => {
  const { pageid, jvm, wide, sha256 } = record;
  const recipe = recipes.get(pageid);
  const test = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  const { entry, sources } = typedInputs(recipe, test, jvm, wide);
  if (entry.sha256 !== sha256) {
    const { revision, pythonSha256, rows } = recipe;
    sources.nim = sources.nim.replaceAll(/system\.int\((-?\d+)\)/gu, '$1');
    const previous = [
      pageid,
      revision,
      pythonSha256,
      rows,
      sources,
      jvm,
      ...(wide ? [true] : []),
    ];
    assert.equal(
      createHash('sha256').update(JSON.stringify(previous)).digest('hex'),
      sha256
    );
    console.log(pageid);
  }
  return JSON.stringify(entry);
});
if (process.argv.includes('--write')) {
  writeFileSync(typedFile, [...updated, ''].join('\n'));
}
