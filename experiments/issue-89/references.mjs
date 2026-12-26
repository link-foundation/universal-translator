import { readFileSync } from 'node:fs';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { referencePrograms } from '../../examples/programs/native-programs.mjs';

const translator = createTranslator();
const profiles = [
  ...translator.languages(),
  ...translator.naturalLanguages(),
].flatMap(({ id, versions = [] }) => [
  id,
  ...versions.map(({ version }) => `${id}@${version}`),
]);
// Optionally recheck a set of profiles against a previous full scan. Other
// targets retain their previous result. CI always runs the complete matrix.
const [priorFile, ...selected] = process.argv.slice(2);
const previous = priorFile ? JSON.parse(readFileSync(priorFile, 'utf8')) : {};
if (
  priorFile &&
  (!selected.length || selected.some((id) => !profiles.includes(id)))
) {
  throw new Error('Supply a full scan followed by registered profile ids');
}
const gap = {};
let successes = 0;
const programs = referencePrograms();
for (const { task, language: from, path } of programs) {
  const source = readFileSync(path, 'utf8');
  const program = translator.toMeta(source, from);
  for (const to of profiles) {
    if (priorFile && !selected.includes(to)) {
      const reason = Object.entries(previous[task] ?? {}).find(([, ids]) =>
        ids.includes(to)
      )?.[0];
      if (reason) {
        ((gap[task] ??= {})[reason] ??= []).push(to);
      } else {
        successes++;
      }
      continue;
    }
    try {
      const reported = translator.unsupportedConceptsOfMeta(program, to, {
        from,
      });
      const translation = translator.fromMeta(program, to, { from });
      if (reported.length) {
        throw new Error(`false refusal: ${reported[0].concept}`);
      }
      const result = checkEquivalence(translator, {
        source,
        from,
        to,
        translation,
      });
      if (!result.equivalent) {
        throw new Error(JSON.stringify(result.differences[0]));
      }
      successes += 1;
    } catch (error) {
      const reason = /does not support (\S+):/u.exec(error.message)?.[1];
      if (!reason) {
        console.error(task, to, error.message.slice(0, 180));
      }
      ((gap[task] ??= {})[reason ?? 'error'] ??= []).push(to);
    }
  }
}
console.error('successes', successes, 'of', profiles.length * programs.length);
console.log(JSON.stringify(gap, null, 2));
