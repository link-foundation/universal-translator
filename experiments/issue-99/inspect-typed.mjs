// Compare a generated source with what the JavaScript reader can reconstruct.
// bun experiments/issue-99/inspect-typed.mjs java 1035 1598 10265
import { readFileSync } from 'node:fs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { typedSource } from '../../examples/rosetta/priority/typed-braces.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { readJvm } from '../../js/src/formal/machine-reader.js';
import { machineTargetIds } from '../../js/src/formal/machine.js';
import { javascriptEngine } from '../../scripts/check-rosetta.mjs';

const [profile, ...pages] = process.argv.slice(2);
const engine = javascriptEngine();
for (const line of readFileSync(controlledFile, 'utf8').trimEnd().split('\n')) {
  const { pageid, rows } = JSON.parse(line);
  if (!pages.includes(String(pageid))) {
    continue;
  }
  console.log(pageid, profile);
  try {
    const source = machineTargetIds.includes(profile)
      ? profiles[profile].render(rows)
      : typedSource(rows, profile, true);
    console.log(source);
    if (profile === 'jvm') {
      console.log(JSON.stringify(readJvm(source), null, 2));
    }
    console.log(engine.translate(source, profile, 'javascript'));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
