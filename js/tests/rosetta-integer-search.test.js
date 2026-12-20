import { sortingExamples } from '../../examples/rosetta/integer-search/sorts.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { matrices } from '../../examples/rosetta/integer-search/matrices.mjs';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import {
  tasks,
  integerGroups,
} from '../../examples/rosetta/integer-search/tasks.mjs';
import { independentSources } from '../../experiments/issue-57-session/integer-fixtures.mjs';
import {
  javascriptEngine,
  selectIntegerTasks,
  verificationReport,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();
it('leaves room for slow native runs within the integer job budget', () => {
  // At 18 seconds per page, 50 pages fit before the 966 s warning
  // on a 1,380 s runner. Split larger groups across related jobs.
  for (const [group, members] of Object.entries(integerGroups)) {
    expect({ group, withinBudget: members.length <= 50 }).toEqual({
      group,
      withinBudget: true,
    });
  }
});

it('schedules every integer contract exactly once in native CI', () => {
  const read = (file) =>
    readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
  const workflow = read('.github/workflows/cross-language.yml');
  const probes = read('scripts/check-cross-language.sh')
    .match(
      /all\|rosetta\|([a-z|-]+)\)\s+bun scripts\/check-rosetta.mjs probe-integers /u
    )?.[1]
    .split('|');
  expect(probes).toEqual(Object.keys(integerGroups));
  const pages = [];
  for (const group of Object.keys(integerGroups)) {
    expect(workflow).toContain(`- group: ${group}\n`);
    const members = selectIntegerTasks(tasks, integerGroups, group);
    pages.push(...members.map(({ pageid }) => pageid));
  }
  expect(new Set(pages).size).toBe(tasks.length);
  expect(selectIntegerTasks(tasks, integerGroups, 'all')).toEqual(tasks);
  expect(selectIntegerTasks(tasks, integerGroups, 'rosetta')).toEqual(tasks);
  for (const group of [
    'unknown',
    'constructor',
    'empty',
    'missing',
    'duplicate',
  ]) {
    const bad = {
      empty: [],
      missing: [{ pageid: -1 }],
      duplicate: [tasks[0], tasks[0]],
    };
    expect(() => selectIntegerTasks(tasks, bad, group)).toThrow(/integer/u);
  }
  const report = verificationReport(
    [tasks[0]],
    () => {},
    () => {},
    () => {},
    ['python', 'sql']
  );
  expect(report.summary).toContain('2 textual profiles and 2 binary formats');
});

describe('pinned integer searches', () => {
  for (const {
    pageid,
    revision,
    sqlTemporaries,
    js,
    python,
    expected,
  } of tasks) {
    it(`reproduces the independent sources and rows of page ${pageid}`, () => {
      const fixture = JSON.parse(
        readFileSync(
          new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
          'utf8'
        )
      );
      expect(fixture.revision).toBe(revision);
      expect(fixture.source).toBe(`${js}\n`);
      expect(fixture.sources).toEqual(
        independentSources(python, sqlTemporaries)
      );
      expect(fixture.runs).toEqual([{ stdout: [...expected, ''].join('\n') }]);
      for (const target of [
        'javascript',
        'python',
        'go',
        'rust',
        'jvm',
        'llvm',
        'rocq',
        'sql',
      ]) {
        verifySource(fixture, target, engine);
      }
    });
  }
  it('displays complete matrix rows and checks all magic squares', () => {
    const display = fileURLToPath(
      new URL('../../examples/rosetta/display-matrix.mjs', import.meta.url)
    );
    for (const { pageid, expected, size } of matrices) {
      const { status, stdout } = spawnSync(
        process.execPath,
        [display, String(pageid)],
        {
          encoding: 'utf8',
          input: `${expected.join('\n')}\n`,
        }
      );
      expect(status).toBe(0);
      const rows = stdout
        .trim()
        .split(/\r?\n/u)
        .map((row) => row.trim().split(/ +/u).map(Number));
      expect(rows.length).toBe(size);
      expect(rows.every((row) => row.length === size)).toBe(true);
      expect(rows.flat()).toEqual(expected);
      if ([10032, 11027, 11028].includes(pageid)) {
        expect([...expected].sort((a, b) => a - b)).toEqual(
          Array.from({ length: size * size }, (_, i) => i + 1)
        );
        const lines = [
          ...rows,
          ...rows.map((_, x) => rows.map((row) => row[x])),
          rows.map((row, y) => row[y]),
          rows.map((row, y) => row[size - 1 - y]),
        ];
        for (const line of lines) {
          expect(line.reduce((a, b) => a + b, 0)).toBe(
            (size * (size * size + 1)) / 2
          );
        }
      }
    }
  });
  it('folds only immediate single uses into independent SQLite rows', () => {
    const source = 'n = 9\nt = n + 4\nu = t % 5\na = n + u\nprint(a)';
    const temps = ['t', 'u'];
    const compact = independentSources(source, temps);
    expect(compact.sql).toContain('(v_n + ((v_n + 4) % 5))');
    expect(compact.sql).not.toContain('v_t');
    expect(compact.sql).not.toContain('v_u');
    expect(independentSources(source).sql).toContain('v_t');
    expect(compact.python).toBe(independentSources(source).python);
    for (const invalid of [
      't = 1',
      't = 1\na = t + t',
      't = 1\na = t\nb = t',
      't = 1\na = 4\nb = t',
      't = 1\nif t == 1:\n    a = t',
      't = 1\nt = 2\na = t',
    ]) {
      expect(() => independentSources(invalid, temps)).toThrow(/temporary/u);
    }
  });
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

it('sorts independent arrays with repeated, zero and boundary digits', () => {
  const cases = [
    [0],
    [7, 0],
    [7, 7, 7, 7, 7, 7, 7],
    [1, 2, 3, 5],
    [7, 6, 5, 4, 3, 2, 1],
    [0, 3, 3, 0, 7, 0, 1],
  ].flatMap(sortingExamples);
  const expected = `${cases.flatMap(({ expected: rows }) => rows).join('\n')}\n`;
  const javascript = cases.map(({ js }) => `{\n${js}\n}`).join('\n');
  const python = cases
    .map(
      ({ python }, index) =>
        `def sort${index}():\n    ${python.replaceAll('\n', '\n    ')}\nsort${index}()`
    )
    .join('\n');
  for (const [command, input] of [
    [process.execPath, javascript],
    ['python3', python],
  ]) {
    const run = spawnSync(command, ['-'], { input, encoding: 'utf8' });
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
    expect(run.stdout).toBe(expected);
  }
  expect(() => sortingExamples([8])).toThrow();
  expect(() => sortingExamples(Array(8).fill(0))).toThrow();
});

it('counts distinct coin indices and reports a valid selection for each wallet', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 13343);
  // Size, (index, coin) pairs, permutation count, subset count.
  expect(expected).toEqual([
    ...[3, 0, 1, 1, 2, 2, 3, 10, 3],
    ...[3, 0, 1, 2, 2, 3, 3, 38, 9],
    ...[8, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 5, 8, 15, 3782932, 464],
  ]);
});

