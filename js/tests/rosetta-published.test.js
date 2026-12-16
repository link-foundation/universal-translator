import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { publishedExamples } from '../../scripts/rosetta-code.mjs';
import { inspectExample } from '../../experiments/issue-57-session/published-examples.mjs';
import { observePortableOutput } from '../../experiments/issue-57-session/observe-portable-output.mjs';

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
  it('requires a byte match before checking the target round trips', () => {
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
  it('uses the typed lowering for arrays, calls, comparisons and loops', () => {
    expect(
      observe(
        'function square(n) { return n * n; } const xs = [4, -2, 0]; for (const x of xs) { if (x !== 0) { console.log(square(x)); } }'
      )
    ).toBe('16\n4\n');
  });
  it('rejects host calls, out-of-bounds indexing and excessive computation', () => {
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
});
