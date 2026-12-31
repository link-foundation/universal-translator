import { readFileSync, writeFileSync } from 'node:fs';
import { tasks } from '../../examples/rosetta/integer-search/tasks.mjs';
import { independentSources } from '../issue-57-session/integer-fixtures.mjs';

let differences = 0;
for (const { pageid, python, sqlTemporaries, narrowRocqState } of tasks) {
  const path = new URL(
    `../../examples/rosetta/${pageid}.json`,
    import.meta.url
  );
  const original = readFileSync(path, 'utf8');
  const { sources } = JSON.parse(original);
  let updated = original;
  const generated = independentSources(python, sqlTemporaries, narrowRocqState);
  for (const profile of new Set([
    ...Object.keys(sources),
    ...Object.keys(generated),
  ])) {
    if (sources[profile] === generated[profile]) {
      continue;
    }
    const reference = sources[profile]?.split('\n') ?? [];
    const actual = generated[profile]?.split('\n') ?? [];
    const index = actual.findIndex((value, i) => value !== reference[i]);
    console.log(
      pageid,
      profile,
      index + 1,
      reference[index],
      '->',
      actual[index]
    );
    if (
      process.argv.includes('--write') &&
      sources[profile] &&
      generated[profile]
    ) {
      // Preserve hand-authored observations and unrelated formatting.
      const key = `${JSON.stringify(profile)}: `;
      updated = updated.replace(
        key + JSON.stringify(sources[profile]),
        () => key + JSON.stringify(generated[profile])
      );
    }
    differences++;
  }
  if (updated !== original) {
    writeFileSync(path, updated);
  }
}
console.log(tasks.length, 'tasks,', differences, 'differences');
process.exitCode = Number(differences > 0);
