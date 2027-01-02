// Classify failed independent renderers before running native programs.
// Never publish on the strength of the renderer alone.
import { readFileSync } from 'node:fs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import {
  typedFile,
  typedProfiles,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import { typedSource } from '../../examples/rosetta/priority/typed-braces.mjs';

const records = (path) =>
  readFileSync(path, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
const typed = new Set(records(typedFile).map((entry) => entry.pageid));
for (const { pageid, rows } of records(controlledFile)) {
  let standalone;
  for (const id of ['typed', 'bash', 'sql', 'nasm']) {
    if (
      id === 'typed'
        ? typed.has(pageid)
        : profiles[id].reviewed.includes(pageid)
    ) {
      continue;
    }
    // Some contracts supply the independent input directly (e.g. SQL on
    // 7796). Adding a second copy would invalidate the supplemental manifest.
    if (id !== 'typed') {
      standalone ??= JSON.parse(
        readFileSync(
          new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
          'utf8'
        )
      ).sources;
      if (Object.hasOwn(standalone, id)) {
        continue;
      }
    }
    let stage = '';
    try {
      if (id === 'typed') {
        for (const lang of [...typedProfiles, 'fortran']) {
          stage = lang;
          typedSource(rows, lang, true);
        }
      } else {
        profiles[id].render(rows);
      }
      console.log(id, pageid, 'rendered');
    } catch (error) {
      console.log(id, pageid, stage, error.message.split('\n')[0]);
    }
  }
}
