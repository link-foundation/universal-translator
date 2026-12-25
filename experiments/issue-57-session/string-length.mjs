import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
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
const naturalSources = new Set(controlledProfiles);
const defaultTargets = [
  'javascript',
  'javascript@es5',
  'ada',
  'bash',
  'c',
  'cpp',
  'csharp',
  'csharp@5',
  'd',
  'dart',
  'fortran',
  'go',
  'java',
  'java@1.4',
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
  'sql',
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
  if (target === 'java@1.4') {
    const sample = JSON.stringify('\uFEFF\0\0\0\u007F\u0080\u0800😀 ');
    const source = independent.replace('report("");', `report(${sample});`);
    const javascript = task.source.replace(
      'showLengths("");',
      `showLengths(${sample});`
    );
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n9\n17\n' }];
    assertBehavior(observeProgram, source, target, runs);
    for (const engine of engines) {
      verifyPair({ source: javascript, runs }, target, engine);
      verifySource({ sources: { [target]: source }, runs }, target, engine);
      console.log(`PASS ${engine.name} ${target} Unicode encoding boundaries`);
    }
  }
  if (target === 'ada') {
    const source = `let sample = "é";
console.log(Array.from(sample).length);
console.log(new TextEncoder().encode(sample).length);
sample = "é😀 ";
console.log(Array.from(sample).length);
console.log(new TextEncoder().encode(sample).length);
`;
    const runs = [{ stdout: '1\n2\n4\n8\n' }];
    for (const engine of engines) {
      verifyPair({ source, runs }, target, engine);
      console.log(`PASS ${engine.name} Ada text assignment changes length`);
    }
  }
  if (target === 'c' || target === 'objc') {
    const source = independent.replace('""', '"\uFEFFé😀 "');
    const javascript = task.source.replace(
      'showLengths("");',
      'showLengths("\uFEFFé😀 ");'
    );
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n4\n10\n' }];
    assertBehavior(observeProgram, source, target, runs);
    for (const engine of engines) {
      verifyPair({ source: javascript, runs }, target, engine);
      verifySource({ sources: { [target]: source }, runs }, target, engine);
      const generated = engine.translate(source, target, target);
      engine.assertMeaning(source, generated, target, target);
      assertBehavior(observeProgram, generated, target, runs);
      console.log(
        `PASS ${engine.name} ${target} unsigned-byte counts at UTF-8 boundaries`
      );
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
      const sample = `std::string("a\\0007😀"${arguments_})`;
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
    const withImport = independent.replace(
      '    implicit none',
      '    use, intrinsic :: iso_c_binding, only: nul => c_null_char\n    implicit none'
    );
    for (const [source, ending, label] of [
      [
        independent.replace("report('')", "report('\uFEFF😀 ')"),
        '3\n8\n',
        'BOM and trailing blank',
      ],
      [
        withImport.replace("report('')", "report('\uFEFF' // nul // '😀 ')"),
        '4\n9\n',
        'embedded NUL',
      ],
    ]) {
      const runs = [{ stdout: `5\n7\n7\n28\n9\n14\n${ending}` }];
      assertBehavior(observeProgram, source, target, runs);
      for (const engine of engines) {
        const generated = engine.translate(source, target, target);
        engine.assertMeaning(source, generated, target, target);
        assertBehavior(observeProgram, generated, target, runs);
        console.log(`PASS ${engine.name} Fortran with ${label}`);
      }
    }
    const javascript = task.source.replace(
      'showLengths("");',
      'showLengths("\\uFEFF\\u0000😀 ");'
    );
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n4\n9\n' }];
    for (const engine of engines) {
      const generated = engine.translate(javascript, 'javascript', target);
      engine.assertMeaning(javascript, generated, 'javascript', target);
      assertBehavior(observeProgram, generated, target, runs);
      console.log(
        `PASS ${engine.name} generated Fortran from JavaScript with NUL`
      );
    }
  }
  if (target === 'bash') {
    const sample = JSON.stringify('😀$\'"(\\\n)');
    const javascript = task.source.replace(
      'showLengths("");',
      () => `showLengths(${sample});`
    );
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n8\n11\n' }];
    const array = independent.replace(
      'local sample=$1',
      "local sample=$1\n    sample=('example')"
    );
    for (const engine of engines) {
      const generated = engine.translate(javascript, 'javascript', target);
      engine.assertMeaning(javascript, generated, 'javascript', target);
      assertBehavior(observeProgram, generated, target, runs);
      console.log(`PASS ${engine.name} Bash quoting at both length boundaries`);
      try {
        engine.translate(array, target, 'javascript');
      } catch (error) {
        if (
          ![error.message, error.stderr].some((value) =>
            value?.includes(
              'Bash text length requires an unchanged scalar parameter'
            )
          )
        ) {
          throw error;
        }
        console.log(`PASS ${engine.name} Bash array length rejected`);
        continue;
      }
      throw new Error(`${engine.name} interpreted a Bash array as scalar text`);
    }
  }
  if (target === 'lean') {
    const source = independent.replace('report ""', 'report "\uFEFF\\x00😀 "');
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n4\n9\n' }];
    const javascript = task.source.replace(
      'showLengths("");',
      'showLengths("\\uFEFF\\u0000😀 ");'
    );
    assertBehavior(observeProgram, source, target, runs);
    for (const engine of engines) {
      verifyPair({ source: javascript, runs }, target, engine);
      verifySource({ sources: { lean: source }, runs }, target, engine);
      console.log(`PASS ${engine.name} Lean byte-order mark and NUL`);
    }
  }
  if (target === 'zig') {
    const source = independent.replace(
      'report("");',
      'report("\\u{FEFF}\\x00\\xc3\\xa9😀 ");'
    );
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n5\n11\n' }];
    const javascript = task.source.replace(
      'showLengths("");',
      'showLengths("\\uFEFF\\u0000é😀 ");'
    );
    assertBehavior(observeProgram, source, target, runs);
    for (const engine of engines) {
      verifyPair({ source: javascript, runs }, target, engine);
      verifySource({ sources: { zig: source }, runs }, target, engine);
      console.log(`PASS ${engine.name} Zig byte escapes and text boundaries`);
    }
  }
  if (target === 'sql') {
    // Include a BOM, three consecutive NULs, a control byte, each UTF-8
    // width and a trailing space. SQLite length(text) stops at the first NUL.
    const sample = '\uFEFF\u0000\u0000\u0000\u0010é⃝😀 ';
    const javascript = task.source.replace(
      'showLengths("");',
      `showLengths(${JSON.stringify(sample)});`
    );
    const literal = "CAST(unhex('EFBBBF00000010C3A9E2839DF09F988020') AS TEXT)";
    const source = independent
      .replace(
        "length('')",
        `length(CAST(unhex(replace(hex(${literal}), '00', '11')) AS TEXT))`
      )
      .replace("hex('')", `hex(${literal})`);
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n9\n17\n' }];
    assertBehavior(observeProgram, source, target, runs);
    for (const engine of engines) {
      verifyPair({ source: javascript, runs }, target, engine);
      verifySource({ sources: { [target]: source }, runs }, target, engine);
      console.log(`PASS ${engine.name} SQLite embedded NUL counts`);
    }
  }
  if (target === 'rocq') {
    const source = independent.replaceAll('""', '"\uFEFF\u0000😀 "');
    const javascript = task.source.replace(
      'showLengths("");',
      'showLengths("\\uFEFF\\u0000😀 ");'
    );
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n4\n9\n' }];
    assertBehavior(observeProgram, source, target, runs);
    for (const engine of engines) {
      verifyPair({ source: javascript, runs }, target, engine);
      verifySource({ sources: { rocq: source }, runs }, target, engine);
      const generated = engine.translate(source, target, target);
      engine.assertMeaning(source, generated, target, target);
      assertBehavior(observeProgram, generated, target, runs);
      console.log(`PASS ${engine.name} Rocq byte-order mark and NUL`);
    }
  }
  if (target === 'gml') {
    const source = independent.replace(
      'report("");',
      'report("\uFEFF" + chr(0) + "7é😀 ");'
    );
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n6\n12\n' }];
    const javascript = task.source.replace(
      'showLengths("");',
      'showLengths("\\uFEFF\\u00007é😀 ");'
    );
    assertBehavior(observeProgram, source, target, runs);
    for (const engine of engines) {
      verifyPair({ source: javascript, runs }, target, engine);
      verifySource({ sources: { gml: source }, runs }, target, engine);
      console.log(`PASS ${engine.name} GameMaker UTF-8 boundaries and NUL`);
    }
  }
  if (target === 'matlab') {
    const source = independent.replace(
      "report('');",
      "report(sprintf('\uFEFF%cA7é😀%%\\\\ ', 0));"
    );
    const runs = [{ stdout: '5\n7\n7\n28\n9\n14\n9\n15\n' }];
    const javascript = task.source.replace(
      'showLengths("");',
      'showLengths("\\uFEFF\\u0000A7é😀%\\\\ ");'
    );
    assertBehavior(observeProgram, source, target, runs);
    for (const engine of engines) {
      verifyPair({ source: javascript, runs }, target, engine);
      verifySource({ sources: { matlab: source }, runs }, target, engine);
      console.log(`PASS ${engine.name} Octave UTF-8 boundaries and NUL`);
    }
  }
}
