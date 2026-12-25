import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
import greeting from '../../examples/rosetta/19.json' with { type: 'json' };
import empty from '../../examples/rosetta/96.json' with { type: 'json' };
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [, , rust] = process.argv;
const profiles = controlledProfiles;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
for (const engine of engines) {
  for (const [title, task] of [
    ['Hello world/Text', greeting],
    ['Empty program', empty],
  ]) {
    for (const profile of profiles) {
      try {
        verifySource(task, profile, engine);
        verifyPair(task, profile, engine);
      } catch (error) {
        throw new Error(`${engine.name}, ${title}, ${profile}`, {
          cause: error,
        });
      }
    }
    console.log(
      `${engine.name} verifies ${title} through ${profiles.length} controlled profiles with native JavaScript execution`
    );
  }
}
