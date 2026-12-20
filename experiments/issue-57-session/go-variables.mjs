import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const [, , rust] = process.argv;
const go = `package main
import "fmt"
func main() {
    var (
        count int
        x, y int = 2, 4
        labels [0b10]string
        octal = 010
    )
    var a, b [3]int
    count = x + y
    a[1] = count
    fmt.Println(a[1])
    fmt.Println(b[1])
    fmt.Println(len(labels))
    fmt.Println(octal + 0_7 + 0O_11 + 0b1_0 + 0X_fF)
}
`;
const runs = [{ stdout: '6\n0\n2\n281\n' }];
assertBehavior(observeProgram, go, 'go', runs);
for (const engine of [
  javascriptEngine(),
  ...(rust ? [rustEngine(rust)] : []),
]) {
  for (const target of ['python', 'javascript', 'rust']) {
    const written = checkedTranslation(engine, go, 'go', target);
    assertBehavior(observeProgram, written, target, runs);
    console.log(
      `${engine.name}: Go variables preserve independent storage in ${target}`
    );
  }
}
