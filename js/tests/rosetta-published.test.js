import { itNative as test } from './translation-only.js';
import {
  draftEvidence,
  topics,
} from '../../experiments/issue-57-session/draft-queue.mjs';
import { inspectDrafts } from '../../experiments/issue-57-session/published-directions.mjs';
import {
  draftContracts,
  draftSummary,
} from '../../experiments/issue-57-session/draft-contracts.mjs';
import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import {
  extractSolutions,
  publishedExamples,
} from '../../scripts/rosetta-code.mjs';
import {
  inspectExample,
  inspectUnpaired,
} from '../../experiments/issue-57-session/published-examples.mjs';
import {
  observePortableOutput,
  observePortableStreams,
} from '../../experiments/issue-57-session/observe-portable-output.mjs';

const translator = createTranslator();
const observe = (source) =>
  observePortableOutput(translator.toMeta(source, 'javascript'));
describe('pinned source and published output', () => {
  it('only pairs an adjacent labeled output with its own code block', () => {
    const page = [
      '=={{header|Python}}==',
      '<syntaxhighlight lang="python">print("earlier")</syntaxhighlight>',
      '<syntaxhighlight lang="python">print("later")</syntaxhighlight>',
      '{{out}}<pre>\nlater\n</pre>',
      '<syntaxhighlight lang="text">output</syntaxhighlight>{{out}}<pre>other</pre>',
      '=={{header|JavaScript}}==',
      '<lang javascript>console.log(32);</lang>',
      'More information. {{out}}<pre>32</pre>',
      '<lang javascript>console.log("&lt;");</lang>{{output}}<pre>&lt; </pre>',
    ].join('\n');
    expect([...publishedExamples(page)]).toEqual([
      { id: 'python', source: 'print("later")', stdout: 'later\n' },
      { id: 'javascript', source: 'console.log("<");', stdout: '< ' },
    ]);
  });
  it('reads machine sections and excludes output and build commands', () => {
    const page = [
      '== {{Header|AArch64 Assembly}} ==',
      '<syntaxhighlight lang="gas">adr x0, text</syntaxhighlight>{{out}}<pre>OK</pre>',
      '=={{header|LLVM}}==',
      '<syntaxhighlight lang="llvm">ret i32 0</syntaxhighlight>',
      '<syntaxhighlight lang="make">run:</syntaxhighlight>',
      '=={{header|X86-64 Assembly}}==',
      '<syntaxhighlight lang="nasm">mov rdi, rsi</syntaxhighlight>',
      '<syntaxhighlight lang="gas">mov %rsi, %rdi</syntaxhighlight>',
      '<syntaxhighlight lang="asm">ambiguous</syntaxhighlight>',
      '=={{header|WebAssembly}}==',
      '<lang wat>(module)</lang>',
      '=={{header|SQLite}}==',
      '<syntaxhighlight lang="sqlite3">SELECT 1;</syntaxhighlight>',
      '<lang text>1</lang>{{out}}<pre>1</pre>',
    ].join('\n');
    expect(extractSolutions(page)).toEqual({
      arm64: ['adr x0, text\n'],
      llvm: ['ret i32 0\n'],
      nasm: ['mov rdi, rsi\n'],
      gas: ['mov %rsi, %rdi\n'],
      wat: ['(module)\n'],
      sql: ['SELECT 1;\n'],
    });
    expect([...publishedExamples(page)]).toEqual([
      { id: 'arm64', source: 'adr x0, text', stdout: 'OK' },
    ]);
  });
  test('requires a byte match before checking the target round trips', () => {
    const sample = { id: 'python', source: 'print(2 + 3)', stdout: '5\n' };
    const report = inspectExample(sample, ['rust', 'english', 'javascript']);
    expect(report.stage).toBe('exact');
    expect(report.failures).toEqual({});
    expect(report.targets).toBe(3);
    expect(inspectExample({ ...sample, stdout: '5' }, []).stage).toBe(
      'trailing-newline'
    );
    expect(inspectExample({ ...sample, stdout: '6\n' }, []).stage).toBe(
      'mismatch'
    );
    expect(
      inspectExample({ ...sample, source: '\n'.repeat(401) }, []).stage
    ).toBe('size');
  });
  test('uses the typed lowering for arrays, calls, comparisons and loops', () => {
    expect(
      observe(
        'function square(n) { return n * n; } const xs = [4, -2, 0]; for (const x of xs) { if (x !== 0) { console.log(square(x)); } }'
      )
    ).toBe('16\n4\n');
  });
  test('observes floor division and modulo with either sign of divisor', () => {
    const source =
      'print(-7 // 3)\nprint(-7 % 3)\nprint(7 // -3)\nprint(7 % -3)\n';
    expect(observePortableOutput(translator.toMeta(source, 'python'))).toBe(
      '-3\n2\n-3\n-2\n'
    );
  });
  test('rejects host calls, out-of-bounds indexing and excessive computation', () => {
    expect(() =>
      observe(
        "import { readLine } from './common-library.mjs'; console.log(readLine());"
      )
    ).toThrow();
    expect(() => observe('const xs = [4]; console.log(xs[1]);')).toThrow();
    expect(() =>
      observe('let counter = 0; while (counter < 50000) { counter += 1; }')
    ).toThrow('instruction limit');
  });
  test('requires an explicit two-stream observation for standard error', () => {
    const program = translator.toMeta(
      'console.log("one"); console.error("two"); console.log("three");',
      'javascript'
    );
    expect(() => observePortableOutput(program)).toThrow('print-error-text');
    expect(observePortableStreams(program)).toEqual({
      stdout: 'one\nthree\n',
      stderr: 'two\n',
    });
  });
});

