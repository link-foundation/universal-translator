import task from '../../examples/rosetta/832.json' with { type: 'json' };
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { naturalLanguageIds } from '../../js/src/index.js';

const [binary, selection] = process.argv.slice(2);
const naturalSources = new Set(naturalLanguageIds());
const defaultTargets = [
  'javascript',
  'javascript@es5',
  'ada',
  'c',
  'cpp',
  'csharp',
  'csharp@5',
  'd',
  'dart',
  'fortran',
  'go',
  'java',
  'julia',
  'lua',
  'lua@5.1',
  'nim',
  'pascal',
  'perl',
  'php',
  'php@5',
  'python',
  'python@2',
  'python@3.5',
  'python@3.12',
  'python@3.13',
  'r',
  'ruby',
  'rust',
  'scala@2.9',
  'typescript',
  'vb',
  'english',
  'french',
  'chinese',
];
const targets =
  selection === 'controlled'
    ? [...naturalSources]
    : (selection?.split(',') ?? defaultTargets);
const engines = [javascriptEngine()];
if (binary && binary !== '-') {
  engines.push(rustEngine(binary));
}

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
  if (target === 'cpp') {
    // Both overloads take a character pointer. Only an explicit count can
    // include the embedded null byte in the resulting string.
    for (const [arguments_, scalars, bytes] of [
      ['', 1, 1],
      [', 3', 3, 3],
      [', 7', 4, 7],
    ]) {
      const sample = String.raw`std::string("a\0007😀"${arguments_})`;
      const source = independent.replace('report("")', `report(${sample})`);
      const runs = [{ stdout: `5\n7\n7\n28\n9\n14\n${scalars}\n${bytes}\n` }];
      assertBehavior(observeProgram, source, target, runs);
      for (const engine of engines) {
        const generated = engine.translate(source, target, target);
        engine.assertMeaning(source, generated, target, target);
        assertBehavior(observeProgram, generated, target, runs);
        console.log(`PASS ${engine.name} native and read-back for ${sample}`);
      }
    }
  }
  if (target === 'fortran') {
    const source = independent.replace("report('')", "report('\uFEFF😀 ')");
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n3\n8\n' }];
    assertBehavior(observeProgram, source, target, runs);
    for (const engine of engines) {
      const generated = engine.translate(source, target, target);
      engine.assertMeaning(source, generated, target, target);
      assertBehavior(observeProgram, generated, target, runs);
      console.log(
        `PASS ${engine.name} Fortran with a leading BOM and trailing blank`
      );
    }
  }
}
