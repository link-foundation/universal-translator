import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import { tasks } from '../../examples/rosetta/integer-search/tasks.mjs';
import { independentSources } from '../../experiments/issue-57-session/integer-fixtures.mjs';
import {
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();
describe('pinned integer searches', () => {
  for (const { pageid, revision, js, python, expected } of tasks) {
    it(`reproduces the independent sources and rows of page ${pageid}`, () => {
      const fixture = JSON.parse(
        readFileSync(
          new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
          'utf8'
        )
      );
      expect(fixture.revision).toBe(revision);
      expect(fixture.source).toBe(`${js}\n`);
      expect(fixture.sources).toEqual(independentSources(python));
      expect(fixture.runs).toEqual([{ stdout: [...expected, ''].join('\n') }]);
      for (const target of [
        'javascript',
        'python',
        'jvm',
        'llvm',
        'rocq',
        'sql',
      ]) {
        verifySource(fixture, target, engine);
      }
    });
  }
  it('refuses expressions and control flow outside the fixture language', () => {
    for (const source of [
      'print(missing)',
      'x = 1 + 2 + 3',
      'x = run()',
      'if 1 + 1:',
      'while 1 < 3:\n  x = 1',
    ]) {
      expect(() => independentSources(source)).toThrow();
    }
  });
});
