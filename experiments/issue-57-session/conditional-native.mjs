// A branch that loops or logs twice is distinguishable from a lazy return.
// Use bounded call counts and compare the side effects as well as the result.
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const engine = process.argv[2]
  ? rustEngine(process.argv[2])
  : javascriptEngine();
const source = `function mark(x) { console.log(x); return x; }
const pick = x => mark(x) > 0 ? mark(10) : x < 0 ? mark(20) : mark(30);
console.log(pick(-1));
console.log(pick(0));
console.log(pick(1));`;
const runs = [{ stdout: '-1\n20\n20\n0\n30\n30\n1\n10\n10\n' }];
for (const to of ['javascript', 'python', 'go', 'rust']) {
  const code =
    to === 'javascript'
      ? source
      : checkedTranslation(engine, source, 'javascript', to);
  assertBehavior(observeProgram, code, to, runs);
  console.log(`${engine.name} ${to} selected exactly one arm per test`);
}
