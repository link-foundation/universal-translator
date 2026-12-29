// Extend the manifest only if every previously recorded fixture still
// matches. Use typed-readback.mjs to test the new sources independently.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  typedFile,
  typedInputs,
  typedProfiles,
} from '../../examples/rosetta/priority/typed-inputs.mjs';

const additions = process.argv.slice(2);
if (
  !additions.length ||
  additions.length >= typedProfiles.length ||
  !additions.every((id, i) => typedProfiles.at(i - additions.length) === id)
) {
  throw new Error('Specify the new profiles in the order appended');
}
const lines = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
const recipes = new Map(lines(controlledFile).map((r) => [r.pageid, r]));
const updated = lines(typedFile).map(({ pageid, sha256, jvm, wide }) => {
  const recipe = recipes.get(pageid);
  const test = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  const { entry, sources } = typedInputs(recipe, test, jvm, wide);
  for (const id of additions) {
    if (Object.hasOwn(test.sources, id)) {
      throw new Error(`Duplicate ${id} on page ${pageid}`);
    }
    delete sources[id];
  }
  const { revision, pythonSha256, rows } = recipe;
  const previous = JSON.stringify([
    pageid,
    revision,
    pythonSha256,
    rows,
    sources,
    jvm,
    ...(wide ? [true] : []),
  ]);
  if (createHash('sha256').update(previous).digest('hex') !== sha256) {
    throw new Error(`Existing typed input changed on page ${pageid}`);
  }
  return JSON.stringify(entry);
});
writeFileSync(typedFile, [...updated, ''].join('\n'));
console.log('Extended', updated.length, 'pages');
