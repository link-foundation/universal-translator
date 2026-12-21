// Reproduce failures in independent Rosetta sources outside the JS hub.
import { readFileSync } from 'node:fs';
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
for (const [page, from, to] of [
  [564, 'python', 'go'],
  [564, 'python', 'rust'],
  [1181, 'python', 'go'],
  [1181, 'rust', 'go'],
  [2331, 'python', 'go'],
  [2331, 'rust', 'go'],
  [780, 'python', 'go'],
  [780, 'python', 'rust'],
  [5330, 'rust', 'go'],
  [8088, 'rust', 'go'],
  [8088, 'python', 'go'],
  [8088, 'python', 'rust'],
  [2641, 'python', 'go'],
  [2641, 'python', 'rust'],
  [13596, 'python', 'go'],
  [13596, 'python', 'rust'],
]) {
  const { sources, runs } = JSON.parse(
    readFileSync(`examples/rosetta/${page}.json`, 'utf8')
  );
  const code = checkedTranslation(engine, sources[from], from, to);
  assertBehavior(observeProgram, code, to, runs);
  console.log(
    `${engine.name} ${page} ${from} → ${to} passed read-back and native execution`
  );
}
