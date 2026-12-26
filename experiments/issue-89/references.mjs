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
const gap = {};
let successes = 0;
const programs = referencePrograms();
for (const { task, language: from, path } of programs) {
  const source = readFileSync(path, 'utf8');
  const program = translator.toMeta(source, from);
  for (const to of profiles) {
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
