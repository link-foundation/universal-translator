// The manifest selects only reviewed pages. Bind the input digests to the
// Python source, its recipe and the native binaries used on those pages.
import { createHash } from 'node:crypto';
import { typedSource } from './typed-braces.mjs';

export const typedFile = new URL('./typed-inputs.jsonl', import.meta.url);
export const fortranFile = new URL('./fortran-inputs.jsonl', import.meta.url);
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
  'cpp',
  'd',
  'nim',
  'pascal',
  'c',
  'objc',
  'dart',
];
const digest = (data) => createHash('sha256').update(data).digest('hex');

function checkRecipe({ pageid, revision, pythonSha256 }, test) {
  if (
    test?.revision !== revision ||
    digest(test.sources.python) !== pythonSha256
  ) {
    throw new Error(`Stale typed recipe ${pageid}`);
  }
}

export function typedInputs(recipe, test, jvm, wide = false) {
  if (typeof wide !== 'boolean') {
    throw new Error('Expected a boolean wide integer setting');
  }
  checkRecipe(recipe, test);
  const { pageid, revision, pythonSha256, rows } = recipe;
  const sources = Object.fromEntries(
    typedProfiles.map((id) => [id, typedSource(rows, id, wide)])
  );
  const sha256 = digest(
    JSON.stringify([
      pageid,
      revision,
      pythonSha256,
      rows,
      sources,
      jvm,
      ...(wide ? [true] : []),
    ])
  );
  return { sources, entry: { pageid, sha256, jvm, ...(wide ? { wide } : {}) } };
}

function fortranRecords(fortranManifest) {
  const fortran = new Map();
  // A shard may contain only pages with standalone Fortran sources.
  // An empty manifest still requires every generated source to have a digest.
  if (fortranManifest !== undefined && fortranManifest !== '') {
    for (const line of fortranManifest.trimEnd().split('\n')) {
      const { pageid, sha256 } = JSON.parse(line);
      if (fortran.has(pageid)) {
        throw new Error(`Duplicate Fortran page ${pageid}`);
      }
      fortran.set(pageid, sha256);
    }
  }
  return fortran;
}

function attachClass(test, pageid, jvm) {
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
}

export function attachTyped(contracts, lines, manifest, fortranManifest) {
  const fortran = fortranRecords(fortranManifest);
  const recipes = new Map(
    lines.map((line) => {
      const recipe = JSON.parse(line);
      return [recipe.pageid, recipe];
    })
  );
  function checkedFortran(recipe) {
    const source = typedSource(recipe.rows, 'fortran');
    if (digest(source) !== fortran.get(recipe.pageid)) {
      throw new Error(`Changed Fortran input on ${recipe.pageid}`);
    }
    fortran.delete(recipe.pageid);
    return source;
  }
  for (const line of manifest ? manifest.trimEnd().split('\n') : []) {
    const { pageid, sha256, jvm, wide } = JSON.parse(line);
    const test = contracts.get(pageid);
    if (!recipes.has(pageid)) {
      throw new Error(`Unexpected typed page ${pageid}`);
    }
    const { sources, entry } = typedInputs(
      recipes.get(pageid),
      test,
      jvm,
      wide
    );
    // Page 7796 already supplies a standalone program in its contract.
    if (fortranManifest !== undefined && !test.sources.fortran) {
      sources.fortran = checkedFortran(recipes.get(pageid));
    }
    recipes.delete(pageid);
    if (sha256 !== entry.sha256) {
      throw new Error(`Changed typed inputs on ${pageid}`);
    }
    for (const id of Object.keys(sources)) {
      if (Object.hasOwn(test.sources, id)) {
        throw new Error(`Duplicate ${id} input on ${pageid}`);
      }
    }
    attachClass(test, pageid, jvm);
    Object.assign(test.sources, sources);
  }
  // A Fortran input can be verified before the other typed profiles.
  // Keep the same revision, ownership and digest checks on isolated shards.
  for (const pageid of fortran.keys()) {
    const recipe = recipes.get(pageid);
    const test = contracts.get(pageid);
    if (!recipe || !test || Object.hasOwn(test.sources, 'fortran')) {
      throw new Error(`Unexpected Fortran page ${pageid}`);
    }
    checkRecipe(recipe, test);
    test.sources.fortran = checkedFortran(recipe);
  }
}