function displayRows(pageid, input) {
  const script =
    {
      1058: 'display-rows',
      1558: 'integer-search/display-tiles',
      10563: 'integer-search/display-values',
      18107: 'integer-search/display-values',
      8914: 'integer-search/display-values',
      9907: 'integer-search/display-values',
      9614: 'integer-search/display-tiles',
      1924: 'integer-search/display-tiles',
      11912: 'display-rows',
      8696: 'display-rows',
      12227: 'display-rows',
      13945: 'display-rows',
      1239: 'display-rows',
      14341: 'display-rows',
      2957: 'display-rows',
      6475: 'display-rows',
      13654: 'display-calendar',
      6046: 'display-calendar',
      12720: 'display-calendar',
      21609: 'display-calendar',
      8788: 'display-rows',
      10001: 'display-rows',
      10002: 'display-rows',
      12963: 'display-rows',
      13882: 'display-rows',
      13989: 'display-rows',
      14046: 'display-rows',
      14083: 'display-rows',
      18894: 'display-rows',
      8020: 'display-calendar',
      9457: 'display-calendar',
      14030: 'display-calendar',
      22193: 'display-calendar',
      9224: 'display-middle-digits',
      13560: 'display-squares',
    }[pageid] ?? 'display-matrix';
  const display = fileURLToPath(
    new URL(`../../examples/rosetta/${script}.mjs`, import.meta.url)
  );
  return spawnSync(process.execPath, [display, String(pageid)], {
    encoding: 'utf8',
    input,
  });
}

it('displays all matrix blocks in row order', () => {
  for (const [pageid, shapes] of [
    [900, [[3, 2]]],
    [
      8600,
      [
        [1, 1],
        [3, 3],
        [5, 5],
      ],
    ],
    [10579, Array.from({ length: 3 }, () => [5, 5])],
    [
      19624,
      [
        [2, 2],
        [4, 4],
        [8, 8],
      ],
    ],
    [7260, Array.from({ length: 10 }, () => [2, 2])],
    [9083, [[5, 10]]],
    [
      11611,
      [
        [4, 4],
        [9, 12],
      ],
    ],
  ]) {
    const { expected } = tasks.find((task) => task.pageid === pageid);
    const { status, stdout } = displayRows(pageid, expected.join('\n'));
    expect(status).toBe(0);
    const grids = stdout
      .trim()
      .split(/\r?\n\r?\n/u)
      .map((grid) =>
        grid.split(/\r?\n/u).map((row) => row.trim().split(/ +/u).map(Number))
      );
    expect(grids.length).toBe(shapes.length);
    for (const [index, [height, width]] of shapes.entries()) {
      expect(grids[index].length).toBe(height);
      expect(grids[index].every((row) => row.length === width)).toBe(true);
    }
    expect(grids.flat(2)).toEqual(expected);
  }
  expect(displayRows(11611, '0\n').status).not.toBe(0);
});

it('preserves all three decimal places and distinguishes errors on page 9224', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 9224);
  const { stdout, status } = displayRows(9224, expected.join('\n'));
  expect(status).toBe(0);
  expect(stdout.trim().split(/\r?\n/u)).toEqual([
    '123',
    '234',
    '345',
    '654',
    '000',
    '000',
    '123',
    '100',
    '100',
    '234',
    ...Array(7).fill('error'),
  ]);
  expect(displayRows(9224, '1000').status).not.toBe(0);
});

it('prints the decimal square for every requested prefix of ones', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 13560);
  const { stdout, status } = displayRows(13560, expected.join('\n'));
  expect(status).toBe(0);
  let value = 3;
  const squares = [];
  for (let power = 10; power <= 100000000; power *= 10) {
    squares.push(String(value * value));
    value += power;
  }
  expect(stdout.trim().split(/\r?\n/u)).toEqual(squares);
  expect(displayRows(13560, '1\n2\n3').status).not.toBe(0);
  expect(displayRows(13560, '1\n100000000').status).not.toBe(0);
});

