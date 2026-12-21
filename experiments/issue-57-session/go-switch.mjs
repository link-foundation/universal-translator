import assert from 'node:assert/strict';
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
const switchTransfers = `package main
import "fmt"
func main() {
    for i := 1; i <= 3; i++ {
        switch {
        case i == 2:
            continue
        default:
            for j := 0; j < 2; j++ {
                fmt.Println(i*10 + j)
                break
            }
        }
        fmt.Println(i)
    }
}
`;
const transferRuns = [{ stdout: '10\n1\n30\n3\n' }];

assertBehavior(observeProgram, go, 'go', runs);
assertBehavior(observeProgram, switchTransfers, 'go', transferRuns);
for (const engine of [
  javascriptEngine(),
  ...(rust ? [rustEngine(rust)] : []),
]) {
  verifySource({ sources: { go }, runs }, 'go', engine);
  verifySource(
    { sources: { go: switchTransfers }, runs: transferRuns },
    'go',
    engine
  );
  assert.throws(
    () =>
      engine.translate(
        switchTransfers.replace('continue', 'if true { break }'),
        'go',
        'javascript'
      ),
    (error) =>
      /Unsupported break from a Go switch/u.test(error.stderr || error.message)
  );
  console.log(
    `${engine.name}: Go switch preserves case evaluation and loop control`
  );
}
