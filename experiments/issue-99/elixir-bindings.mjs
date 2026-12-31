import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import task from '../../examples/rosetta/18335.json' with { type: 'json' };

const translator = createTranslator();
for (const source of [
  'const data = [1, 2]; for (const x of data) { console.log(x); } const x = 4; console.log(x);',
  'for (let x = 0; x < 3; x++) { console.log(x); } const x = 4; console.log(x);',
  task.source,
]) {
  const report = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'elixir',
  });
  console.log(
    source.slice(0, 35),
    report.equivalent,
    report.differences.slice(0, 2)
  );
  if (!report.equivalent) {
    process.exitCode = 1;
  }
}