it('checks full Gregorian cycles, weekend counts and missing fifth weekdays', () => {
  const values = (page) => tasks.find(({ pageid }) => pageid === page).expected;
  const lines = (page) => {
    const { stdout, status } = displayRows(page, values(page).join('\n'));
    expect(status).toBe(0);
    return stdout.trim().split(/\r?\n/u);
  };
  const date = (year, month, day) =>
    new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
  const dates = lines(12720);
  expect(dates[0]).toBe(date(2021, 12, 2));
  expect(dates.at(-1)).toBe(date(2140, 4, 12));
  for (const value of dates) {
    const digits = value.replaceAll('-', '');
    expect([...digits].reverse().join('')).toBe(digits);
  }
  expect(lines(21609)).toEqual([
    '01/01/0000',
    '28/02/0000',
    '29/02/0000',
    '01/03/0000',
    '31/12/0000',
    '01/01/0001',
    '31/12/0099',
    '01/01/0100',
    '28/02/0100',
    '01/03/0100',
    '31/12/0399',
  ]);
  expect(values(12692).length).toBe(71);
  expect(values(1581)).toContain(2112);
  expect(lines(6046).slice(-2)).toEqual([
    '201 months',
    '29 years without a qualifying month',
  ]);
  expect(lines(8020)[1]).toBe(date(2012, 2, 24));
  expect(lines(9457)[2]).toBe(date(2013, 3, 31));
  expect(lines(14030)).toEqual(['Saturday', 'Saturday']);
  expect(lines(13654)).toEqual([
    'Monday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ]);
  expect(displayRows(13654, '0\n1\n2\n3\n4\n5\n7').status).not.toBe(0);
  expect(displayRows(14030, '20211225\n20220101').status).not.toBe(0);
  expect(lines(22193).slice(-3)).toEqual([
    date(2029, 10, 8),
    date(2029, 11, 22),
    'no such weekday',
  ]);
  expect(
    displayRows(9457, Array(12).fill('20130229').join('\n')).status
  ).not.toBe(0);
});

it('prints aligned Floyd triangles and integer roots including the largest odd power', () => {
  const values = (page) => tasks.find(({ pageid }) => pageid === page).expected;
  const triangles = displayRows(8788, values(8788).join('\n'));
  expect(triangles.status).toBe(0);
  const [small, large] = triangles.stdout.trimEnd().split('\n\n');
  expect(small).toBe(' 1\n 2  3\n 4  5  6\n 7  8  9 10\n11 12 13 14 15');
  const lines = large.split('\n');
  expect(lines.length).toBe(14);
  expect(lines.at(-1)).toBe('92 93 94 95 96 97 98 99 100 101 102 103 104 105');
  for (const [index, line] of lines.entries()) {
    const ends = [...line.matchAll(/\d+/gu)].map(
      (match) => match.index + match[0].length
    );
    expect(ends).toEqual(
      [...lines.at(-1).matchAll(/\d+/gu)]
        .slice(0, index + 1)
        .map((match) => match.index + match[0].length)
    );
  }
  const output = displayRows(12963, values(12963).join('\n'));
  expect(output.status).toBe(0);
  const [smallRoots, ...powers] = output.stdout.trim().split('\n');
  expect(smallRoots.split(' ').length).toBe(66);
  expect(powers).toEqual(['2', '18', '129', '907', '6,352', '44,467']);
  for (const page of [8788, 12963]) {
    expect(displayRows(page, '1\n').status).not.toBe(0);
  }
});

it('checks the full Josephus elimination order and zero-based survivor', () => {
  const order = tasks.find(({ pageid }) => pageid === 9045).expected;
  expect(order.slice(0, 5)).toEqual([1, 3, 0, 4, 2]);
  expect(order.at(-1)).toBe(30);
  expect(new Set(order.slice(5)).size).toBe(41);
});

it('prints the order-four gasket, upper multiplication table and prime factors', () => {
  const rows = (id) => {
    const { expected } = tasks.find(({ pageid }) => pageid === id);
    const { status, stdout } = displayRows(id, expected.join('\n'));
    expect(status).toBe(0);
    expect(displayRows(id, expected.slice(1).join('\n')).status).not.toBe(0);
    return stdout.trimEnd().split('\n');
  };
  const gasket = rows(1058);
  expect(gasket.length).toBe(16);
  expect(gasket[0]).toBe(`${' '.repeat(15)}*`);
  expect(gasket[8]).toBe(`${' '.repeat(7)}*${' '.repeat(15)}*`);
  expect(gasket[15]).toBe(`${'* '.repeat(15)}*`);
  expect(gasket.join('').match(/\*/gu).length).toBe(81);
  expect(displayRows(1058, Array(496).fill('65').join('\n')).status).not.toBe(
    0
  );
  const table = rows(2957);
  expect(table.length).toBe(12);
  for (const [i, line] of table.entries()) {
    expect(line.length).toBe(47);
    expect(line.slice(0, i * 4)).toBe('    '.repeat(i));
    expect(line.trim().split(/ +/u).map(Number)).toEqual(
      Array.from({ length: 12 - i }, (_, j) => (i + 1) * (i + j + 1))
    );
  }
  const factors = rows(6475);
  expect(factors.length).toBe(101);
  expect(factors[0]).toBe('1 = 1');
  expect(factors[5]).toBe('6 = 2 × 3');
  expect(factors[99]).toBe('100 = 2 × 2 × 5 × 5');
  expect(factors.at(-1)).toBe('2144 = 2 × 2 × 2 × 2 × 2 × 67');
  expect(displayRows(6475, Array(347).fill('1').join('\n')).status).not.toBe(0);
});

it('includes the three vertices and edge points on the half-unit grid', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 13240);
  const inside = (x, y) => expected[(2 * y + 1) * 11 + 2 * x + 3];
  for (const [x, y] of [
    [-1, 0],
    [3, 1],
    [1, 4],
    [1, 0.5],
    [2, 2.5],
    [0, 2],
    [1, 2],
  ]) {
    expect(inside(x, y)).toBe(1);
  }
  for (const [x, y] of [
    [1, 0],
    [2, 3],
    [-0.5, 2],
    [3.5, 4.5],
  ]) {
    expect(inside(x, y)).toBe(0);
  }
});

it('lists all 30 population counts and partitions 0 through 59', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 10001);
  const output = displayRows(10001, expected.join('\n'));
  expect(output.status).toBe(0);
  const rows = output.stdout.trim().split('\n');
  expect(rows.length).toBe(3);
  const [counts, evil, odious] = rows.map((row) =>
    row.split(': ')[1].split(' ').map(Number)
  );
  expect(counts).toEqual([
    1, 2, 2, 4, 3, 6, 6, 5, 6, 8, 9, 13, 10, 11, 14, 15, 11, 14, 14, 17, 17, 20,
    19, 22, 16, 18, 24, 30, 25, 25,
  ]);
  expect(evil.length).toBe(30);
  expect(odious.length).toBe(30);
  for (let i = 0; i < 30; i++) {
    expect(evil[i] ^ 1).toBe(odious[i]);
    expect(Math.trunc(evil[i] / 2)).toBe(i);
  }
  expect(displayRows(10001, expected.slice(1).join('\n')).status).not.toBe(0);
});

it('prints the full 148-digit repetend and stops exactly at the first repeat', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 13882);
  const output = displayRows(13882, expected.join('\n'));
  expect(output.status).toBe(0);
  const digits = String((10n ** 148n - 1n) / 149n).padStart(148, '0');
  expect(output.stdout.trim().split('\n')).toEqual([
    `1/149 = 0.${digits} (period 148)`,
    '1/6 = 0.16 (period 1)',
    '7/2 = 3.5 (period 0)',
    '8/4 = 2 (period 0)',
    '22/7 = 3.142857 (period 6)',
  ]);
  for (const [index, value] of [
    [1, 11],
    [149, 0],
    [150, 149],
  ]) {
    const bad = expected.slice();
    bad[index] = value;
    expect(displayRows(13882, bad.join('\n')).status).not.toBe(0);
  }
});

it('separates the first 25 pernicious numbers from the inclusive interval', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 10002);
  const output = displayRows(10002, expected.join('\n'));
  expect(output.status).toBe(0);
  expect(output.stdout.trim().split('\n')).toEqual([
    '3 5 6 7 9 10 11 12 13 14 17 18 19 20 21 22 24 25 26 28 31 33 34 35 36',
    '888888877 888888878 888888880 888888883 888888885 888888886',
  ]);
});

