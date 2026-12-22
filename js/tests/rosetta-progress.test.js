import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  attachControlled,
  controlledFile,
  recipeProfiles,
  expand,
  verifiedInput,
} from '../../examples/rosetta/priority/controlled.mjs';
import {
  attachEditions,
  editionInputs,
  pythonEditions,
} from '../../examples/rosetta/priority/python-editions.mjs';
import {
  ecmaProfiles,
  ecmaSource,
} from '../../examples/rosetta/priority/ecmascript.mjs';
import {
  luaProfiles,
  luaSource,
} from '../../examples/rosetta/priority/lua.mjs';
import { naturalLanguageIds } from '../src/natural/catalog.js';
import { probeReadback } from '../../experiments/issue-57-session/priority-readback.mjs';
import { readdir, readFile } from 'node:fs/promises';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import {
  dictionaries,
  dictionaryTasks,
} from '../../examples/rosetta/priority/dictionary.mjs';
import { fixtureGroups } from '../../examples/rosetta/priority/fixtures.mjs';
import { describe, expect, it } from 'test-anywhere';
import { createDirectionTranslator } from '../src/translator.js';
import {
  checkDirections,
  checkDirectionSources,
  javascriptEngine,
  priorityGroups,
  prepareChecked,
  inventoryProblems,
  inventoryReport,
  remainingTasks,
  selectTaskShard,
  verificationReport,
  verifyContract,
  verifySource,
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

function priorityFixture() {
  const profiles = naturalLanguageIds();
  const rows = [[0, 'print-line', { value: ['number', '42'] }]];
  const python = 'print(42)';
  const recipe = {
    pageid: first.pageid,
    revision: first.revision,
    pythonSha256: createHash('sha256').update(python).digest('hex'),
    rows,
    sha256: expand(rows).sha256,
  };
  const make = () =>
    new Map([
      [
        first.pageid,
        {
          ...contract,
          scope: 'priority',
          binaries: undefined,
          sources: { ...contract.sources, python },
        },
      ],
    ]);
  const line = JSON.stringify(recipe);

  return { profiles, recipe, python, make, line };
}

describe('Python edition priority inputs', () => {
  const { recipe, python, make, line } = priorityFixture();
  const unchanged = {
    pageid: first.pageid,
    revision: first.revision,
    pythonSha256: recipe.pythonSha256,
    sha35: recipe.pythonSha256,
    sha27: recipe.pythonSha256,
    py35: [],
    py27: [],
  };
  const edition = JSON.stringify(unchanged);

  it('checks independent Python editions once alongside controlled inputs', () => {
    const fixtures = make();
    attachControlled(fixtures, [line]);
    attachEditions(fixtures, [edition]);
    const combined = [...recipeProfiles, ...pythonEditions];
    const group = priorityGroups([first], fixtures, combined)[1];
    expect(group.problems).toEqual([]);
    expect(group.targets).toEqual([...priorityLanguages, ...combined]);
    for (const id of ['javascript@es5', 'typescript']) {
      expect(group.generatedTargets.includes(id)).toBe(false);
      expect(fixtures.get(1).sources[id]).toBe('console.log(42);\n');
    }
    for (const id of luaProfiles) {
      expect(group.generatedTargets.includes(id)).toBe(false);
      expect(verifiedInput(fixtures.get(1), id)).toBe(true);
      expect(fixtures.get(1).sources[id]).toBe(
        id === 'lua' ? 'print(42)\n' : 'io.write(tostring(42), "\\n")\n'
      );
    }
    expect(group.generatedTargets.includes('ruby')).toBe(false);
    expect(verifiedInput(fixtures.get(1), 'ruby')).toBe(true);
    expect(fixtures.get(1).sources.ruby).toBe('print(42, "\\n")\n');
    for (const id of ['php', 'php@5']) {
      expect(group.generatedTargets.includes(id)).toBe(false);
      expect(verifiedInput(fixtures.get(1), id)).toBe(true);
      expect(fixtures.get(1).sources[id]).toBe('<?php\necho 42, "\\n";\n');
    }
    expect(group.generatedTargets.includes('perl')).toBe(false);
    expect(verifiedInput(fixtures.get(1), 'perl')).toBe(true);
    expect(fixtures.get(1).sources.perl).toBe(
      'use strict;\nuse warnings;\nprint(42 . "\\n");\n'
    );
    expect(group.readbackTargets.includes('julia')).toBe(false);
    expect(verifiedInput(fixtures.get(1), 'julia')).toBe(true);
    expect(fixtures.get(1).sources.julia).toBe(
      'function main()\n  println(42)\nend\nmain()\n'
    );
    expect(group.generatedTargets.includes('r')).toBe(false);
    expect(verifiedInput(fixtures.get(1), 'r')).toBe(true);
    expect(fixtures.get(1).sources.r).toContain(
      'cat(ut_integer_text(42), "\\n", sep = "")\n'
    );
    for (const id of pythonEditions) {
      expect(group.generatedTargets.includes(id)).toBe(false);
      expect(fixtures.get(1).sources[id]).toBe(python);
    }
    expect(inventoryProblems([first], fixtures)[0].problems).toEqual([
      'missing independent source coverage (34/122 non-reference language identifiers)',
      'missing wasm source fixtures',
      'missing jvm-class source fixtures',
    ]);
  });

  it('applies byte offsets to the previous Python edition', () => {
    const current = 'print("α",1_000)';
    const old = 'print("α",1000)';
    const legacy = 'print "α",1000';
    const digest = (text) => createHash('sha256').update(text).digest('hex');
    const test = make().get(1);
    test.sources.python = current;
    expect(
      editionInputs(test, {
        ...unchanged,
        pythonSha256: digest(current),
        py35: [[11, 16, '1000']],
        sha35: digest(old),
        py27: [
          [5, 6, ' '],
          [15, 16, ''],
        ],
        sha27: digest(legacy),
      })
    ).toEqual({
      'python@3.13': current,
      'python@3.12': current,
      'python@3.5': old,
      'python@2': legacy,
    });
  });

  it('rejects missing, duplicate, stale and invalid edition edits', () => {
    assert.throws(() => attachEditions(make(), []), /Missing Python/u);
    assert.throws(
      () => attachEditions(make(), [edition, edition]),
      /Duplicate/u
    );
    for (const patch of [
      { pageid: 3 },
      { revision: 0 },
      { pythonSha256: '' },
      { sha35: '' },
      { sha27: '' },
      { py35: [[-1, 0, '']] },
      {
        py27: [
          [0, 3, ''],
          [2, 4, ''],
        ],
      },
      { py27: [[0, 20, '']] },
    ]) {
      assert.throws(
        () =>
          attachEditions(make(), [JSON.stringify({ ...unchanged, ...patch })]),
        /unexpected|Stale|Invalid/u
      );
    }
    const duplicate = make();
    duplicate.get(1).sources['python@2'] = python;
    assert.throws(() => attachEditions(duplicate, [edition]), /Duplicate/u);
  });
});

describe('ECMAScript priority inputs', () => {
  const es5 = 'javascript@es5';
  const operands = { left: ['number', '7'], right: ['number', '2'] };
  const print = (value) => [0, 'print-line', { value }];

  it('distinguishes integer quotients and escapes ES5 line separators', () => {
    const rows = [
      print(['integer-divide', operands]),
      print(['divide', operands]),
      print(['text', 'a\u2028b\u2029c']),
    ];
    for (const id of ecmaProfiles) {
      const code = ecmaSource(rows, id);
      assert.ok(
        code.includes(id === es5 ? 'ut_trunc(7 / 2)' : 'Math.trunc(7 / 2)')
      );
      assert.ok(code.includes('console.log((7 / 2));'));
      assert.ok(code.includes('"a\\u2028b\\u2029c"'));
    }
  });

  it('initializes every ES5 element before returning an array', () => {
    const value = [
      'new-array',
      { length: ['number', '3'], fill: ['number', '17'] },
    ];
    const rows = [
      [0, 'function-without-parameters', { name: ['name', 'create'] }],
      [1, 'return-value', { value }],
    ];
    const code = ecmaSource(rows, es5);
    assert.ok(code.includes('result[index] = 17;'));
    assert.ok(code.includes('return result;'));
    assert.ok(!code.includes('.fill('));
    assert.throws(() => ecmaSource([print(value)], es5), /needs a local/u);
  });

  it('rejects unknown syntax and malformed inclusive ranges', () => {
    assert.throws(
      () => ecmaSource([print(['unknown'])], es5),
      /Unsupported expression/u
    );
    assert.throws(
      () =>
        ecmaSource(
          [[0, 'for', { variable: ['name', 'i'], last: ['number', '3'] }]],
          es5
        ),
      /inclusive range/u
    );
    assert.throws(() => ecmaSource([[1, 'return', {}]], es5), /indentation/u);
  });

  it('preserves scalar ordering of U+E000 and the apple on page 10225', async () => {
    const line = (await readFile(controlledFile, 'utf8'))
      .split('\n')
      .find((row) => row.startsWith('{"pageid":10225,'));
    const { sources } = expand(JSON.parse(line).rows);
    const file = new URL('../../examples/rosetta/10225.json', import.meta.url);
    const fixture = JSON.parse(await readFile(file, 'utf8'));
    const engine = javascriptEngine();
    for (const id of ecmaProfiles) {
      assert.match(sources[id], /if \(\(ut_scalar_compare\(/u);
      verifySource({ ...fixture, sources }, id, engine);
    }
  });
});

describe('Lua priority inputs', () => {
  const name = ['name', 'total'];
  const zero = ['number', '0'];
  const text = ['text', 'sum: '];

  it('distinguishes numbers from strings in Lua 5.1 concatenation', () => {
    const rows = [
      [0, 'declare', { name, value: ['number', '9007199254740991'] }],
      [0, 'print-line', { value: ['join', { left: text, right: name }] }],
      [
        0,
        'print-line',
        { value: ['format-text', { value: ['negate', { operand: zero }] }] },
      ],
    ];
    const output = luaSource(rows, 'lua@5.1');
    assert.ok(output.includes('"sum: " .. ut_integer_text(total)'));
    assert.ok(output.includes('ut_integer_text((-(0)))'));
    assert.ok(!luaSource(rows, 'lua').includes('ut_integer_text'));
  });

  it('gives successive sieve loops separate bounds and strides', () => {
    const loop = (n) => [
      0,
      'for-stepped',
      { variable: ['name', n], start: zero, end: name, step: name },
    ];
    const rows = [
      [0, 'declare', { name, value: ['number', '2'] }],
      loop('i'),
      loop('j'),
    ];
    for (const id of luaProfiles) {
      const code = luaSource(rows, id);
      const locals = [...code.matchAll(/local (\w+) = total/gu)].map(
        (match) => match[1]
      );
      expect(new Set(locals).size).toBe(4);
      assert.ok(code.includes('j = j + stride'));
    }
  });

  it('escapes only real NULs and separates addition from text concatenation', () => {
    const rows = [
      [0, 'declare', { name, value: ['text', '\\u0000\0'] }],
      [0, 'print-line', { value: ['add', { left: name, right: text }] }],
      [0, 'print-line', { value: ['add', { left: zero, right: zero }] }],
    ];
    const code = luaSource(rows, 'lua');
    assert.ok(code.includes('"\\\\u0000\\000"'));
    assert.ok(code.includes('total .. "sum: "'));
    assert.ok(code.includes('0 + 0'));
    assert.throws(() => luaSource(rows, 'invalid'), /Unknown Lua/u);
  });
});

describe('controlled priority inputs', () => {
  const { profiles, recipe, make, line } = priorityFixture();
  it('requires independently spelled inputs, with binary and other coverage still outstanding', () => {
    const fixtures = make();
    const test = fixtures.get(1);
    expect(priorityGroups([first], fixtures, profiles)[1].problems.length).toBe(
      1
    );
    attachControlled(fixtures, [line]);
    expect(verifiedInput(test, 'english')).toBe(false);
    const group = priorityGroups([first], fixtures, profiles)[1];
    expect(group.problems).toEqual([]);
    expect(group.targets).toEqual([...priorityLanguages, ...profiles]);
    expect(verifiedInput(test, 'english')).toBe(true);
    expect(verifiedInput(test, 'python')).toBe(false);
    expect(test.sources.english).toBe('Write 42 and end the line.\n');
    expect(test.sources.french).not.toBe(test.sources.english);
    expect(inventoryProblems([first], fixtures)[0].problems).toEqual([
      'missing independent source coverage (38/122 non-reference language identifiers)',
      'missing wasm source fixtures',
      'missing jvm-class source fixtures',
    ]);
  });

  it('rejects missing, duplicate, stale and altered controlled recipes', () => {
    assert.throws(() => attachControlled(make(), []), /Missing controlled/u);
    assert.throws(() => attachControlled(make(), [line, line]), /Duplicate/u);
    for (const patch of [
      { pageid: 3 },
      { revision: 0 },
      { pythonSha256: '' },
    ]) {
      assert.throws(
        () =>
          attachControlled(make(), [JSON.stringify({ ...recipe, ...patch })]),
        /unexpected|Stale/u
      );
    }
    const fixtures = make();
    attachControlled(fixtures, [JSON.stringify({ ...recipe, sha256: 'bad' })]);
    assert.throws(
      () => inventoryProblems([first], fixtures),
      /Changed controlled/u
    );
    assert.throws(() => expand([]), /Empty/u);
    assert.throws(() => expand([[0, 'print-line', {}]]), /Missing/u);
    assert.throws(() => expand([[0, 'return', { extra: 1 }]]), /Unused/u);
    const duplicate = make();
    duplicate.get(1).sources.english = 'already present';
    assert.throws(
      () => attachControlled(duplicate, [line]),
      /Duplicate english/u
    );
  });

  it('shares execution only for identical controlled readbacks with the same input', () => {
    const observed = [];
    const comparisons = [];
    const errors = [];
    const engine = {
      name: 'mock',
      translate: (_, from, to) => (to === 'javascript' ? 'readback' : to),
      assertMeaning: (...args) => comparisons.push(args),
    };
    verifyContract(
      {
        ...contract,
        sources: { english: 'first', french: 'second' },
        runs: ['a', 'b'].map((input) => ({ input, stdout: input })),
      },
      first,
      [engine],
      (err) => errors.push(err),
      ['english', 'french'],
      {
        formats: [],
        observe(code, target, fixture) {
          observed.push([code, target, fixture.input]);
          return { stdout: fixture.input, files: [] };
        },
      }
    );
    expect(errors).toEqual([]);
    expect(comparisons.length).toBe(6);
    expect(observed).toEqual([
      ['js', 'javascript', 'a'],
      ['js', 'javascript', 'b'],
      ['readback', 'javascript', 'a'],
      ['readback', 'javascript', 'b'],
    ]);
  });
});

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

it('runs each distinct stdout-only program once per target and task while checking every translation', () => {
  const calls = [];
  const meanings = [];
  const records = [];
  const failures = [];
  const engines = ['first', 'second'].map((name) => ({
    name,
    translate: (source, from, to) =>
      from === 'go' && to === 'rust' ? 'wrong' : 'same',
    assertMeaning: (...args) => meanings.push([name, ...args]),
  }));
  const check = (runs) =>
    verifyContract(
      { ...contract, runs },
      first,
      engines,
      (error) => failures.push(error),
      priorityLanguages,
      {
        formats: [],
        direct: true,
        observe: (code, target) => {
          calls.push([target, code]);
          return { files: [], stdout: code === 'wrong' ? 'bad' : 'ok' };
        },
        record: (...args) => records.push(args),
      }
    );
  check(contract.runs);
  // Four independent sources, one common output per target and a bad variant.
  expect(calls.length).toBe(9);
  expect(meanings.length).toBe(34);
  expect(records.length).toBe(30);
  expect(failures.length).toBe(2);
  expect(failures[0]).toContain('first / go → rust');
  expect(failures[1]).toContain('second / go → rust');
  check(contract.runs);
  expect(calls.length).toBe(18);
  for (const runs of [
    [{ stdout: 'ok', args: ['one'] }],
    [{ stdout: 'ok', randomDraws: [0.25] }],
    [{ stdout: 'ok' }, { stdout: 'ok' }],
  ]) {
    calls.length = 0;
    check(runs);
    // Both go → rust probes stop at the first incorrect observation.
    expect(calls.length).toBe(36 * runs.length + 2);
  }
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

it('requires current inputs in every selected language while retaining all full inventory gaps', () => {
  const draft = { ...contract, scope: 'priority', binaries: undefined };
  const fixtures = new Map([
    [1, draft],
    [2, contract],
  ]);
  const [regular, partial] = priorityGroups(tasks, fixtures);
  expect(regular.tasks).toEqual([second]);
  expect(regular.problems).toEqual(inventoryProblems([second], fixtures));
  expect(regular.formats).toEqual(['wasm', 'jvm-class']);
  expect(partial.tasks).toEqual([first]);
  expect(partial.problems).toEqual([]);
  expect(partial.formats).toEqual([]);
  expect(partial.generatedTargets).toEqual([
    'c',
    'ruby',
    'cpp',
    'java',
    'typescript',
    'javascript@es5',
    'php',
    'perl',
    'python@2',
    'python@3.5',
    'python@3.12',
    'python@3.13',
    'lua',
    'lua@5.1',
    'r',
  ]);
  expect(regular.generatedTargets).toEqual([]);
  expect(regular.readbackTargets).toEqual([]);
  expect(partial.readbackTargets).toEqual([
    'nim',
    'julia',
    'dart',
    'zig',
    'scala',
    'scala@2.9',
    'kotlin',
    'groovy',
    'csharp',
    'swift',
    'vb',
    'd',
    'ada',
    'pascal',
  ]);
  expect(inventoryProblems(tasks, fixtures)[0].problems).toEqual([
    'missing independent source coverage (119/122 non-reference language identifiers)',
    'missing wasm source fixtures',
    'missing jvm-class source fixtures',
  ]);
  for (const change of [
    { revision: 1 },
    { runs: [] },
    { runs: [{ stdout: false }] },
    { source: undefined },
    ...Object.keys(draft.sources).map((id) => ({
      sources: { ...draft.sources, [id]: undefined },
    })),
  ]) {
    fixtures.set(1, { ...draft, ...change });
    expect(priorityGroups(tasks, fixtures)[1].problems.length).toBe(1);
  }
  expect(
    verificationReport(
      [first],
      () => {},
      () => {},
      () => {},
      priorityLanguages,
      []
    ).summary
  ).toContain('4 textual profiles and 0 binary formats');
});

it('preserves each identifier in all twelve direct translations for both tasks', async () => {
  const engine = javascriptEngine();
  for (const [pageid, revision, names] of [
    [6667, 415689, ['dog', 'Dog', 'DOG']],
    [7361, 413955, ['Δ']],
  ]) {
    const fixture = JSON.parse(
      await readFile(
        new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
        'utf8'
      )
    );
    const task = { pageid, revision, title: String(pageid) };
    const contracts = new Map([[pageid, fixture]]);
    expect(priorityGroups([task], contracts)[1].tasks).toEqual([task]);
    const failures = [];
    let comparisons = 0;
    checkDirections(
      [task],
      contracts,
      {
        ...engine,
        translate(source, from, to) {
          const output = engine.translate(source, from, to);
          for (const name of names) {
            expect(output.split(name).length).toBeGreaterThanOrEqual(3);
          }
          comparisons++;
          return output;
        },
      },
      (error) => failures.push(error)
    );
    expect(failures).toEqual([]);
    expect(comparisons).toBe(12);
  }
});

it('reports every directed pair for both engines during native verification', () => {
  const mock = (name) => ({
    name,
    translate: (_source, from, to) => `${name}-${from}-${to}`,
    assertMeaning: () => {},
  });
  const errors = [];
  const { summary } = verificationReport(
    tasks,
    (task, report, record) =>
      verifyContract(
        contract,
        task,
        [mock('JavaScript'), mock('Rust')],
        report,
        priorityLanguages,
        {
          record,
          direct: true,
          formats: [],
          observe: (code) => ({
            stdout: code === 'Rust-python-go' ? 'wrong' : 'ok',
            files: [],
          }),
        }
      ),
    (err) => errors.push(err),
    () => {},
    priorityLanguages,
    []
  );
  expect(errors.length).toBe(2);
  const rows = summary
    .split('\n')
    .filter((line) => /^(JavaScript|Rust) \/ /u.test(line));
  expect(rows.length).toBe(24);
  for (const engine of ['JavaScript', 'Rust']) {
    for (const from of priorityLanguages) {
      for (const to of priorityLanguages) {
        if (from === to) {
          continue;
        }
        const label = `${engine} / ${from} → ${to}`;
        const row = rows.find((line) => line.startsWith(label));
        expect(row.slice(label.length).trim().split(/\s+/u)).toEqual(
          label === 'Rust / python → go' ? ['0', '2', '2'] : ['2', '2', '0']
        );
      }
    }
  }
});

it('assigns every noninteger page to exactly one active CI shard', async () => {
  const read = (name) =>
    readFile(new URL(`../../${name}`, import.meta.url), 'utf8');
  const matrix = await read('.github/workflows/cross-language.yml');
  const script = await read('scripts/check-cross-language.sh');
  expect(
    script.split(
      'LUA="${LUA:-lua5.4}" bun scripts/check-rosetta.mjs probe-priority'
    ).length
  ).toBe(3);
  const groups = [...matrix.matchAll(/- group: rosetta-priority-(\d+)/gu)].map(
    (match) => match[1]
  );
  expect(groups).toEqual(Array.from({ length: 48 }, (_, i) => String(i + 1)));
  expect(script).toContain(
    'rosetta-priority-[1-9]|rosetta-priority-[123][0-9]|rosetta-priority-4[0-8])'
  );
  expect(script).toContain('probe-priority "$translator" "${phase##*-}/48"');
  const { tasks: integers } =
    await import('../../examples/rosetta/integer-search/tasks.mjs');
  const files = await readdir(
    new URL('../../examples/rosetta/', import.meta.url)
  );
  const contracts = new Set(
    files
      .filter((file) => /^\d+\.json$/u.test(file))
      .map((file) => Number(file.slice(0, -5)))
  );
  const pages = remainingTasks(await readCatalog(), contracts, integers).map(
    ({ pageid }) => pageid
  );
  const assigned = groups.flatMap((index) => {
    const shard = selectTaskShard(pages, `${index}/${groups.length}`);
    assert(
      shard.length <= 24,
      `priority shard ${index} has ${shard.length} tasks`
    );
    return shard;
  });
  expect(assigned.sort((a, b) => a - b)).toEqual(pages.sort((a, b) => a - b));
});

it('runs each full dictionary once outside the scalar checks', async () => {
  const read = (file) =>
    readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
  const matrix = await read('.github/workflows/cross-language.yml');
  const script = await read('scripts/check-cross-language.sh');
  const pages = [];
  for (const name of ['unixdict', 'words']) {
    expect(matrix).toContain(`group: rosetta-${name}\n`);
    expect(script).toContain(`"$phase" == rosetta-${name} ]]`);
    expect(script).toContain(
      `dictionary.mjs "$translator" "$${name}" --file ${name}.txt`
    );
    const selected = dictionaryTasks(`${name}.txt`);
    assert(selected.length > 0);
    pages.push(...selected.map(({ pageid }) => pageid));
  }
  expect(pages.sort()).toEqual(dictionaries.map(({ pageid }) => pageid).sort());
});

describe('independent programs and expected observations', () => {
  const engine = javascriptEngine();

  it('avoids a nested R helper call for each decimal digit on page 12038', async () => {
    const { source } = JSON.parse(
      await readFile(
        new URL('../../examples/rosetta/12038.json', import.meta.url),
        'utf8'
      )
    );
    const r = engine.translate(source, 'javascript', 'r');
    const cycle = r.match(/while \(r != 1 .*?\{([^}]+)\}/u);
    assert.ok(cycle);
    assert.ok(!cycle[1].includes('ut_integer_remainder('));
    assert.ok(cycle[1].includes('%/%'));
  });
  const generated = new Map();
  for (const [pages, build] of fixtureGroups) {
    for (const page of pages) {
      assert(!generated.has(page.pageid), `Duplicate page ${page.pageid}`);
      generated.set(page.pageid, () => build(page));
    }
  }
  // These independent programs are written directly in the contract files.
  const standalone = [
    272, 403, 451, 552, 634, 1180, 1595, 2312, 2330, 2437, 5191, 5351, 6667,
    7032, 7361, 7414, 8013, 10805, 10848, 12142,
  ];
  const pages = [...generated.keys(), ...standalone];
  it('documents every four-language case once with the matching file', async () => {
    const file = new URL('../../examples/rosetta/priority.md', import.meta.url);
    const rows = [
      ...(await readFile(file, 'utf8')).matchAll(
        /^\| \[(\d+)\]\((\d+)\.json\)/gmu
      ),
    ];
    for (const [, id, target] of rows) {
      expect(id).toBe(target);
    }
    expect(new Set(pages).size).toBe(pages.length);
    expect(rows.map(([, id]) => Number(id)).sort((a, b) => a - b)).toEqual(
      [...pages].sort((a, b) => a - b)
    );
  });
  for (const pageid of pages) {
    it(`reproduces all four sources for page ${pageid}`, async () => {
      const file = new URL(
        `../../examples/rosetta/${pageid}.json`,
        import.meta.url
      );
      const contract = JSON.parse(await readFile(file, 'utf8'));
      expect(contract.scope).toBe('priority');
      const build = generated.get(pageid);
      if (build) {
        expect(contract).toEqual(build());
      }
      for (const id of priorityLanguages) {
        verifySource(contract, id, engine);
      }
    });
  }
});

it('checks generated outputs and readbacks without crediting them as independent inputs', () => {
  const failures = [];
  const observed = [];
  const calls = [];
  const engine = {
    name: 'batch',
    translateBatch(requests) {
      calls.push(requests.length);
      return requests.map(({ source, to }) => ({
        translation: `${source}-${to}`,
      }));
    },
  };
  verifyContract(
    contract,
    first,
    [engine],
    (problem) => failures.push(problem),
    priorityLanguages,
    {
      formats: [],
      direct: true,
      generatedTargets: [
        'c',
        'ruby',
        'cpp',
        'java',
        'typescript',
        'javascript@es5',
        'php',
        'perl',
        'lua',
        'lua@5.1',
        'r',
        'go',
      ],
      observe: (text, target) => {
        observed.push(`${text}/${target}`);
        return { stdout: text === 'js-c' ? 'wrong' : 'ok', files: [] };
      },
    }
  );
  // Eight reverse checks spill into a second CLI call.
  expect(calls).toEqual([15, 16, 8]);
  for (const id of [
    'c',
    'ruby',
    'cpp',
    'java',
    'typescript',
    'javascript@es5',
    'php',
    'perl',
    'lua',
    'lua@5.1',
    'r',
  ]) {
    expect(observed).toContain(`js-${id}/${id}`);
    expect(observed).toContain(`js-${id}-javascript/javascript`);
  }
  expect(failures.length).toBe(1);
  expect(failures[0]).toContain('batch → c');
  expect(observed).toContain('go-javascript/javascript');
});

it('executes each recovered program and distinguishes readbacks from native and independent checks', () => {
  const calls = [];
  const observed = [];
  const records = [];
  const failures = [];
  const engines = ['first', 'second'].map((name) => ({
    name,
    translateBatch(requests) {
      calls.push(requests.length);
      return requests.map(({ source, to }) => ({
        translation: `${source}-${to}`,
      }));
    },
  }));
  verifyContract(
    contract,
    first,
    engines,
    (problem) => failures.push(problem),
    ['javascript', 'go'],
    {
      formats: [],
      generatedTargets: ['r'],
      readbackTargets: ['go', 'r', 'zig', 'zig', 'nim'],
      record: (...row) => records.push(row),
      observe: (text, target) => {
        observed.push(`${text}/${target}`);
        return {
          stdout: text === 'js-nim-javascript' ? 'wrong' : 'ok',
          files: [],
        };
      },
    }
  );
  expect(calls).toEqual([5, 6, 5, 6]);
  expect(observed).toContain('js-zig-javascript/javascript');
  expect(observed).not.toContain('js-zig/zig');
  expect(observed).toContain('js-r/r');
  expect(observed).toContain('go-javascript/javascript');
  expect(observed).toContain('js-go/go');
  expect(failures.length).toBe(2);
  for (const [index, engine] of engines.entries()) {
    expect(failures[index]).toContain(
      `${engine.name} / javascript → nim → javascript`
    );
  }
  expect(
    records
      .filter(([id]) => id.endsWith(' (readback)'))
      .map(([id, label, passed, pair]) => [id, label === pair, passed])
  ).toEqual([
    ['zig (readback)', true, true],
    ['nim (readback)', true, false],
    ['zig (readback)', true, true],
    ['nim (readback)', true, false],
  ]);
});

it('uses two passes per task and keeps errors on independent, generated and direct inputs separate', () => {
  const calls = [];
  const failures = [];
  const observed = [];
  const engine = {
    name: 'batched',
    translateBatch(requests) {
      calls.push(requests.length);
      return requests.map(({ source, from, to }) => {
        if (source === 'go' && to === 'javascript') {
          return { error: 'bad independent program' };
        }
        if (source === 'js-python') {
          return { error: 'bad generated program' };
        }
        if (from === 'rust' && to === 'go') {
          return { error: 'direct mismatch' };
        }
        return { translation: `${source}-${to}` };
      });
    },
  };
  verifyContract(
    contract,
    first,
    [engine],
    (problem) => failures.push(problem),
    priorityLanguages,
    {
      formats: [],
      direct: true,
      observe: (text) => {
        observed.push(text);
        return { stdout: 'ok', files: [] };
      },
    }
  );
  expect(calls).toEqual([4, 13]);
  expect(failures.length).toBe(3);
  expect(failures.join('\n')).toContain('batched / rust → go: direct mismatch');
  expect(failures.join('\n')).toContain(
    'batched ← independent go source: bad independent program'
  );
  expect(failures.join('\n')).toContain(
    'batched → python: bad generated program'
  );
  expect(observed).toContain('js-go-javascript');
  expect(observed).toContain('go-rust');
  for (const rows of [[], [{}], [{ translation: '', error: 'failed' }]]) {
    expect(() =>
      prepareChecked({ translateBatch: () => rows }, contract, ['python'])
    ).toThrow();
  }
});

it('reports a failed CLI process for its entire chunk and still checks later translations', () => {
  let batch = 0;
  const targets = Array.from({ length: 17 }, (_, i) => String(i));
  const engine = {
    name: 'CLI',
    translateBatch(rows) {
      if (++batch === 1) {
        throw Object.assign(new Error('command failed'), {
          stderr: 'translator exited\n',
        });
      }
      return rows.map(({ source }) => ({ translation: source }));
    },
  };
  const failures = [];
  const verified = [];
  verifyContract(
    {
      ...contract,
      sources: Object.fromEntries(targets.map((id) => [id, 'ok'])),
    },
    first,
    [engine],
    (problem) => failures.push(problem),
    targets,
    {
      formats: [],
      observe: () => ({ stdout: 'ok', files: [] }),
      record: (id, label, passed) => {
        if (passed && label.startsWith('CLI')) {
          verified.push(id);
        }
      },
    }
  );
  expect(failures).toEqual(
    targets
      .slice(0, 16)
      .map(
        (id) => `First / CLI → ${id}: Checked batch failed: translator exited`
      )
  );
  expect(verified).toEqual([...targets, '16']);
  expect(batch).toBe(4);
});

it('limits CLI batches and checks repeated text once in each direction per task', () => {
  const calls = [];
  const targets = Array.from({ length: 40 }, (_, i) => String(i));
  const engine = {
    translateBatch(rows) {
      calls.push(rows.length);
      return rows.map(({ source }) => ({ translation: source }));
    },
  };
  const same = {
    source: '',
    sources: Object.fromEntries(targets.map((id) => [id, ''])),
  };
  const checked = prepareChecked(engine, same, targets);
  expect(calls).toEqual([16, 16, 8, 16, 16, 8]);
  expect(checked.translateChecked('', 'javascript', '1')).toBe('');
  expect(() => checked.translateChecked('other', 'javascript', '1')).toThrow();
});

it('reads each current source once and independently checks every emitted program', () => {
  const parsed = [];
  const engine = javascriptEngine(
    createDirectionTranslator('python', {
      decorate: {
        parse: (parse) => (source, syntax) => {
          parsed.push(syntax.id);
          return parse(source, syntax);
        },
      },
    })
  );
  const inputs = new Map(
    tasks.map(({ pageid, revision }) => [
      pageid,
      { revision, sources: { python: `print(${pageid})\n` } },
    ])
  );
  const result = checkDirections(
    tasks,
    inputs,
    engine,
    (error) => {
      throw new Error(error);
    },
    priorityLanguages,
    ['python']
  );
  expect(result.rows).toEqual([]);
  expect(parsed).toEqual([
    'python',
    'javascript',
    'rust',
    'go',
    'python',
    'javascript',
    'rust',
    'go',
  ]);
  expect(() =>
    engine.assertMeaning(
      'print(2)\n',
      'console.log(1);',
      'python',
      'javascript'
    )
  ).toThrow();
  engine.assertMeaning('print(2)\n', 'console.log(2);', 'python', 'javascript');
  // Revisit an earlier source to verify eviction, even on the same worker.
  engine.assertMeaning('print(1)\n', 'console.log(1);', 'python', 'javascript');
  expect(parsed.slice(8)).toEqual([
    'javascript',
    'javascript',
    'python',
    'javascript',
  ]);
});

it('partitions all twelve directions and collects every failing worker', async () => {
  const seen = [];
  const contracts = new Map([[1, contract]]);
  const run = async (source) => {
    await Promise.resolve();
    checkDirections(
      tasks,
      contracts,
      {
        name: 'test',
        translate: (text) => text,
        assertMeaning: (_text, _output, from, to) =>
          seen.push(`${from} → ${to}`),
      },
      (failure) => {
        throw new Error(failure);
      },
      priorityLanguages,
      [source]
    );
    if (source !== 'go') {
      throw new Error(source);
    }
  };
  await assert.rejects(
    checkDirectionSources(run),
    /3 source languages failed/u
  );
  expect(seen.length).toBe(12);
  expect(new Set(seen).size).toBe(12);
  await assert.rejects(run('unknown'), /Unknown source language/u);
});

it('distinguishes writer and recursive comparison failures on both legs of a wider draft', () => {
  const calls = [
    ['js', 'javascript', 'c'],
    ['js', 'native', 'javascript', 'c'],
    ['native', 'c', 'javascript'],
    ['native', 'back', 'c', 'javascript'],
  ];
  for (const [failAt, stage] of [
    'emit',
    'read',
    'return',
    'compare',
    'equivalent',
  ].entries()) {
    const seen = [];
    function check(args) {
      seen.push(args);
      if (seen.length === failAt + 1) {
        throw new Error('test failure');
      }
    }
    const engine = {
      translate(...args) {
        check(args);
        return args[1] === 'javascript' ? 'native' : 'back';
      },
      assertMeaning(...args) {
        check(args);
      },
    };
    const result = probeReadback(engine, 'js', 'c');
    assert.deepEqual(
      result,
      stage === 'equivalent' ? { stage } : { stage, error: 'test failure' }
    );
    assert.deepEqual(seen, calls.slice(0, failAt + 1));
  }
});

for (const page of [5191, 10848]) {
  it(`preserves whole UTF-8 files including line endings and NUL on page ${page}`, async () => {
    const fixture = JSON.parse(
      await readFile(
        new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
        'utf8'
      )
    );
    const engine = javascriptEngine();
    for (const language of priorityLanguages) {
      verifySource(fixture, language, engine);
    }
    for (const target of [
      'go',
      'javascript@es5',
      'c',
      'cpp',
      'php',
      'perl',
      'java',
      'java@1.4',
    ]) {
      const translated = engine.translate(fixture.source, 'javascript', target);
      if (target === 'c' && page === 5191) {
        // The C binding encodes NUL internally. printf would leak its sentinel.
        assert.match(translated, /print_line\(text\)/u);
      }
      engine.assertMeaning(fixture.source, translated, 'javascript', target);
    }
  });
}

it('reverses alternate words using character reads and recursive calls', async () => {
  const fixture = JSON.parse(
    await readFile(
      new URL('../../examples/rosetta/8013.json', import.meta.url),
      'utf8'
    )
  );
  const engine = javascriptEngine();
  for (const language of priorityLanguages) {
    verifySource(fixture, language, engine);
    const program = engine.translate(fixture.source, 'javascript', language);
    assert.match(
      program,
      /(?:read_character|readCharacter|utReadCharacter)\(\)/u
    );
    assert.doesNotMatch(program, /(?:read_line|readLine|utReadLine)\(\)/u);
  }
});

for (const [page, output] of [
  [272, '-1\n0\n1\n'],
  [451, 'kept\n'],
  [7032, 'one\n  two\n\nthree\n'],
  [7414, 'started\n'],
  [634, 'π\nShe said "yes"\na\\nb\none\ntwo\nitem: π\n'],
  [2312, 'count\n4\n5\n5\n4\n'],
  [2330, '1\n0\n0\n1\n'],
]) {
  it(`preserves the language basics on page ${page} in all four inputs`, async () => {
    const fixture = JSON.parse(
      await readFile(
        new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
        'utf8'
      )
    );
    assert.deepEqual(fixture.runs, [{ stdout: output }]);
    const engine = javascriptEngine();
    for (const language of priorityLanguages) {
      verifySource(fixture, language, engine);
    }
  });
}

it('preserves empty arguments and the option terminator on page 403', async () => {
  const fixture = JSON.parse(
    await readFile(
      new URL('../../examples/rosetta/403.json', import.meta.url),
      'utf8'
    )
  );
  const engine = javascriptEngine();
  for (const language of priorityLanguages) {
    verifySource(fixture, language, engine);
  }
  for (const { args, stdout } of fixture.runs) {
    assert.equal(stdout, args.map((value) => `${value}\n`).join(''));
  }
  assert.ok(
    fixture.runs.some(({ args }) => args.includes('') && args.includes('--'))
  );
});

it('copies UTF-8 stdin without appending a newline or stopping at NUL on page 12142', async () => {
  const fixture = JSON.parse(
    await readFile(
      new URL('../../examples/rosetta/12142.json', import.meta.url),
      'utf8'
    )
  );
  const engine = javascriptEngine();
  assert.ok(
    fixture.runs.some(({ input }) => input.startsWith('\0') && input.length > 1)
  );
  for (const { input, stdout } of fixture.runs) {
    assert.equal(stdout, input);
  }
  for (const language of priorityLanguages) {
    verifySource(fixture, language, engine);
  }
});