it('drafts separate observations without voting by duplicate program count', () => {
  const page = {
    pageid: 42,
    revision: 3,
    sha1: 'pin',
    wikitext: [
      '=={{header|Python}}==',
      '<lang python>print(1)</lang>{{out}}<pre>1\n</pre>',
      '<lang python>print(1)</lang>{{out}}<pre>1\n</pre>',
      '<lang python>print(2)</lang>{{out}}<pre>2\n</pre>',
      '<lang python>print(3)</lang>',
      '=={{header|JavaScript}}==',
      '<lang javascript>console.log(2)</lang>{{out}}<pre>2\n</pre>',
      '<lang javascript>console.log(1)</lang>{{out}}<pre>1</pre>',
    ].join('\n'),
  };
  const drafts = draftContracts(page);
  expect(drafts.length).toBe(4);
  expect(drafts[3].runs).toEqual([]);
  expect(drafts[3].alternatives.python).toEqual(['print(3)']);
  expect(drafts[0].alternatives).toEqual({
    python: ['print(2)'],
    javascript: ['console.log(2)'],
  });
  expect(drafts[1].alternatives).toEqual({ python: ['print(1)'] });
  expect(drafts[2].runs).toEqual([{ stdout: '1' }]);
  const summary = draftSummary(page, drafts);
  expect(summary.groups[0].programs.python[0].length).toBe(64);
  expect(JSON.stringify(summary).includes('print(')).toBe(false);
  expect(draftContracts({ ...page, wikitext: '' })).toEqual([]);
});

it('pairs spaced output markers and explicitly typed text without consuming a second program', () => {
  const page = [
    '=={{header|Python}}==',
    '<lang python>print(1)</lang>{{ out }}<pre>1\n</pre>',
    '<lang python>print(2)</lang>Output: <pre >\n 2 </pre>',
    '<lang python>print(3)</lang>{{ Output }}\n<syntaxhighlight lang="text">3</syntaxhighlight>',
    '<lang python>print(4)</lang>Output: <syntaxhighlight lang="python">print(5)</syntaxhighlight>',
    '<lang python>print(6)</lang>{{out|incorrect}}<pre>7</pre>',
    '<lang python>print(8)</lang>{{out}}more text<pre>8</pre>',
  ].join('\n');
  expect(
    [...publishedExamples(page)].map(({ source, stdout }) => [source, stdout])
  ).toEqual([
    ['print(1)', '1\n'],
    ['print(2)', ' 2 '],
    ['print(3)', '3'],
  ]);
});