it('pairs each tournament player once per round and once against each opponent', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 13989);
  const output = displayRows(13989, expected.join('\n'));
  expect(output.status).toBe(0);
  const rounds = output.stdout.trim().split('\n');
  expect(rounds.length).toBe(11);
  const opponents = new Set();
  for (const round of rounds) {
    const pairs = round.split(' ').map((pair) => pair.split('-').map(Number));
    expect(pairs.length).toBe(6);
    expect(pairs.flat().sort((a, b) => a - b)).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1)
    );
    for (const [a, b] of pairs) {
      opponents.add([Math.min(a, b), Math.max(a, b)].join('-'));
    }
  }
  expect(opponents.size).toBe(66);
});

it('prints true only for exactly three adjacent threes with no other threes', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 14046);
  const output = displayRows(14046, expected.join('\n'));
  expect(output.status).toBe(0);
  expect(output.stdout.trim().split('\n')).toEqual([
    'true',
    'false',
    'false',
    'false',
    'true',
    'false',
    'false',
    'true',
  ]);
  expect(displayRows(14046, '00000002'.split('').join('\n')).status).not.toBe(
    0
  );
});

it('displays six Pascal rows and validates the three packed BCD results', () => {
  const values = (id) =>
    tasks.find(({ pageid }) => id === pageid).expected.join('\n');
  const rows = displayRows(1239, values(1239));
  expect(rows.status).toBe(0);
  expect(
    rows.stdout
      .trim()
      .split('\n')
      .map((line) => line.trim().split(/ +/u).map(Number))
  ).toEqual([
    [1],
    [1, 1],
    [1, 2, 1],
    [1, 3, 3, 1],
    [1, 4, 6, 4, 1],
    [1, 5, 10, 10, 5, 1],
  ]);
  const bcd = displayRows(14341, values(14341));
  expect(bcd.status).toBe(0);
  expect(bcd.stdout).toBe('0x20\n0x29\n0x100\n');
  expect(displayRows(14341, '32\n41\n250').status).not.toBe(0);
});

it('generates orthogonal Walsh rows and rejects values outside the sign alphabet', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 19624);
  const cells = [...expected];
  for (const side of [2, 4, 8]) {
    const rows = Array.from({ length: side }, () => cells.splice(0, side));
    for (const row of rows) {
      for (const other of rows) {
        expect(row.reduce((total, x, i) => total + x * other[i], 0)).toBe(
          row === other ? side : 0
        );
      }
    }
  }
  expect(cells.length).toBe(0);
  expect(
    displayRows(19624, [0, ...expected.slice(1)].join('\n')).status
  ).not.toBe(0);
});

it('displays the exact centroids including negative coordinates', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 18894);
  const { status, stdout } = displayRows(18894, expected.join('\n'));
  expect(status).toBe(0);
  expect(stdout.trim().split('\n')).toEqual([
    '(2)',
    '(4, 1)',
    '(7.5, 7.5, 0)',
    '(-1.5, -1.475, 5.475)',
    '(0, 0.25, 0.25, 0.25, 0.25)',
  ]);
  expect(displayRows(18894, expected.slice(1).join('\n')).status).not.toBe(0);
});

it('preserves leading zeros and right adjacent bits across word boundaries', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 14083);
  const { status, stdout } = displayRows(14083, expected.join('\n'));
  expect(status).toBe(0);
  const wide =
    '010000000000100000000010000000010000000100000010000010000100010010';
  expect(stdout.trim().split('\n')).toEqual([
    '1000',
    '1110',
    '0100',
    '0111',
    '0010',
    '0011',
    '0000',
    '0000',
    wide,
    wide,
    wide,
    '011000000000110000000011000000011000000110000011000011000110011011',
    wide,
    '011100000000111000000011100000011100000111000011100011100111011111',
    wide,
    '011110000000111100000011110000011110000111100011110011110111111111',
  ]);
  expect(
    displayRows(14083, [2, ...expected.slice(1)].join('\n')).status
  ).not.toBe(0);
});

it('draws five Cantor levels by removing each middle third', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 11912);
  const output = displayRows(11912, expected.join('\n'));
  expect(output.status).toBe(0);
  let row = '*'.repeat(81);
  const lines = output.stdout.trimEnd().split('\n');
  expect(lines.length).toBe(5);
  for (const line of lines) {
    expect(line).toBe(row);
    row = row.replace(/\*+/gu, (block) => {
      const width = Math.trunc(block.length / 3);
      return '*'.repeat(width) + ' '.repeat(width) + '*'.repeat(width);
    });
  }
  expect(displayRows(11912, Array(405).fill('1').join('\n')).status).not.toBe(
    0
  );
});

it('displays the consolidated sets and intervals and each queue step', () => {
  function rows(id) {
    const { expected } = tasks.find(({ pageid }) => pageid === id);
    const { status, stdout } = displayRows(id, expected.join('\n'));
    expect(status).toBe(0);
    expect(displayRows(id, expected.slice(1).join('\n')).status).not.toBe(0);
    return stdout.trim().split('\n');
  }
  expect(rows(8696)).toEqual([
    '{A, B}, {C, D}',
    '{A, B, D}',
    '{A, B, C, D}',
    '{A, B, C, D}, {F, G, H, I, K}',
  ]);
  expect(rows(12227)).toEqual([
    '[1.1, 2.2]',
    '[6.1, 8.3]',
    '[1, 2], [3, 4]',
    '[-2, -1], [1, 2], [3, 10]',
    '[-6, -1], [1, 8]',
  ]);
  expect(rows(13945)).toEqual([
    '6 81 243 14 25 49 123 69 11',
    '81 243 14 25 49 123 69 17',
    '81 243 25 49 123 69 31',
    '81 243 49 123 69 56',
    '81 243 123 69 105',
    '243 123 105 150',
    '243 150 228',
    '243 378',
    '621',
  ]);
});

it('separates all fifteen connected pairs in the eight-hole puzzle', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 10337);
  expect([...expected].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  const [a, b, c, d, e, f, g, h] = expected;
  for (const [peg, neighbors] of [
    [a, [c, d, e]],
    [b, [d, e, f]],
    [c, [d, g]],
    [d, [e, g, h]],
    [e, [f, g, h]],
    [f, [h]],
  ]) {
    for (const neighbor of neighbors) {
      expect(Math.abs(peg - neighbor) > 1).toBe(true);
    }
  }
});

it('preserves both exact dice probabilities across the signed integer boundary', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 10496);
  const counts = [];
  for (let i = 0; i < expected.length; i += 2) {
    expect(expected[i + 1] >= 0 && expected[i + 1] < 10000).toBe(true);
    counts.push(expected[i] * 10000 + expected[i + 1]);
  }
  expect(counts).toEqual([
    7009890480,
    4 ** 9 * 6 ** 6,
    7562343938,
    10 ** 5 * 7 ** 6,
  ]);
});

