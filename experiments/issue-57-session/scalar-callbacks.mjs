import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

// A round trip alone can hide a type mismatch in an indirect invocation.
// Compile the native program and exercise two signatures and an alias collision.
const cases = [
  {
    source: `function offset(n) { return x => n + x; }
const a = offset(4000000000);
const b = offset(-19);
for (let i = 0; i < 80; i++) {
  const c = offset(i);
  if (i === 79) { console.log(c(3)); }
}
console.log(a(5));
console.log(b(5));`,
    runs: [{ input: '', stdout: '82\n4000000005\n-14\n' }],
  },
  {
    source: `function twice(f) { return x => f(x) * 2; }
function timesTwo(x) { return x * 2; }
const scale = twice(timesTwo);
console.log(scale(12));`,
    runs: [{ input: '', stdout: '48\n' }],
  },
  {
    source: `function constant() { return x => 7; }
const f = constant();
console.log(f(2));`,
    runs: [{ input: '', stdout: '7\n' }],
  },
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
