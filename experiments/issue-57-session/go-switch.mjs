import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [, , rust] = process.argv;
const go = readFileSync(new URL('./go-switch.go', import.meta.url), 'utf8');
const runs = [
  { stdout: 'first\nsecond\nfirst case\nno match\nfallback\nonly default\n' },
];

assertBehavior(observeProgram, go, 'go', runs);
for (const engine of [
  javascriptEngine(),
  ...(rust ? [rustEngine(rust)] : []),
]) {
  verifySource({ sources: { go }, runs }, 'go', engine);
  console.log(
    `${engine.name}: Go switch preserves case evaluation and fallback`
  );
}