it('checks the inverse identity and interpolation at every supplied point', () => {
  const { expected: inverse } = tasks.find(({ pageid }) => pageid === 11886);
  const matrix = [
    [1, 2, 1],
    [1, 3, 2],
    [0, 1, 2],
  ];
  for (const [i, row] of matrix.entries()) {
    for (let j = 0; j < 3; j++) {
      const entry = row.reduce((sum, n, k) => sum + n * inverse[k * 3 + j], 0);
      expect(entry).toBe(Number(i === j));
    }
  }
  const { expected: coefficients } = tasks.find(
    ({ pageid }) => pageid === 19840
  );
  const values = [1, 2, 3, 4].map(
    (x) => coefficients.reduceRight((n, c) => n * x + c, 0) / 6
  );
  expect(values).toEqual([1, 4, 1, 5]);
});

it('checks blinker periodicity and one diagonal glider step', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 1415);
  expect(expected.slice(0, 6)).toEqual([0, 7, 0, 2, 2, 2]);
  expect(expected.slice(6, 12)).toEqual(expected.slice(0, 6));
  const initial = expected.slice(12, 17);
  expect(initial).toEqual([0, 4, 8, 14, 0]);
  expect(expected.slice(-5)).toEqual([
    0,
    ...initial.slice(0, 4).map((n) => n * 2),
  ]);
});

it('checks the colour assignment at both endpoints of every graph edge', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 12781);
  let index = 0;
  for (const [vertices, edges, count] of [
    [4, 3, 3],
    [8, 12, 2],
    [8, 12, 4],
    [8, 12, 2],
  ]) {
    expect(expected.slice(index, index + 3)).toEqual([vertices, edges, count]);
    index += 3;
    const colours = new Map();
    const pairs = new Set();
    for (let i = 0; i < edges; i++) {
      const [u, v, a, b] = expected.slice(index, index + 4);
      index += 4;
      expect(u < v && a !== b).toBe(true);
      pairs.add(u * 10 + v);
      for (const [node, colour] of [
        [u, a],
        [v, b],
      ]) {
        expect(colours.get(node) ?? colour).toBe(colour);
        colours.set(node, colour);
      }
    }
    expect(pairs.size).toBe(edges);
    expect(new Set(colours.values()).size).toBe(count);
    expect(colours.size).toBe(vertices === 4 ? 3 : 8);
  }
  expect(index).toBe(expected.length);
});

it('bounds each scaled root and the rounded geometric mean by exact powers', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 2446);
  const cases = [
    [2, 2],
    [3, 2],
    [4, 81],
    [5, 32],
    [3, 15.625],
    [4, 2],
  ];
  for (const [index, [degree, value]] of cases.entries()) {
    const root = expected[2 * index];
    const scale = expected[2 * index + 1];
    const target = value * scale ** degree;
    expect(root ** degree <= target && target < (root + 1) ** degree).toBe(
      true
    );
  }
  const {
    expected: [arithmetic, geometric, harmonic, ordered],
  } = tasks.find(({ pageid }) => pageid === 3835);
  const target = 3628800n * 200n ** 10n;
  const midpoint = 2n * BigInt(geometric);
  expect(
    (midpoint - 1n) ** 10n < target && target < (midpoint + 1n) ** 10n
  ).toBe(true);
  const sum = Array.from({ length: 10 }, (_, i) => 2520 / (i + 1)).reduce(
    (a, b) => a + b,
    0
  );
  expect([arithmetic, harmonic, ordered]).toEqual([
    550,
    Math.round(2520000 / sum),
    1,
  ]);
});

it('reconstructs all eighteen rationals from their continued fractions', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 9231);
  const inputs = [
    [1, 2],
    [3, 1],
    [23, 8],
    [13, 11],
    [22, 7],
    [-151, 77],
    [14142, 10000],
    [141421, 100000],
    [1414214, 1000000],
    [14142136, 10000000],
    [31, 10],
    [314, 100],
    [3142, 1000],
    [31428, 10000],
    [314285, 100000],
    [3142857, 1000000],
    [31428571, 10000000],
    [314285714, 100000000],
  ];
  let start = 0;
  for (const [n, d] of inputs) {
    const end = expected.indexOf(-1, start);
    expect(end > start).toBe(true);
    let p = 1n;
    let q = 0n;
    for (let i = end - 1; i >= start; i--) {
      [p, q] = [p * BigInt(expected[i]) + q, p];
    }
    expect(p * BigInt(d) === q * BigInt(n)).toBe(true);
    start = end + 1;
  }
  expect(start).toBe(expected.length);
});

it('checks energy of Fourier samples and recovers the real input', () => {
  const { expected: transformed } = tasks.find(({ pageid }) => pageid === 6674);
  const inputs = [
    [1, 2, -3, 1, 0, 2, 2, -1],
    [2, -1, 0, 1, 3, 2, 0, 0],
    [1, 0, 0, 0, 0, 0, 0, 0],
  ];
  const energy = (values) => values.reduce((sum, n) => sum + n * n, 0);
  for (const [i, input] of inputs.entries()) {
    const spectrum = transformed.slice(8 * i, 8 * i + 8);
    expect(energy(spectrum)).toBe(4 * energy(input));
  }
  const { expected } = tasks.find(({ pageid }) => pageid === 13601);
  expect(expected.slice(8)).toEqual([2, 0, 3, 0, 5, 0, 7, 0]);
  expect(energy(expected.slice(0, 8))).toBe(4 * energy(expected.slice(8)));
});

it('compares every Euler cooling curve with the continuous solution', () => {
  const { expected } = tasks.find(({ pageid }) => pageid === 6758);
  let index = 0;
  for (const step of [2, 5, 10]) {
    let temperature = 100;
    for (let time = 0; time <= 100; time += step) {
      const analytic = 20 + 80 * Math.exp(-0.07 * time);
      expect(expected.slice(index, index + 4)).toEqual([
        step,
        time,
        Math.round(10 * temperature),
        Math.round(10 * analytic),
      ]);
      expect(temperature <= analytic).toBe(true);
      temperature -= step * 0.07 * (temperature - 20);
      index += 4;
    }
  }
  expect(index).toBe(expected.length);
});

