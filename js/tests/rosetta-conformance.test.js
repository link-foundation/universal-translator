import { describe, expect, it } from 'test-anywhere';
import {
  caseProblems,
  inventoryProblems,
  verifyPair,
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

  it('requires a current contract and a binary fixture per observation', () => {
    const task = { ...page(1, 11), revision: 11 };
    const test = {
      revision: 11,
      source: '',
      runs: [{ stdout: '' }],
      binaries: { wasm: ['AA=='], 'jvm-class': ['AA=='] },
    };
    expect(inventoryProblems([task], new Map()).length).toBe(1);
    expect(inventoryProblems([task], new Map([[1, test]])).length).toBe(0);
    expect(caseProblems({ ...test, revision: 10 }, task)).toEqual([
      'missing contract for the pinned revision',
    ]);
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
});