test('separates bounded matches for unpaired blocks from published observations', () => {
  const source = [
    '=={{header|Python}}==',
    '<lang python>print(1 + 1)</lang>',
    '<lang python>print(3)</lang>',
    '<lang python>print(4)</lang>{{out}}<pre>4\n</pre>',
  ].join('\n');
  const label =
    '\n=={{header|JavaScript}}==\n<lang javascript>console.log(2)</lang>{{out}}<pre>2\n</pre>';
  const reports = inspectUnpaired(source + label, ['rust']);
  expect(reports.map(({ stage }) => stage)).toEqual(['candidate', 'unpaired']);
  expect(reports[0].failures).toEqual({});
  expect(reports[0].output.length).toBe(64);
  expect(inspectUnpaired(source, [])[0].stage).toBe('unpaired');
  expect(inspectUnpaired(source + label.replace('2\n', '2'), [])[0].stage).toBe(
    'unpaired'
  );
});

test('ranks matching outputs only after all three translations preserve the observation', () => {
  const { groups } = inspectDrafts({
    pageid: 42,
    revision: 3,
    sha1: 'pin',
    wikitext: [
      '=={{header|Python}}==',
      '<lang python>print(1)</lang>{{out}}<pre>1\n</pre>',
      '<lang python>print(8)</lang>{{out}}<pre>1\n</pre>',
      '<lang python>print(2)</lang>{{out}}<pre>2\n</pre>',
      '<lang python>print(3)</lang>',
      '=={{header|JavaScript}}==',
      '<lang javascript>console.log(2)</lang>{{out}}<pre>2\n</pre>',
    ].join('\n'),
  });
  expect(groups.map(({ matches }) => matches)).toEqual([
    ['python', 'javascript'],
    ['python'],
    [],
  ]);
  expect(groups[0].programs[0].directions).toEqual({
    javascript: 'observed',
    rust: 'observed',
    go: 'observed',
  });
  expect(groups[1].programs[1].stage).toBe('different');
  expect(groups[2].programs[0].stage).toBe('unpaired');
  expect(JSON.stringify(groups).includes('print(')).toBe(false);
});

describe('reviewing related pinned tasks in bulk', () => {
  it('uses explicit metadata before solutions and ignores commented or displayed examples', () => {
    const page = [
      '<!--\n=={{header|Python}}==\n-->',
      '{{draft task|String manipulation}}',
      '[[Category:String_manipulation]] [[Category:Sorting|Key]]',
      '<!-- [[Category:Not active]] -->',
      '<pre>[[Category:Example]]</pre>',
      '{{task|date=2026}}',
      '=={{header|Python}}==',
      '[[Category:Unrelated]]',
    ].join('\n');
    expect(topics(page)).toEqual(['sorting', 'string manipulation']);
    expect(topics('{{task}}')).toEqual([]);
    expect(topics('{{task|missing} [[Category:missing]')).toEqual([]);
  });

  it('separates missing inputs and read failures from independently labeled outputs', () => {
    const page = {
      pageid: 42,
      revision: 99,
      sha1: 'abc',
      wikitext: '{{task}}',
    };
    const evidence = draftEvidence();
    evidence.record('python', undefined, '5\n');
    evidence.record('python', undefined, '5\n');
    evidence.record('go', 'Expected', '5\n');
    evidence.record('rust', undefined, '5');
    evidence.record('javascript', undefined, undefined);
    expect(evidence.finish(page).samePublishedOutput).toEqual([]);
    evidence.record('javascript', undefined, '5\n');
    const row = evidence.finish(page);
    expect(row.inputs).toBe('absent');
    expect(row.readable).toBe(3);
    expect(row.samePublishedOutput).toEqual(['javascript', 'python']);
    expect(row.languages.go).toEqual({
      blocks: 1,
      read: 0,
      pairedRead: 0,
      errors: { Expected: 1 },
    });
    expect(evidence.finish(page, { revision: 98 }).inputs).toBe('stale');
    expect(evidence.finish(page, { revision: 99 }).inputs).toBe('incomplete');
    expect(JSON.stringify(row)).not.toContain('5\\n');
  });
});