it('matches list traversal, inverse links and the detached record', () => {
  const rows = (id) => tasks.find(({ pageid }) => pageid === id).expected;
  const forward = [4, 4, 0, 7, 2, 9];
  const backward = [...forward].reverse();
  expect(rows(589)).toEqual(forward);
  expect(rows(2691)).toEqual([...forward, ...backward]);
  expect(rows(18521)).toEqual(backward);
  for (const [single, double, links] of [
    [460, 518, [3, 0, 2]],
    [11475, 13052, [2, 0, 0]],
  ]) {
    expect(rows(single)).toEqual(links);
    const records = rows(double);
    for (const [i, next] of links.entries()) {
      expect(records[2 * i + 1]).toBe(next);
      if (next !== 0) {
        expect(records[2 * (next - 1)]).toBe(i + 1);
      }
    }
  }
  expect(rows(13052).slice(4)).toEqual([0, 0]);
  const order = [3, 1, 4, 2, 5];
  expect(rows(1605)).toEqual([1, 1, 0, 1, 1, 1, ...order, ...order.reverse()]);
});

it('checks queue underflow, zero payloads and priority to task correspondence', () => {
  const rows = (id) => tasks.find(({ pageid }) => pageid === id).expected;
  expect(rows(594)).toEqual([1, -1, 0, 0, 7, 7, 4, 1, -1, 0, 9, 1]);
  expect(rows(1619)).toEqual([1, 0, 3, 1, 4, 1, 5, 0, 9, 2, 6, 5, 0, 1]);
  expect(rows(7564)).toEqual([5, 3, 4, 2, 3, 1, 2, 5, 1, 4]);
});

it('checks tree nesting depths and the indent round trip', () => {
  const { expected: tokens } = tasks.find(({ pageid }) => pageid === 13380);
  const rows = [];
  let depth = 0;
  for (const token of tokens) {
    if (depth === 0) {
      expect(token).toBe(0);
      rows.push([]);
    }
    if (token > 0) {
      expect(token).toBe(depth);
      rows.at(-1).push(token);
    } else {
      depth += token === 0 ? 1 : -1;
    }
  }
  expect(depth).toBe(0);
  expect(rows).toEqual([
    [],
    [1, 2, 4],
    [3, 1, 3, 1],
    [1, 2, 3, 1],
    [3, 2, 1, 3],
    [3, 3, 3, 1, 1, 3, 3, 3],
  ]);
  const { expected } = tasks.find(({ pageid }) => pageid === 12597);
  const initial = expected.slice(0, 14);
  const levels = [];
  for (const id of initial) {
    if (id === 0) {
      depth--;
    } else {
      levels.push(depth, id);
      depth++;
    }
  }
  expect(expected).toEqual([...initial, ...levels, ...initial, 1]);
});

function exampleRows(id) {
  return tasks.find(({ pageid }) => pageid === id).expected;
}

it('checks integer examples for dictionary updates, empty values and iteration', () => {
  expect(exampleRows(128)).toEqual([6, 7, 0, 9, 5, 0, 7]);
  expect(exampleRows(144)).toEqual([0, 0, 2, 8, 6, 4]);
  const pairs = exampleRows(2457);
  const keys = pairs.slice(8, 12);
  const values = pairs.slice(12);
  expect(keys.flatMap((key, i) => [key, values[i]])).toEqual(pairs.slice(0, 8));
});

it('checks integer examples for shuffles and paired random games', () => {
  const [total, ...rolls] = exampleRows(12014);
  expect(total).toBe(rolls.reduce((sum, n) => sum + n, 0));
  expect(total >= 75 && rolls.filter((n) => n >= 15).length >= 2).toBe(true);
  const [games, stay, change] = exampleRows(1316);
  expect(games).toBe(1000);
  expect(stay + change).toBe(games);
  expect(change > stay).toBe(true);
  const all = Array.from({ length: 12 }, (_, i) => i + 11);
  for (const id of [2101, 11397]) {
    const shuffled = exampleRows(id).slice(-12);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(all);
  }
  const cycle = exampleRows(11397).slice(-12);
  const seen = new Set();
  let next = 11;
  for (let i = 0; i < cycle.length; i++) {
    seen.add(next);
    next = cycle[next - 11];
  }
  expect(next).toBe(11);
  expect(seen.size).toBe(cycle.length);
});

it('checks integer examples for exact matrix solutions and chord centers', () => {
  const systems = [
    [2, -1, 5, 1],
    [3, 2, 2, -6],
    [1, 3, 3, -1],
    [5, -2, -3, 3],
  ];
  const solution = exampleRows(10908);
  expect(
    systems.map((row) => row.reduce((sum, n, i) => sum + n * solution[i], 0))
  ).toEqual([-3, -32, -47, 49]);
  const [kind, x, y, a, b, p, q] = exampleRows(9455);
  expect(kind).toBe(2);
  for (const sign of [-1, 1]) {
    const factor = sign * Math.sqrt(p / q);
    const cx = (x + factor * a) / 20000;
    const cy = (y + factor * b) / 20000;
    for (const [u, v] of [
      [0.1234, 0.9876],
      [0.8765, 0.2345],
    ]) {
      expect(Math.abs(Math.hypot(cx - u, cy - v) - 2) < 1e-12).toBe(true);
    }
  }
});

it('checks integer examples for wraparound and sandpile conservation', () => {
  expect(exampleRows(9970).slice(0, 2)).toEqual([110000000, 111000001]);
  const rows = exampleRows(12507);
  for (const [i, total] of [4, 6, 16].entries()) {
    const grains = rows
      .slice(5 * i, 5 * i + 5)
      .flatMap((n) => [...String(n).slice(1)].map(Number));
    expect(grains.length).toBe(25);
    expect(grains.every((n) => n < 4)).toBe(true);
    expect(grains.reduce((sum, n) => sum + n, 0)).toBe(total);
  }
});

it('checks integer examples for RGB channels and connected fill', () => {
  const yellow = Array(25).fill(6);
  yellow[12] = 3;
  expect(exampleRows(1544)).toEqual(yellow);
  const circle = exampleRows(1550);
  expect(circle.filter((pixel) => pixel === 4).length).toBe(12);
  const filled = exampleRows(1752);
  expect(filled.map((pixel) => pixel & 4)).toEqual(circle);
  expect(filled.filter((pixel) => pixel === 2).length).toBe(9);
  for (const id of [1545, 1551]) {
    const curve = exampleRows(id);
    expect(curve[id === 1545 ? 12 : 7]).toBe(4);
    expect(curve.slice(20)).toEqual([4, 0, 0, 0, 4]);
  }
});

