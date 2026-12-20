// Some invalid array calls survive a structural round trip. Compile them too.
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [binary, targets = 'scala,scala@2.9,d,groovy,nim,vb,pascal'] =
  process.argv.slice(2);
const example = {
  source:
    'function pick(names) { return names[names.length - 1]; } console.log(pick(["Amy", "Bea"]));',
  runs: [{ stdout: 'Bea\n' }],
};
for (const engine of [
  javascriptEngine(),
  ...(binary && binary !== '-' ? [rustEngine(binary)] : []),
]) {
  for (const language of targets.split(',')) {
    verifyPair(example, language, engine);
    console.log(`PASS\t${engine.name}\t${language}\ttext array argument`);
  }
}
