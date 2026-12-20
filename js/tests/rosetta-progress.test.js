import { describe, expect, it } from 'test-anywhere';
import {
  checkDirections,
  inventoryProblems,
  inventoryReport,
  remainingTasks,
  verificationReport,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';
import {
  publishedCoverage,
  publishedReport,
  priorityLanguages,
} from '../../scripts/rosetta-coverage.mjs';

const first = { pageid: 1, title: 'First', revision: 42, sha1: 'abc' };
const second = { ...first, pageid: 2, title: 'Second' };
const tasks = [first, second];
const contract = {
  source: 'js',
  sources: { go: 'go', rust: 'rust', python: 'py' },
  revision: 42,
  runs: [{ stdout: 'ok' }],
  binaries: { wasm: ['YQ=='] },
};

describe('Rosetta language progress', () => {
  it('counts unique pinned tasks, distinguishing candidate observations from exact output', () => {
    const paired = new Map([
      [
        1,
        {
          ...first,
          examples: [
            { id: 'python', stage: 'exact' },
            { id: 'python', stage: 'exact' },
            { id: 'go', stage: 'meaning' },
            { id: 'rust', stage: 'future-stage' },
            { id: 'javascript', stage: 'observe' },
          ],
        },
      ],
      [2, { ...second, examples: [{ id: 'go', stage: 'changed' }] }],
    ]);
    const unpaired = new Map([
      [
        1,
        {
          ...first,
          examples: [
            { id: 'python', stage: 'translate' },
            { id: 'go', stage: 'candidate' },
          ],
        },
      ],
      [2, { ...second, examples: [] }],
    ]);
    const audit = publishedCoverage(tasks, paired, unpaired);
    expect(audit.matched).toBe(2);
    expect(audit.languages.get('python')).toEqual({
      available: 1,
      translated: 1,
      equivalent: 1,
      observed: 1,
      exact: 1,
    });
    expect(audit.languages.get('go')).toEqual({
      available: 2,
      translated: 2,
      equivalent: 2,
      observed: 1,
      exact: 0,
    });
    expect(audit.languages.get('rust').translated).toBe(0);
    expect(audit.languages.get('javascript').observed).toBe(0);
    const rows = publishedReport(audit, 2, ['go', 'lua']).slice(-5);
    expect(rows.map((line) => line.split(/\s+/u)[0])).toEqual([
      ...priorityLanguages,
      'lua',
    ]);
    for (const override of [
      { pageid: 2 },
      { revision: 40 },
      { sha1: 'other' },
    ]) {
      paired.set(1, { ...paired.get(1), ...override });
      expect(publishedCoverage(tasks, paired, unpaired).matched).toBe(1);
      paired.set(1, { ...first, examples: [] });
    }
    expect(
      publishedCoverage([{ ...first, sha1: 'stale' }], paired, unpaired).matched
    ).toBe(0);
  });

  it('reports individual current inputs even when the complete task bar is empty', () => {
    const contracts = new Map([
      [1, contract],
      [2, { ...contract, revision: 1 }],
    ]);
    const { summary } = inventoryReport(
      tasks,
      contracts,
      inventoryProblems(tasks, contracts)
    );
    expect(summary).toContain('0/2 populated');
    expect(summary).toContain('1 stale, 1 incomplete');
    for (const id of [...priorityLanguages, 'wasm']) {
      expect(summary).toContain(`  ${id} 1/2`);
    }
    expect(summary).toContain('  jvm-class 0/2');
  });

  it('counts each profile failure once per task and retains the affected stages', () => {
    const failures = [];
    const engine = {
      name: 'test',
      translate: () => 'program',
      assertMeaning: () => {
        throw new Error('different');
      },
    };
    const { summary } = verificationReport(
      tasks,
      (task, report, record) => {
        verifyContract(contract, task, [engine], report, ['go'], {
          observe: () => ({ stdout: 'ok', files: [] }),
          formats: ['jvm-class'],
          record,
        });
      },
      (failure) => failures.push(failure),
      () => {},
      ['go']
    );
    expect(failures.length).toBe(6);
    expect(summary).toMatch(/go\s+0\s+2\s+2/u);
    expect(summary).toMatch(/javascript\s+2\s+2\s+0/u);
    expect(summary).toContain('go / test → go failed on 2 task(s)');
    expect(summary).toContain('jvm-class / binary fixture failed on 2 task(s)');
  });

  it('checks all twelve directed pairs including non-JavaScript sources', () => {
    const failures = [];
    const seen = new Set();
    const engine = {
      name: 'test',
      translate: (source, from, to) => `${source}-${to}`,
      assertMeaning: (source, output, from, to) => {
        seen.add(`${from} → ${to}`);
        if (output === 'py-go') {
          throw new Error('wrong');
        }
      },
    };
    const contracts = new Map([[1, contract]]);
    const result = checkDirections(tasks, contracts, engine, (error) =>
      failures.push(error)
    );
    expect(seen.size).toBe(12);
    expect(failures).toEqual(['1 First / python → go: wrong']);
    expect(result.summary).toContain('1/2 tasks with contract files, 1 absent');
    expect(result.rows).toEqual(['1 First / python → go']);
    contracts.set(2, {
      ...contract,
      sources: { ...contract.sources, rust: undefined },
    });
    expect(
      checkDirections(tasks, contracts, engine, () => {}).rows.length
    ).toBe(5);
    expect(remainingTasks(tasks, contracts, [first])).toEqual([second]);
    expect(remainingTasks(tasks, new Map([[1, contract]]), [first])).toEqual(
      []
    );
  });
});

it('executes all non-reference pairs and attributes a native mismatch to the correct direction', () => {
  const compared = [];
  const failures = [];
  const mock = {
    name: 'mock',
    translate: (source, from, to) => `${from}-${to}`,
    assertMeaning: () => {},
  };
  verifyContract(
    contract,
    first,
    [mock],
    (problem) => failures.push(problem),
    priorityLanguages,
    {
      formats: [],
      direct: true,
      observe: (code, target) => {
        if (/^(python|rust|go)-(python|rust|go)$/u.test(code)) {
          compared.push(code);
          expect(code.endsWith(target)).toBe(true);
        }
        return { stdout: code === 'go-rust' ? 'wrong' : 'ok', files: [] };
      },
    }
  );
  expect(compared.sort()).toEqual([
    'go-python',
    'go-rust',
    'python-go',
    'python-rust',
    'rust-go',
    'rust-python',
  ]);
  expect(failures.length).toBe(1);
  expect(failures[0]).toContain('mock / go → rust');
});
