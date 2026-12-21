import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

// A round trip alone can hide a type mismatch in an indirect invocation.
// Compile the native program and exercise two signatures and an alias collision.
const cases = [
  {
    source: `function utCallback0(n) { return n > 0.25; }
function half(n) { return n / 2.0; }
function testBoth(predicate, second, scale, x) { return predicate(x) && second(scale(x)); }
if (testBoth(utCallback0, utCallback0, half, 1.5)) { console.log(17); }`,
    runs: [{ input: '', stdout: '17\n' }],
  },
  {
    source: `function constant() { return 7; }
function invoke(f) { return f(); }
console.log(invoke(constant));`,
    runs: [{ input: '', stdout: '7\n' }],
  },
];
const [rust] = process.argv.slice(2);
const engines = [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
];
for (const engine of engines) {
  for (const target of ['ada', 'pascal']) {
    for (const test of cases) {
      verifyPair(test, target, engine);
    }
    console.log(
      `PASS\t${engine.name}\t${target}\t${cases.length} scalar callback programs`
    );
  }
}
