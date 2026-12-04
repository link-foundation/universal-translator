import { describe, expect, it } from 'test-anywhere';
import {
  caseProblems,
  inventoryProblems,
  rosettaTargets,
  verifyContract,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';
import {
  catalogDrift,
  fetchCatalog,
  parseCatalog,
  taskCategories,
} from '../../scripts/rosetta-catalog.mjs';

const page = (pageid, revid) => ({
  pageid,
  ns: 0,
  title: `Task ${pageid}`,
  revisions: [{ revid }],
});

describe('Rosetta Code conformance', () => {
  it('pins every continued page from both categories by page ID and revision', async () => {
    const tasks = await fetchCatalog(async ({ gcmtitle, gcmcontinue }) => {
      if (gcmtitle.endsWith(taskCategories[1])) {
        return { query: { pages: [page(2, 12), page(3, 13)] } };
      }
      if (gcmcontinue === 'more') {
        return { query: { pages: [page(2, 12)] } };
      }
      return {
        query: { pages: [page(1, 11)] },
        continue: { gcmcontinue: 'more' },
      };
    });
    expect(tasks.map(({ pageid, revision }) => [pageid, revision])).toEqual([
      [1, 11],
      [2, 12],
      [3, 13],
    ]);
    expect(tasks[1].categories).toEqual(taskCategories);
    const text = tasks.map((task) => JSON.stringify(task)).join('\n');
    expect(parseCatalog(text)).toEqual(tasks);
    expect(() => parseCatalog(text.split('\n')[0])).toThrow(
      'both task categories'
    );
    expect(catalogDrift(tasks, tasks.slice(1))).toEqual(['removed: Task 1']);
    expect(
      catalogDrift(tasks, [
        { ...tasks[0], title: 'Renamed' },
        ...tasks.slice(1),
      ])
    ).toEqual(['changed title or categories: Renamed']);
  });

  it('requires current textual fixtures and a binary fixture per observation', () => {
    const task = { ...page(1, 11), revision: 11 };
    const test = {
      revision: 11,
      source: '',
      sources: Object.fromEntries(
        rosettaTargets
          .filter((target) => target !== 'javascript')
          .map((target) => [target, ''])
      ),
      runs: [{ stdout: '' }],
      binaries: { wasm: ['AA=='], 'jvm-class': ['AA=='] },
    };
    expect(inventoryProblems([task], new Map()).length).toBe(1);
    expect(inventoryProblems([task], new Map([[1, test]])).length).toBe(0);
    expect(caseProblems({ ...test, revision: 10 }, task)).toEqual([
      'missing contract for the pinned revision',
    ]);
    delete test.sources.python;
    expect(caseProblems(test, task)).toEqual([
      `missing independent source coverage (1/${rosettaTargets.length - 1} non-reference language identifiers)`,
    ]);
    test.sources.python = '';
    expect(
      caseProblems({ ...test, runs: [{ stdout: '' }, { stdout: '' }] }, task)
    ).toEqual([
      'missing wasm source fixtures',
      'missing jvm-class source fixtures',
    ]);
  });

  it('rejects a native output that differs even when both readers agree', () => {
    const test = { source: 'source', runs: [{ stdout: 'expected' }] };
    const engine = {
      translate: (source, from, to) =>
        to === 'javascript' ? 'source' : 'target',
      assertMeaning() {},
    };
    const observe = (source, id) => ({
      stdout: id === 'javascript' ? 'expected' : 'wrong',
      files: [],
    });
    expect(() => verifyPair(test, 'python', engine, observe)).toThrow(
      'stdout differs'
    );
  });

  it('checks original binary output independently of agreeing decoders', () => {
    const task = { title: 'Binary output' };
    const test = {
      source: 'source',
      runs: [{ stdout: 'expected' }],
      binaries: { wasm: ['AA=='], 'jvm-class': ['AQ=='] },
    };
    const engine = {
      name: 'engine',
      binary: () => 'source',
      assertMeaning() {},
    };
    const observed = [];
    const observe = (source, target) => {
      observed.push([target, typeof source]);
      return {
        stdout: target === 'wasm' ? 'wrong' : 'expected',
        files: [],
      };
    };
    const problems = [];
    verifyContract(
      test,
      task,
      [engine, engine],
      (problem) => problems.push(problem),
      [],
      observe
    );
    expect(observed.filter(([target]) => target !== 'javascript')).toEqual([
      ['wasm', 'object'],
      ['jvm-class', 'object'],
    ]);
    expect(problems).toEqual([
      'Binary output / native wasm reference behavior: stdout differs:\nwrong',
    ]);
  });

  it('requires independently written input even when generated Python reads back', () => {
    const test = {
      source: 'source',
      sources: { python: 'idiomatic Python' },
      runs: [{ stdout: 'expected' }],
    };
    const engine = {
      translate(source, from, to) {
        if (from === 'python' && source === test.sources.python) {
          throw new Error('Unsupported syntax in the Python reader');
        }
        return to === 'javascript' ? 'source' : 'generated Python';
      },
      assertMeaning() {},
    };
    const observe = () => ({ stdout: 'expected', files: [] });
    expect(() => verifyPair(test, 'python', engine, observe)).not.toThrow();
    expect(() => verifySource(test, 'python', engine, observe)).toThrow(
      'Unsupported syntax in the Python reader'
    );
    expect(() => verifySource(test, 'python@2', engine, observe)).toThrow(
      'Missing independent python@2 source fixture'
    );
  });
});
