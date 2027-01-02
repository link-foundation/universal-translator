// Exercise both independent implementations on their common domain of
// valid UTF-8 strings, byte positions and optional one-based row numbers.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as actual from '../../js/src/translation/source-spans.js';
import { readSource } from './module-bindings.mjs';
import { translateSpanModule } from './span-exports.mjs';

const rust = readSource('rust/src/source_spans.rs');
const js = readSource('js/src/translation/source-spans.js');
const generated = translateSpanModule(js, 'javascript').output;
const target = translateSpanModule(rust, 'rust').output;
if (process.env.UT_TRANSLATION_ONLY !== '1') {
  const translated = await import(
    `data:text/javascript;base64,${Buffer.from(target).toString('base64')}`
  );
  const checks = [];
  const rows = (records) =>
    records.map(({ start, end, indent }) => [start, end, indent]);
  const tuples = (values) =>
    `[${values.map((pair) => `(${pair.join(',')})`).join(',')}]`;
  const literal = JSON.stringify;
  const spans = [
    [4, 7],
    [2, 4],
    [12, 14],
    [3, 5],
    [0, 0],
    [8, 6],
  ];
  const cuts = [
    [5, 6],
    [1, 3],
    [6, 7],
    [13, 17],
  ];
  const before = '   abc\r\nmiss\n  dé\nmore\nend';
  const after = '\tdé\n  a';
  const positions = [2, undefined, 1, 0, 7];
  for (const text of ['', '   😃\r\n\té\n', '\u3000字\r', '\ufeffx\n\u0085x']) {
    const value = literal(text);
    checks.push(
      `assert_eq!(generated::byte_offsets(${value}), ${literal([...actual.byteOffsets(text)])});`,
      `assert_eq!(generated::span_lines(${value}), ${tuples(rows(actual.spanLines(text)))});`,
      `assert_eq!(original::lines(${value}).iter().map(|line| (line.start, line.end, line.indent)).collect::<Vec<_>>(), ${tuples(rows(actual.spanLines(text)))});`
    );
  }
  for (const [moduleName, suffix, lines, merge, subtract, remap] of [
    [
      'generated',
      '_spans',
      actual.spanLines,
      actual.mergeSpans,
      actual.subtractSpans,
      actual.remapSpans,
    ],
    [
      'original',
      '',
      translated.lines,
      translated.merge,
      translated.subtract,
      translated.remap,
    ],
  ]) {
    const lineFunction = moduleName === 'generated' ? 'span_lines' : 'lines';
    const mapping = positions.map((row) =>
      row === undefined ? 'None' : `Some(${row})`
    );
    const project = remap([[0, 50]], lines(before), lines(after), positions);
    checks.push(
      `assert_eq!(${moduleName}::merge${suffix}(vec!${tuples(spans)}), ${tuples(merge(spans))});`,
      `assert_eq!(${moduleName}::subtract${suffix}(&${tuples(spans)},vec!${tuples(cuts)}), ${tuples(subtract(spans, cuts))});`,
      `assert_eq!(${moduleName}::remap${suffix}(&[(0,50)],&${moduleName}::${lineFunction}(${literal(before)}),&${moduleName}::${lineFunction}(${literal(after)}),&[${mapping.join(',')}]),${tuples(project)});`
    );
  }
  const directory = mkdtempSync(join(tmpdir(), 'span-exports-'));
  try {
    const binary = join(directory, 'probe');
    const input = `mod original {\n${rust}}\nmod generated {\n${generated}}\nfn main(){\n${checks.join('\n')}\n}\n`;
    execFileSync('rustc', ['--edition=2021', '-Dwarnings', '-', '-o', binary], {
      input,
      timeout: 30000,
    });
    execFileSync(binary, [], { timeout: 30000 });
    console.log(
      `Matched ${checks.length} interval and line indexing checks against JavaScript.`
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
