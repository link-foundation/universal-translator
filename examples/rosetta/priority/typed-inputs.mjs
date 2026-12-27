// The manifest selects only reviewed pages. Bind the input digests to the
// Python source, its recipe and the native binaries used on those pages.
import { createHash } from 'node:crypto';
import { typedSource } from './typed-braces.mjs';

export const typedFile = new URL('./typed-inputs.jsonl', import.meta.url);
export const typedProfiles = [
  'java',
  'java@1.4',
  'csharp',
  'csharp@5',
  'kotlin',
  'swift',
  'swift@1',
  'scala',
  'scala@2.9',
  'groovy',
  'vb',
];
const digest = (data) => createHash('sha256').update(data).digest('hex');

export function typedInputs(
  { pageid, revision, pythonSha256, rows },
  test,
  jvm,
  cpp
) {
  if (
    test?.revision !== revision ||
    digest(test.sources.python) !== pythonSha256
  ) {
    throw new Error(`Stale typed recipe ${pageid}`);
  }
  const sources = Object.fromEntries(
    typedProfiles.map((id) => [id, typedSource(rows, id)])
  );
  if (cpp !== undefined) {
    if (cpp !== true) {
      throw new Error('Invalid C++ selection');
    }
    sources.cpp = typedSource(rows, 'cpp');
  }
  const sha256 = digest(
    JSON.stringify([pageid, revision, pythonSha256, rows, sources, jvm])
  );
  return { sources, entry: { pageid, sha256, jvm, cpp } };
}

export function attachTyped(contracts, lines, manifest) {
  const recipes = new Map(
    lines.map((line) => {
      const recipe = JSON.parse(line);
      return [recipe.pageid, recipe];
    })
  );
  for (const line of manifest.trimEnd().split('\n')) {
    const { pageid, sha256, jvm, cpp } = JSON.parse(line);
    const test = contracts.get(pageid);
    if (!recipes.has(pageid)) {
      throw new Error(`Unexpected typed page ${pageid}`);
    }
    const { sources, entry } = typedInputs(recipes.get(pageid), test, jvm, cpp);
    recipes.delete(pageid);
    if (sha256 !== entry.sha256) {
      throw new Error(`Changed typed inputs on ${pageid}`);
    }
    for (const id of Object.keys(sources)) {
      if (Object.hasOwn(test.sources, id)) {
        throw new Error(`Duplicate ${id} input on ${pageid}`);
      }
    }
    if (jvm !== undefined) {
      const binaries = (test.binaries ??= {});
      if (
        Object.hasOwn(binaries, 'jvm-class') ||
        !jvm.startsWith('yv66vg') ||
        Buffer.from(jvm, 'base64').toString('base64') !== jvm
      ) {
        throw new Error(`Unexpected JVM fixture on ${pageid}`);
      }
      binaries['jvm-class'] = test.runs.map(() => jvm);
    }
    Object.assign(test.sources, sources);
  }
}