it('checks integer examples for circumcircle and annulus distances', () => {
  const [x, y, radius] = exampleRows(20308);
  for (const [a, b] of [
    [2283, 207],
    [1439, 3024],
    [3365, 1731],
  ]) {
    expect(Math.abs(Math.hypot(x - a, y - b) - radius) < 1).toBe(true);
  }
  const points = exampleRows(5737);
  expect(points.length).toBe(200);
  for (let i = 0; i < points.length; i += 2) {
    const squared = points[i] ** 2 + points[i + 1] ** 2;
    expect(squared >= 100 && squared <= 225).toBe(true);
  }
  expect([...exampleRows(13821)].sort((a, b) => a - b)).toEqual(
    Array.from({ length: 20 }, (_, i) => i + 1)
  );
});

it('checks integer examples for Chess960 back ranks and decimal precision', () => {
  const boards = exampleRows(13869).map((id) => {
    const rank = Array(8).fill('');
    rank[2 * (id % 4) + 1] = 'B';
    rank[2 * (Math.floor(id / 4) % 4)] = 'B';
    const free = () => rank.flatMap((piece, file) => (piece ? [] : [file]));
    rank[free()[Math.floor(id / 16) % 6]] = 'Q';
    const slots = free();
    const pair = ['01', '02', '03', '04', '12', '13', '14', '23', '24', '34'][
      Math.floor(id / 96)
    ];
    for (const knight of pair) {
      rank[slots[Number(knight)]] = 'N';
    }
    free().forEach((file, i) => {
      rank[file] = 'RKR'[i];
    });
    return rank.join('');
  });
  expect(boards).toEqual(['QNRBBNKR', 'RNBQKBNR', 'RQNBBKRN', 'RNQBBKRN']);
  expect(exampleRows(13001)).toEqual([3, 4, 4, 0, 1]);
  expect(exampleRows(6773).slice(0, 8)).toEqual([0, 2, 1, 2, 1, 4, 3, 4]);
});

it('checks integer examples for ordered partitions with different block sizes', () => {
  const { js } = tasks.find(({ pageid }) => pageid === 6670);
  for (const [sizes, expected] of [
    [1202, exampleRows(6670)],
    [1111, [123, 132, 213, 231, 312, 321]],
    [112, [112, 121, 211]],
    [12, [11]],
  ]) {
    const source = js.replace(
      'partitions(1202, last)',
      `partitions(${sizes}, last)`
    );
    const { status, stdout } = spawnSync(process.execPath, ['-e', source], {
      encoding: 'utf8',
      timeout: 3000,
    });
    expect(status).toBe(0);
    expect(stdout.trim().split(/\r?\n/u).map(Number)).toEqual(expected);
  }
});

it('checks integer examples for line and segment intersections', () => {
  const points = exampleRows(12770).map((value) =>
    value === 0
      ? null
      : [Math.floor(value / 10000) / 100 - 20, (value % 10000) / 100 - 20]
  );
  expect(points).toEqual([
    [5, 10],
    null,
    [5, 10],
    null,
    [5, 10],
    [15, 10],
    null,
    null,
    [6, 7],
    null,
  ]);
});

it('checks integer examples for channel differences and CIE rounding', () => {
  expect(exampleRows(1448)).toEqual([700, 18]);
  const values = exampleRows(1556);
  expect(values.slice(0, 6)).toEqual([54, 182, 18, 255, 0, 237]);
  expect(values.slice(6)).toEqual(
    values.slice(0, 6).map((gray) => gray * 65793)
  );
});

it('checks integer examples for XOR colors in a portable pixmap', () => {
  const script = fileURLToPath(
    new URL(
      '../../examples/rosetta/integer-search/display-xor.mjs',
      import.meta.url
    )
  );
  const { status, stdout } = spawnSync(process.execPath, [script], {
    input: exampleRows(8145).join('\n'),
    encoding: 'utf8',
  });
  expect(status).toBe(0);
  const tokens = stdout.trim().split(/\s+/u);
  expect(tokens.slice(0, 4)).toEqual(['P3', '8', '8', '1']);
  const rgb = tokens.slice(4).map(Number);
  expect(rgb.length).toBe(64 * 3);
  for (let i = 0; i < 64; i++) {
    const [r, g, b] = rgb.slice(3 * i, 3 * i + 3);
    expect(4 * r + 2 * g + b).toBe((i % 8) ^ Math.floor(i / 8));
  }
});

it('checks integer examples for filters and price thresholds', () => {
  const rows = exampleRows(1560);
  expect(rows[4]).toBe(24);
  expect(rows[13]).toBe(15);
  const prices = exampleRows(4140);
  expect(prices.slice(5, 7)).toEqual([10, 18]);
  expect(prices.slice(95, 97)).toEqual([98, 100]);
  expect(prices.slice(-2)).toEqual([10, 18]);
});

it('checks integer examples for record stability and replacement', () => {
  expect(exampleRows(527).slice(0, 4)).toEqual([1, 4, 1, 2]);
  expect(exampleRows(12697)).toEqual([1, 1, 2, 1525, 3, 3, 4, 1974]);
  expect(exampleRows(132)).toEqual([27, 1, 64, 0, 8, 125]);
});

it('checks integer examples for power sums against direct addition', () => {
  const values = exampleRows(11662);
  for (let p = 0; p < 10; p++) {
    const start = (p * (p + 1)) / 2;
    const row = values.slice(start, start + p + 1);
    let sum = 0;
    for (let n = 1; n <= 10; n++) {
      sum += n ** p;
      expect(row.reduce((total, x, i) => total + x * n ** (i + 1), 0)).toBe(
        2520 * sum
      );
    }
  }
});

