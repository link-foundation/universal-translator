// Bind the assembled bytes to the reviewed recipe, page revision and Python
// source. Keep javac fixtures independent of these Jasmin fixtures.
import { createHash } from 'node:crypto';
import { profiles } from './verified-recipes.mjs';

export const jvmFile = new URL('./jvm-inputs.jsonl', import.meta.url);
const digest = (data) => createHash('sha256').update(data).digest('hex');
export const typedJasmin = (rows) =>
  profiles.jvm.render(rows, { binary: true });

export function jvmInput({ pageid, revision, pythonSha256, rows }, test, jvm) {
  if (
    !profiles.jvm.reviewed.includes(pageid) ||
    test?.revision !== revision ||
    digest(test.sources.python) !== pythonSha256
  ) {
    throw new Error(`Stale JVM recipe ${pageid}`);
  }
  const sha256 = digest(
    JSON.stringify([
      pageid,
      revision,
      pythonSha256,
      rows,
      typedJasmin(rows),
      jvm,
    ])
  );
  return { pageid, sha256, jvm };
}

export function attachJvm(contracts, lines, manifest) {
  const recipes = new Map(
    lines.map((line) => {
      const row = JSON.parse(line);
      return [row.pageid, row];
    })
  );
  for (const line of manifest.trimEnd().split('\n')) {
    const { pageid, sha256, jvm } = JSON.parse(line);
    const test = contracts.get(pageid);
    if (!recipes.has(pageid) || test?.binaries?.['jvm-class'] !== undefined) {
      throw new Error(`Unexpected JVM fixture on ${pageid}`);
    }
    const expected = jvmInput(recipes.get(pageid), test, jvm);
    if (
      expected.sha256 !== sha256 ||
      !jvm.startsWith('yv66vg') ||
      Buffer.from(jvm, 'base64').toString('base64') !== jvm
    ) {
      throw new Error(`Changed JVM input on ${pageid}`);
    }
    (test.binaries ??= {})['jvm-class'] = test.runs.map(() => jvm);
  }
}
