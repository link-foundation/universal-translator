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
  it('avoids reserved fixture names without capturing an existing local', () => {
    const fixtures = independentSources(
      'base = 1\nutbase = 2\nstep = base + utbase\ntest = step\nblock = test\nunit = block\ndigits = unit\nprint(digits)'
    );
    expect(fixtures.csharp).toContain('int ututbase = 0;');
    expect(fixtures.csharp).toContain('step = ututbase + utbase;');
    expect(fixtures['csharp@5']).toBe(fixtures.csharp);
    expect(fixtures.vb).toContain('Dim utstep As Long = 0');
    expect(fixtures.zig).toContain('var uttest: i64 = 0;');
    expect(fixtures.nim).toContain('var utblock: int = 0');
    expect(fixtures.pascal).toContain('utunit: Int64;');
    expect(fixtures.ada).toContain('utdigits : Long_Long_Integer');
    expect(fixtures.rocq).toContain('let utdigits := utunit in');
    expect(fixtures.python).toContain('step = base + utbase');
  });
  it('loads wide ARM64 literals from the literal pool', () => {
    const { arm64 } = independentSources(
      'n = 65535\nm = 1000000\nprint(n)\nprint(m)'
    );
    expect(arm64).toContain('mov x0, #65535');
    expect(arm64).toContain('ldr x0, =1000000');
  });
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
