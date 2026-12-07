import task from '../../examples/rosetta/832.json' with { type: 'json' };
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const [binary, selection] = process.argv.slice(2);
const naturalSources = new Set(['english', 'french', 'chinese']);
const targets = selection?.split(',') ?? [
  'javascript',
  'javascript@es5',
  'c',
  'cpp',
  'csharp',
  'csharp@5',
  'dart',
  'go',
  'java',
  'lua',
  'lua@5.1',
  'perl',
  'php',
  'php@5',
  'python',
  'python@3.5',
  'python@3.12',
  'python@3.13',
  'r',
  'ruby',
  'rust',
  'typescript',
  ...naturalSources,
];
const engines = binary
  ? [javascriptEngine(), rustEngine(binary)]
  : [javascriptEngine()];

assertBehavior(observeProgram, task.source, 'javascript', task.runs);
for (const target of targets) {
  const independent = task.sources[target];
  if (independent && !naturalSources.has(target)) {
    assertBehavior(observeProgram, independent, target, task.runs);
    console.log(`PASS independent ${target} native string length`);
  }
  for (const engine of engines) {
    verifyPair(task, target, engine);
    console.log(
      `PASS ${engine.name} generated ${target} string length and read-back`
    );
    if (independent) {
      verifySource(task, target, engine);
      console.log(`PASS ${engine.name} independent ${target} string length`);
    }
  }
}
