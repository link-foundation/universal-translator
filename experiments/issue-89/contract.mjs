// Produce a candidate for review. CI compares it against the base branch and
// executes the registry in both implementations. Never overwrite the oracle.
import { readFileSync } from 'node:fs';
import { createTranslator } from '../../js/src/index.js';
import { referencePrograms } from '../../examples/programs/native-programs.mjs';

const translator = createTranslator();
const profiles = [
  ...translator.languages(),
  ...translator.naturalLanguages(),
].flatMap(({ id, versions = [] }) => [
  id,
  ...versions.map(({ version }) => `${id}@${version}`),
]);
const gaps = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const programs = {};
for (const { task, file, language } of referencePrograms()) {
  const refusals = gaps[task] ?? {};
  if (refusals.error) {
    throw new Error(`Unexplained failure in ${file}`);
  }
  programs[file.replaceAll('\\', '/')] = { language, refusals };
}
console.log(JSON.stringify({ profiles, programs }, null, 2));