it('checks integer examples for closed contour segments', () => {
  const rows = exampleRows(14314);
  const counts = new Map();
  for (let i = 0; i < rows.length; i += 2) {
    const key = 10 * rows[i] + rows[i + 1];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  expect(counts.size).toBe(8);
  expect([...counts.values()]).toEqual(Array(8).fill(2));
});

it('checks integer examples for regression, fractal size and minimum radius', () => {
  const [a, b, c] = exampleRows(803);
  expect(Array.from({ length: 11 }, (_, x) => a * x * x + b * x + c)).toEqual([
    1, 6, 17, 34, 57, 86, 121, 162, 209, 262, 321,
  ]);
  expect(exampleRows(6957).filter((pixel) => pixel === 7).length).toBe(27);
  const [x, y, z, r] = exampleRows(13107);
  expect(r).toBe(Math.hypot(4, 4, 2));
  for (const [u, v, w] of [
    [2, 3, 2],
    [0, 0, 0],
    [4, 2, 2],
    [4, 4, 2],
  ]) {
    expect(Math.hypot(2 * u - x, 2 * v - y, 2 * w - z) <= r).toBe(true);
  }
});

it('checks integer examples for ignition, diagonal spread, ash and regrowth', () => {
  const trace = exampleRows(5285);
  const frame = (t) => trace.slice(t * 9, 9 * (t + 1)).join('');
  expect(frame(2)).toBe('111111111');
  expect(frame(3)).toBe('211111111');
  expect(frame(4)).toBe('021222111');
  expect(frame(5)).toBe('002000222');
  expect(frame(6)).toBe('010000000');
});

it('checks integer examples for unit-circle and imaginary-axis boundaries', () => {
  const grid = exampleRows(21200);
  expect(grid.slice(54, 63)).toEqual([0, 1, 1, 1, 1, 1, 1, 1, 0]);
  expect(exampleRows(21201).slice(0, 6)).toEqual([0, 0, 0, 1, 1, 1]);
  expect(exampleRows(11521)[0]).toBe(
    Math.round(-0.917843918645 * 0.16666667 * 1e5)
  );
});

it('checks integer examples for all 2380 four-vertex subgraphs', () => {
  const edges = exampleRows(8329);
  const edge = (a, b) => edges[b - a - 1];
  let checked = 0;
  for (let a = 0; a < 14; a++) {
    for (let b = a + 1; b < 15; b++) {
      for (let c = b + 1; c < 16; c++) {
        for (let d = c + 1; d < 17; d++) {
          const n =
            edge(a, b) +
            edge(a, c) +
            edge(a, d) +
            edge(b, c) +
            edge(b, d) +
            edge(c, d);
          expect(n > 0 && n < 6).toBe(true);
          checked++;
        }
      }
    }
  }
  expect(checked).toBe(2380);
});

it('checks integer examples for all suffix paths and distinct palindrome links', () => {
  const edges = exampleRows(9548);
  const known = new Set([0]);
  const leaves = [];
  for (let i = 0; i < edges.length; i += 3) {
    const [parent, label, leaf] = edges.slice(i, i + 3);
    expect(known.has(parent)).toBe(true);
    const word = String(parent || '') + String(label);
    if (leaf > 0) {
      leaves[leaf - 1] = [...word]
        .map((digit) => ' abn$'[Number(digit)])
        .join('');
    } else {
      known.add(Number(word));
    }
  }
  expect(leaves).toEqual(
    Array.from({ length: 7 }, (_, i) => 'banana$'.slice(i))
  );

  const nodes = exampleRows(11509);
  const labels = new Set();
  for (let i = 0; i < nodes.length; i += 3) {
    const [label, parent, link] = nodes.slice(i, i + 3);
    const word = String(label);
    expect(word).toBe([...word].reverse().join(''));
    expect(parent).toBe(word.length === 1 ? -1 : Number(word.slice(1, -1)));
    const suffix = [...labels]
      .filter((s) => word.endsWith(s))
      .sort((a, b) => b.length - a.length)[0];
    expect(link).toBe(Number(suffix || 0));
    labels.add(word);
  }
  const input = '1123211';
  const palindromes = new Set();
  for (let start = 0; start < input.length; start++) {
    for (let end = start + 1; end <= input.length; end++) {
      const part = input.slice(start, end);
      if (part === [...part].reverse().join('')) {
        palindromes.add(part);
      }
    }
  }
  expect([...labels].sort()).toEqual([...palindromes].sort());
});

it('checks integer examples for Gaussian moments reconstructed from the histogram', () => {
  const [mean, deviation, ...bins] = exampleRows(7494);
  expect(bins.reduce((a, b) => a + b)).toBe(1000);
  const sum = bins.reduce((total, n, i) => total + (i - 5) * n, 0);
  const squares = bins.reduce((total, n, i) => total + (i - 5) ** 2 * n, 0);
  expect(mean).toBe(sum);
  expect(deviation).toBe(Math.floor(Math.sqrt(1000 * squares - sum * sum)));
});

it('checks integer examples for complete overlapping matches in the dictionary', () => {
  const words = ['a', 'aa', 'abaa', 'abaaa', 'bb'];
  const text = 'abaaabaa';
  const matches = [];
  for (const [index, pattern] of words.entries()) {
    for (let pos = 0; pos < text.length; pos++) {
      if (text.startsWith(pattern, pos)) {
        matches.push([index + 1, pos]);
      }
    }
  }
  const output = exampleRows(21117);
  const pairs = [];
  for (let i = 0; i < output.length; i += 2) {
    pairs.push(output.slice(i, i + 2));
  }
  expect(pairs.sort()).toEqual(matches.sort());
});

it('checks integer examples for PPM dimensions, corners and Wu coverage', () => {
  for (const [id, size, max] of [
    [1558, 5, 1],
    [9614, 8, 49],
    [1924, 8, 14],
  ]) {
    const pixels = exampleRows(id);
    const { stdout, status } = displayRows(id, pixels.join('\n'));
    expect(status).toBe(0);
    const [header, w, h, top, ...samples] = stdout.trim().split(/\s+/u);
    expect([header, Number(w), Number(h), Number(top)]).toEqual([
      'P3',
      size,
      size,
      max,
    ]);
    expect(samples.length).toBe(3 * size * size);
    if (id === 9614) {
      for (const [index, value] of [
        [0, 0],
        [7, 49],
        [56, 49],
        [63, 0],
      ]) {
        expect(samples.slice(3 * index, 3 * index + 3).map(Number)).toEqual([
          value,
          value,
          value,
        ]);
      }
    }
    if (id === 1924) {
      for (let column = 0; column < 8; column++) {
        const total = pixels
          .filter((_, i) => i % 8 === column)
          .reduce((a, b) => a + b, 0);
        expect(total).toBe(column === 0 || column === 7 ? 7 : 14);
      }
    }
  }
  expect(displayRows(1558, '1').status).toBe(1);
});

it('checks integer examples for ordered vector components and radix points', () => {
  expect(displayRows(10563, exampleRows(10563).join('\n')).stdout).toBe(
    'u + v = (6, -1, 13)\nu - v = (10, -7, -1)\nu * 3 = (24, -12, 18)\nu / 2 = (4, -2, 3)\n'
  );
  expect(displayRows(9907, exampleRows(9907).join('\n')).stdout).toBe(
    '23.34375 => 10111.01011\n1011.11101 => 11.90625\n'
  );
});

it('checks integer examples for rainfall termination and tree connectors', () => {
  expect(displayRows(18107, exampleRows(18107).join('\n')).stdout).toBe(
    '1.5\nNo readings\n-2.0\n'
  );
  const tree = displayRows(8914, exampleRows(8914).join('\n')).stdout;
  expect(tree.startsWith('1\n├── 2\n│   ├── 4\n│   │   ├── 8\n')).toBe(true);
  expect(tree.endsWith('        └── 15\n')).toBe(true);
});
