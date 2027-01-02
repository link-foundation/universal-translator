import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { directionContracts } from '../../scripts/rosetta-contracts.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { priorityLanguages } from '../../scripts/rosetta-coverage.mjs';
import { it } from 'test-anywhere';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  classicInputs,
  priorityInputs,
} from '../../examples/rosetta/priority/supplemental.mjs';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { readbackProfiles } from '../../examples/rosetta/priority/readback-profiles.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
  prepareReadbacks,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const recipes = readFileSync(controlledFile, 'utf8').split('\n');
function recipe(pageid) {
  const line = recipes.find((row) => row.startsWith(`{"pageid":${pageid},`));
  return JSON.parse(line).rows;
}

function checkInput(id, pageid) {
  const fixture = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  const inputs = priorityInputs(recipe(pageid), pageid);
  assert.ok(Object.hasOwn(inputs, id));
  verifySource({ ...fixture, sources: inputs }, id, javascriptEngine());
}

for (const [profile, { render, excluded }] of Object.entries(
  readbackProfiles
)) {
  it(`checks priority readbacks and explicit gaps for ${profile}`, () => {
    for (const id of [117, 7117, 13091]) {
      checkInput(profile, id);
    }
    for (const id of excluded) {
      const rows = recipe(id);
      assert.throws(() => render(rows), /Unsupported/u);
      assert.equal(Object.hasOwn(priorityInputs(rows, id), profile), false);
    }
  });
}

it('orders Rocq text through the Unicode scalar comparison helper', () => {
  for (const pageid of [13607, 13614]) {
    const input = readbackProfiles.rocq.render(recipe(pageid));
    assert.match(input, /\(ut_scalar_compare \w+ \w+\) >\? 0/u);
    assert.match(input, /\(ut_scalar_compare \w+ \w+\) <\? 0/u);
    checkInput('rocq', pageid);
  }
});

it('gives empty Crystal arguments the element type of their text siblings', () => {
  for (const pageid of [
    6730, 9746, 10147, 10271, 10551, 11753, 12990, 13607, 13614, 18312, 18956,
  ]) {
    const rows = recipe(pageid);
    const original = recipe(pageid);
    const source = readbackProfiles.crystal.render(rows);
    assert.deepEqual(rows, original);
    assert.ok(source.includes('Array.new(0_i64, "")'), String(pageid));
    checkInput('crystal', pageid);
  }
});

it('keeps Ada loop bounds and accepts built-in operation names during use analysis', () => {
  for (const pageid of [117, 1090, 11965, 13299, 13569]) {
    checkInput('ada', pageid);
  }
});

for (const profile of ['agda', 'blood', 'kova']) {
  it(`checks typed callback arguments, effects and composition in ${profile}`, () => {
    for (const pageid of [245, 796, 1917, 7434, 10163, 22236]) {
      checkInput(profile, pageid);
    }
  });
}

for (const profile of [
  'lean',
  'rocq',
  'agda',
  'bash',
  'blood',
  'kova',
  'crystal',
  'elixir',
  'rattle',
]) {
  it(`checks independent filesystem inputs in ${profile}`, () => {
    for (const pageid of [
      252, 326, 475, 476, 477, 478, 479, 7456, 7796, 7993, 8068, 8307, 10192,
      10265, 11404,
    ]) {
      checkInput(profile, pageid);
    }
  });
}

for (const profile of ['lean', 'rocq', 'agda']) {
  it(`checks Unicode character input in ${profile}`, () => {
    for (const pageid of [
      955, 2023, 2190, 4426, 6102, 6114, 6833, 8013, 9350, 12142,
    ]) {
      checkInput(profile, pageid);
    }
  });
  it(`checks integer formatting and parsing in ${profile}`, () => {
    for (const pageid of [1658, 2221]) {
      checkInput(profile, pageid);
    }
  });
}

for (const [profile, pageid, names] of [
  ['ada', 6667, ['dog', 'Dog', 'DOG']],
  ['kova', 6667, ['dog', 'Dog', 'DOG']],
  ...['matlab', 'ada', 'blood', 'kova', 'rattle'].map((profile) => [
    profile,
    7361,
    ['Δ'],
  ]),
]) {
  it(`restores literal identifiers from independent ${profile} bindings on ${pageid}`, () => {
    const input = readbackProfiles[profile].render(recipe(pageid));
    assert.doesNotMatch(input, /Δ/u);
    if (profile === 'kova') {
      assert.doesNotMatch(input, /Dog|DOG/u);
    }
    const js = javascriptEngine().translate(input, profile, 'javascript');
    for (const name of names) {
      assert.ok(js.includes(` ${name} = `), js);
    }
    checkInput(profile, pageid);
  });
}

it('preserves literal output boundaries in SQLite shell scripts', () => {
  const rows = [
    [0, 'print', { value: ['text', "isn't"] }],
    [0, 'print-line', { value: ['text', ' empty'] }],
  ];
  const source = sqlSource(rows);
  assert.equal(
    source,
    `.separator "|" ""
SELECT 'isn''t';
.separator "|" "\\n"
SELECT ' empty';
`
  );
  const output = javascriptEngine().translate(source, 'sql', 'javascript');
  assert.ok(output.includes('process.stdout.write('), output);
  assert.ok(output.includes('console.log('), output);
});

it('resolves the original file once before renaming and writing through a symlink', () => {
  const sql = sqlSource(recipe(8068));
  assert.equal(sql.match(/ut_real_path\('original'\)/gu)?.length, 1);
  assert.match(sql, /ut_rename_path\(/u);
  assert.match(sql, /ut_write_file\(/u);
  checkInput('sql', 8068);
});

const sqlitePages = profiles.sql.reviewed;
it('keeps each directory call separate and checks links before file suffixes', () => {
  const parents = recipe(10265);
  const sql = sqlSource(parents);
  assert.equal(sql.match(/ut_make_directory\(/gu)?.length, 6);
  assert.match(sql, /ut_scalar_at\(/u);
  const listing = sqlSource(recipe(252));
  assert.match(listing, /NOT ut_is_symlink\(/u);
  assert.match(listing, /ut_scalar_slice\(/u);
  for (const page of [252, 10265]) {
    assert.ok(sqlitePages.includes(page));
  }
  parents.at(-1)[2].expression[1].arguments[1][0] = ['number', '0'];
  assert.throws(() => sqlSource(parents), /Unsupported SQL/u);
});

it('retains all reviewed SQLite inputs without duplicating a page', () => {
  assert.ok(sqlitePages.length >= 250);
  assert.equal(new Set(sqlitePages).size, sqlitePages.length);
});

it('decodes packed text arguments when interpolating SQLite results', () => {
  for (const page of [1304, 6436, 6821]) {
    assert.ok(sqlitePages.includes(page));
    const sql = sqlSource(recipe(page));
    assert.match(sql, /json_extract\(/u);
    assert.match(sql, /printf\('%s%s/u);
  }
});

it('checks immutable dictionary searches and scalar strides in SQLite', () => {
  for (const page of [8931, 12469, 13269, 13292, 13402]) {
    assert.ok(sqlitePages.includes(page));
    checkInput('sql', page);
  }
  const rows = recipe(13269);
  const stride = rows[13][2].value[1];
  assert.deepEqual(stride.right, ['number', '2']);
  stride.right = ['number', '0'];
  assert.throws(() => sqlSource(rows), /Unsupported SQL/u);
  const changed = recipe(13269);
  changed.splice(21, 0, [
    4,
    'assign',
    { name: ['name', 'var8'], value: ['number', '0'] },
  ]);
  assert.throws(() => sqlSource(changed), /Unsupported SQL/u);
  const unchanged = recipe(13402);
  unchanged[25][2].value[0] = 'add';
  assert.throws(() => sqlSource(unchanged), /Unsupported SQL/u);
});

it('keeps early text returns and counts appended scalars in SQLite', () => {
  for (const page of [12615, 12617, 12639, 12643]) {
    assert.ok(sqlitePages.includes(page));
    checkInput('sql', page);
  }
});

it('keeps numeric vectors separate from the Unicode formatter table in SQLite', () => {
  checkInput('sql', 13979);
});

it('sizes a SQLite workspace from scalar counts across the batch', () => {
  const sql = sqlSource(recipe(10038));
  assert.doesNotMatch(sql, /zeroblob\(1024 - 1\)/u);
  checkInput('sql', 10038);
});

it('keeps the word list and Unicode length indices local to each SQLite call', () => {
  for (const page of [2311, 10147, 10551, 18956]) {
    assert.ok(sqlitePages.includes(page));
    checkInput('sql', page);
  }
  const rows = recipe(18956);
  const name = rows[0][2].parameters[1][0];
  rows.splice(1, 0, [
    1,
    'set-element',
    { name, index: ['number', '0'], value: ['text', 'changed'] },
  ]);
  assert.throws(() => sqlSource(rows), /Unsupported SQL/u);
});

it('shares only immutable word tables and joins literal Unicode scalars', () => {
  const rows = recipe(11571);
  const sql = sqlSource(rows);
  assert.equal(sql.match(/'Rat'/gu)?.length, 1);
  assert.match(sql, /json_array\('甲', '乙'/u);
  assert.match(sql, /printf\('%s%s', json_extract\(/u);
  const calls = rows.filter(([, kind]) => kind === 'print-line');
  calls[1][2].value[1].arguments[1][1][1].elements[1][0][1] = 'Mouse';
  const separate = sqlSource(rows);
  assert.equal(separate.match(/'Rat'/gu)?.length, 1);
  assert.equal(separate.match(/'Mouse'/gu)?.length, 1);
  const js = javascriptEngine().translate(separate, 'sql', 'javascript');
  const { runs } = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/11571.json', import.meta.url),
      'utf8'
    )
  );
  runs[0].stdout = runs[0].stdout.replace('Rat', 'Mouse');
  const observe = fixtureObserver();
  assertBehavior(observe, separate, 'sql', runs);
  assertBehavior(observe, js, 'javascript', runs);

  const changed = recipe(11571);
  const array = changed[0][2].parameters[1][1];
  changed.splice(1, 0, [
    1,
    'set-element',
    { name: array, index: ['number', '0'], value: ['text', 'Mouse'] },
  ]);
  assert.throws(() => sqlSource(changed), /Unsupported SQL/u);
});

it('reads lines independently for both text processing and CSV rewrites', () => {
  for (const page of [1404, 9630]) {
    assert.ok(sqlitePages.includes(page));
    const sql = sqlSource(recipe(page));
    assert.match(sql, /ut_read_file_lines/u);
    assert.match(sql, /json_array_length/u);
    assert.match(sql, /json_extract/u);
  }
});

it('only accepts argument vectors without a leading program name', () => {
  const rows = recipe(475);
  assert.match(sqlSource(rows), /coalesce\(:ut_arguments, '\[\]'\)/u);
  rows[0][2].value[1].includeProgram = ['bool', true];
  assert.throws(() => sqlSource(rows), /Unsupported SQL recipe/u);
});

it('reads file scans independently through the last row and any literal tail', () => {
  for (const page of [6683, 7117, 14165, 20589]) {
    assert.ok(sqlitePages.includes(page));
    checkInput('sql', page);
  }
  const cursor = recipe(6683);
  cursor[24][2].value = ['number', '0'];
  assert.throws(() => sqlSource(cursor), /Unsupported SQL/u);
  const append = recipe(7117);
  append[1][2].value = ['name', 'var0'];
  assert.throws(() => sqlSource(append), /Unsupported array-append/u);
  const group = recipe(14165);
  group[5][2].value = ['number', '0'];
  assert.throws(() => sqlSource(group), /Unsupported SQL/u);
  const dictionary = recipe(20589);
  dictionary.at(-1)[2].value[1].arguments[1][1] = ['number', '1'];
  assert.throws(() => sqlSource(dictionary), /Unsupported SQL/u);
});

it('checks every literal text call in an independent SQLite recipe', () => {
  for (const page of [2758, 5321, 9295, 10203, 11844, 11893, 13886]) {
    assert.ok(sqlitePages.includes(page));
    const rows = recipe(page);
    const sql = sqlSource(rows);
    const calls = rows.filter(([, kind]) => kind === 'print-line').length;
    assert.equal(sql.match(/WITH RECURSIVE fn_t_apply/gu)?.length, calls);
    assert.doesNotMatch(sql, /ut_read_line/u);
  }
  const between = recipe(11844);
  between.at(-1)[2].value[1].arguments[1][1] = ['number', '1'];
  assert.throws(() => sqlSource(between), /Unsupported SQL recipe/u);
  const soundex = recipe(2758);
  soundex.at(-1)[2].value[1].arguments[1][0] = ['text', '!'];
  assert.throws(() => sqlSource(soundex), /Unsupported SQL recipe/u);
});

it('checks whole-file edit arguments and progress on both replacement paths', () => {
  for (const page of [6122, 7424]) {
    assert.ok(sqlitePages.includes(page));
    const rows = recipe(page);
    const sql = sqlSource(rows);
    assert.match(sql, /ut_read_file\(t_slot0\)/u);
    assert.match(sql, /ut_write\(ut_write_file\(t_slot0,/u);
    rows.at(-1)[2].value[1].arguments[1].pop();
    assert.throws(() => sqlSource(rows), /Unsupported SQL recipe/u);
  }
  const rows = recipe(6122);
  const advance = rows.findLast(([, kind]) => kind === 'assign')[2];
  advance.value[1].right = ['number', '0'];
  assert.throws(() => sqlSource(rows), /Unsupported SQL recipe/u);
});

it('checks every exit type in a file scan', () => {
  for (const page of [7423, 7826]) {
    assert.ok(sqlitePages.includes(page));
    assert.match(sqlSource(recipe(page)), /readfile\('input\.txt'\)/u);
  }
  const rows = recipe(7423);
  rows.find(([, kind]) => kind === 'return-value')[2].value = ['number', '0'];
  assert.throws(() => sqlSource(rows), /Unsupported SQL recipe/u);
});

it('requires the interactive input to stop on an empty reply', () => {
  const rows = recipe(6116);
  assert.match(sqlSource(rows), /ut_integer_divide/u);
  rows.at(-1)[2].value = ['number', '0'];
  assert.throws(() => sqlSource(rows), /Unsupported SQL recipe/u);
});

it('keeps the current vector length through straight-line SQLite appends', () => {
  const rows = recipe(2437);
  const array = rows[4][2].array;
  const length = ['length', { array }];
  rows.splice(4, 0, [0, 'print-line', { value: length }]);
  rows[5][2].value = length;
  const sql = sqlSource(rows);
  const js = javascriptEngine().translate(sql, 'sql', 'javascript');
  const observe = fixtureObserver();
  const runs = [{ stdout: '17\n1\n17\n1\n2\n' }];
  assertBehavior(observe, sql, 'sql', runs);
  assertBehavior(observe, js, 'javascript', runs);
  const premature = ['element', { array, index: ['number', '1'] }];
  rows.splice(4, 0, [0, 'print-line', { value: premature }]);
  assert.throws(() => sqlSource(rows), /Unsupported array-append recipe/u);
  rows.splice(4, 1, [0, 'declare', { name: ['name', 'alias'], value: array }]);
  assert.throws(() => sqlSource(rows), /Unsupported array-append recipe/u);
});

it('preserves one draw per move and validates the bounds of a random index', () => {
  for (const [page, sides] of [
    [11500, 6],
    [11933, 20],
  ]) {
    const rows = recipe(page);
    const sql = sqlSource(rows);
    assert.ok(sql.includes(`ut_random_below(${sides})`));
    assert.equal(sql.match(/ut_random_below/gu)?.length, 1);
    assert.match(sql, /ut_read_line\(\)/u);
    assert.match(sql, /json_extract\(/u);
    assert.ok(sqlitePages.includes(page));
    checkInput('sql', page);
  }
  const outside = recipe(11933);
  outside.at(-2)[2].value[1].index[1].arguments[1][0][1] = '21';
  assert.throws(() => sqlSource(outside), /Unsupported SQL/u);
  const missingEof = recipe(11500);
  missingEof.find(([, kind]) => kind === 'if')[2].condition[1].right[1].right =
    ['text', 'end'];
  assert.throws(() => sqlSource(missingEof), /Unsupported SQL/u);
  const stalled = recipe(11500);
  stalled.at(-1)[2].value[1].right[1] = '0';
  assert.throws(() => sqlSource(stalled), /Unsupported SQL/u);
});

it('counts standalone SQL records exactly once alongside generated sources', () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/7796.json', import.meta.url),
      'utf8'
    )
  );
  assert.match(fixture.sources.sql, /ut_append_file\(/u);
  assert.equal(Object.hasOwn(priorityInputs(recipe(7796), 7796), 'sql'), false);
  verifySource(fixture, 'sql', javascriptEngine());
});

it('reads a fresh line per call and stops without dropping an unterminated line', () => {
  const rows = recipe(6833);
  const sql = sqlSource(rows);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const runs = [
    { input: '', stdout: '' },
    { input: 'a\r\n\n🦊\0e\u0301\r', stdout: '1\n0\n5\n' },
  ];
  const observe = fixtureObserver();
  assertBehavior(observe, sql, 'sql', runs);
  assertBehavior(observe, js, 'javascript', runs);
  const eof = rows.find(([, kind]) => kind === 'return-value');
  eof[2].value = ['number', '1'];
  assert.throws(() => sqlSource(rows), /Unsupported SQL/u);
  const stalled = recipe(6833);
  stalled.find(
    ([, kind, term]) => kind === 'assign' && term.value[0] === 'read-character'
  )[2].value = ['text', 'x'];
  assert.throws(() => sqlSource(stalled), /Unsupported SQL/u);
});

it('keeps SQLite random draws outside repeated character scans', () => {
  for (const page of [6102, 6114]) {
    const rows = recipe(page);
    const sql = sqlSource(rows);
    assert.equal(sql.match(/ut_random_below\(10\)/gu)?.length, 1);
    assert.match(sql, /ut_read_character\(\)/u);
    assert.ok(sqlitePages.includes(page));
    checkInput('sql', page);
    const eof = rows.find(([, kind]) => kind === 'if')[2].condition;
    eof[1].right = ['text', 'stop'];
    assert.throws(() => sqlSource(rows), /Unsupported SQL/u);
    eof[1].right = ['text', ''];
    const search = rows.find(([, kind]) => kind === 'for-stepped');
    search[2].step = ['number', '1'];
    assert.throws(() => sqlSource(rows), /Unsupported SQL/u);
  }
});

it('rejects filters with a changed input cursor, slice step or array index', () => {
  const characters = recipe(955);
  assert.match(sqlSource(characters), /ut_read_character/u);
  characters.at(-2)[2].value = ['read-line', {}];
  assert.throws(() => sqlSource(characters), /Unsupported SQL recipe/u);
  const lines = recipe(13291);
  assert.match(sqlSource(lines), /ut_stream\.t_slot0/u);
  lines.at(-1)[2].name[1] = 'other';
  assert.throws(() => sqlSource(lines), /Unsupported SQL recipe/u);
  const slice = recipe(13296);
  assert.match(sqlSource(slice), /ut_scalar_slice/u);
  slice.find(([, kind]) => kind === 'for-stepped')[2].step[1] = '-2';
  assert.throws(() => sqlSource(slice), /Unsupported SQL recipe/u);
  const counts = recipe(13412);
  counts.find(([, kind]) => kind === 'set-element')[2].index = ['number', '5'];
  assert.throws(() => sqlSource(counts), /Unsupported SQL recipe/u);
});

// Run each proof independently so a long loop (e.g. the 100,000 draws on
// page 13005) does not consume the time budget for unrelated programs.
for (const pageid of sqlitePages) {
  it(`checks the independent SQLite script for page ${pageid}`, () => {
    checkInput('sql', pageid);
  });
}

it('checks recursive calls, Unicode operations and dense vectors in Bash', () => {
  for (const pageid of [
    245, 250, 403, 423, 439, 889, 955, 1535, 2311, 2330, 3787, 3791, 4334, 4426,
    5351, 5919, 6131, 6175, 6667, 6833, 7194, 7361, 7414, 8013, 8192, 8305,
    9350, 9571, 9746, 9835, 10062, 10230, 10508, 10551, 10558, 10848, 11503,
    11571, 11717, 12142, 12252, 12282, 12606, 12798, 13590, 13607, 13614, 13953,
    18844, 21333, 22236,
  ]) {
    checkInput('bash', pageid);
  }
});

it('compares words and guarded text elements in Bash searches', () => {
  for (const pageid of [9573, 12993, 14304, 18182]) {
    checkInput('bash', pageid);
  }
});

it('preserves Bash real arrays, matrix powers and string decoders', () => {
  for (const pageid of [10646, 11752, 12274, 12288, 12451, 12717, 20173]) {
    checkInput('bash', pageid);
  }
});

it('reads back Bash digit searches, sequence generators and biorhythms', () => {
  for (const pageid of [
    9987, 12509, 12523, 12655, 12667, 12756, 12819, 13005, 13030, 13066, 13279,
    13947, 14395, 18733, 18874, 21042,
  ]) {
    checkInput('bash', pageid);
  }
});

it('retries conflicting private names with separate Bash procedure scopes', () => {
  for (const pageid of [1035, 1658, 2221, 12953]) {
    checkInput('bash', pageid);
  }
});

it('copies the full Bash result array before a subsequent call', () => {
  const rows = recipe(7921);
  assert.equal(profiles.bash.render(rows).split('=("${REPLY[@]}")').length, 3);
  checkInput('bash', 7921);
});

it('keeps argv as an array inside a single Bash entry call', () => {
  const rows = recipe(9984);
  const original = recipe(9984);
  const source = profiles.bash.render(rows);
  assert.deepEqual(rows, original);
  assert.match(
    source,
    /var11\(\) \{\s+process_arguments 0\s+local var12=\("\$\{REPLY_BYTES\[@\]\}"\)/u
  );
  const js = javascriptEngine().translate(source, 'bash', 'javascript');
  assertBehavior(fixtureObserver(), js, 'javascript', [
    { args: ['3', '5', 'LUCKY'], stdout: '7 9 13\n' },
    { args: ['', 'two words'], stdout: 'invalid\n' },
  ]);
  // Another call to the same function must retain its own parameters.
  const again = original.at(-1);
  again[2].value[1].arguments[1] = [
    ['array', { elements: ['items', [['text', '3']]] }],
  ];
  rows.splice(2, 0, [1, 'return-value', again[2]]);
  assert.throws(() => profiles.bash.render(rows), /constant Bash text vector/u);
});

it('preserves individual Bash elements when appending bytes, numbers and text', () => {
  for (const pageid of [722, 1219, 8047]) {
    const source = profiles.bash.render(recipe(pageid));
    assert.match(source, /\+=\(/u);
    checkInput('bash', pageid);
  }
});

it('keeps Bash arithmetic separate from untrusted text', () => {
  const text = '$(echo hello) `pwd` $var0 "quoted"';
  const rows = [[0, 'print-line', { value: ['text', text] }]];
  const source = profiles.bash.render(rows);
  assert.ok(source.includes('\\$(echo hello) \\`pwd\\` \\$var0 \\"quoted\\"'));
  assert.throws(
    () =>
      profiles.bash.render([
        [0, 'print-line', { value: ['number', '1;echo hello'] }],
      ]),
    /Invalid numeric literal/u
  );
});

it('checks LLVM branches, argv, integer flags, vectors and file bytes', () => {
  for (const pageid of [2311, 403, 2330, 889, 9701]) {
    checkInput('llvm', pageid);
  }
});

it('loads floating-point vectors using the LLVM binary64 type', () => {
  const { llvm } = priorityInputs(recipe(2257), 2257);
  assert.match(llvm, /load double, ptr/u);
  checkInput('llvm', 2257);
});

it('checks ARM64 calls, flags, argv, array results and byte output', () => {
  for (const pageid of [250, 2330, 403, 7921, 9701]) {
    checkInput('arm64', pageid);
  }
});

for (const profile of ['jvm', 'cil']) {
  it(`checks ${profile} branches, vector calls, Unicode, argv and byte files`, () => {
    for (const pageid of [2311, 7921, 889, 423, 403, 9701]) {
      checkInput(profile, pageid);
    }
    checkInput(profile, 2257);
  });
}

for (const profile of ['gas', 'nasm']) {
  it(`checks ${profile} register arguments, flags, UTF-8 and file output`, () => {
    for (const pageid of [10062, 2330, 423, 9701]) {
      checkInput(profile, pageid);
    }
  });
  it(`rejects calls exceeding the ${profile} argument registers`, () => {
    const rows = recipe(10055);
    const declaration = rows.find(([, kind]) => kind === 'function');
    declaration[2].parameters[1].push(['name', 'var999']);
    assert.throws(
      () => profiles[profile].render(rows),
      /System V argument limit/u
    );
  });
}

it('isolates large assembly inputs without dropping later readbacks', () => {
  const calls = [];
  // The 191 KiB assembly in the final group once exhausted the whole
  // process budget and hid three subsequent, unrelated results.
  const assembly = [20632, 21041, 21042, 21050].map((pageid) =>
    profiles.arm64.render(recipe(pageid))
  );
  const sources = ['first', 'Δ'.repeat(65537), ...assembly];
  const reader = prepareReadbacks(
    {
      translateBatch(requests) {
        calls.push(requests.length);
        return requests.map(({ source }) => ({
          translation: source.length.toString(),
        }));
      },
    },
    'arm64',
    sources
  );
  assert.deepEqual(calls, [1, 1, 1, 3]);
  for (const source of sources) {
    assert.equal(
      reader.translateChecked(source, 'arm64', 'javascript'),
      String(source.length)
    );
  }
});

it('batches distinct native inputs and keeps individual checked results', () => {
  const calls = [];
  const reader = prepareReadbacks(
    {
      translateBatch(requests) {
        calls.push(requests.length);
        return requests.map(({ source }) =>
          source === 'bad'
            ? { error: 'unreadable' }
            : { translation: source.toUpperCase() }
        );
      },
    },
    'gas',
    ['one', 'two', 'bad', 'one']
  );
  assert.deepEqual(calls, [3]);
  assert.equal(reader.translateChecked('two', 'gas', 'javascript'), 'TWO');
  assert.throws(
    () => reader.translateChecked('bad', 'gas', 'javascript'),
    /unreadable/u
  );
  assert.throws(
    () => reader.translateChecked('one', 'nasm', 'javascript'),
    /Missing checked/u
  );
});

it('loads only the selected direction sources and resolves a lesson across shards', async () => {
  const catalog = await readCatalog();
  const selected = catalog.filter(({ pageid }) => [117, 8030].includes(pageid));
  const one = await directionContracts(catalog, selected, ['go']);
  assert.equal(one.size, 2);
  const original = (id) =>
    JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
        'utf8'
      )
    );
  for (const { pageid, revision } of selected) {
    const test = one.get(pageid);
    const fixture = original(pageid === 8030 ? 19 : pageid);
    assert.equal(test.revision, revision);
    assert.deepEqual(test.sources, { go: fixture.sources.go });
    assert.equal(test.source, undefined);
    assert.equal(test.binaries, undefined);
  }
  const all = await directionContracts(catalog, selected, priorityLanguages);
  assert.equal(all.get(8030).source, original(19).source);
  assert.deepEqual(all.get(117).sources, original(117).sources);
});

it('types returned Agda closures and marks unused Ada scalar capture helpers', () => {
  const { agda, ada } = priorityInputs(recipe(1917), 1917);
  assert.ok(agda.includes(' : IO Unary → IO Unary → IO Unary'));
  assert.ok(ada.includes('pragma Unreferenced (ut_fn_box, ut_fn_value);'));
  for (const profile of ['agda', 'ada']) {
    checkInput(profile, 1917);
  }
});

it('formats small Agda fractions in decimal notation in independent inputs', () => {
  const { agda } = priorityInputs(recipe(6131), 6131);
  assert.ok(agda.includes('Numeric.showFFloat Nothing'));
  checkInput('agda', 6131);
});

it('reads CRLF and returns empty text past the last scalar in independent Agda inputs', () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/1541.json', import.meta.url),
      'utf8'
    )
  );
  const sources = classicInputs(1541, fixture.sources.python);
  verifySource({ ...fixture, sources }, 'agda', javascriptEngine());
  const palindrome = sources.agda;
  const sentences = readbackProfiles.agda.render(recipe(13967));
  assert.ok(
    palindrome.includes("finish (case acc of { '\\r':xs -> xs; _ -> acc })")
  );
  for (const source of [palindrome, sentences]) {
    assert.ok(
      source.includes('if x1 < 0 || x1 >= toInteger (T.length x0) then T.empty')
    );
  }
  checkInput('agda', 13967);
});

it('keeps the final empty line of a Crystal string case result', () => {
  const { crystal } = priorityInputs(recipe(401), 401);
  assert.ok(crystal.includes('print(var0(""), "\\n")'));
  checkInput('crystal', 401);
});

it('propagates writes through a slice alias and a forwarded Zig argument', () => {
  const { zig } = priorityInputs(recipe(18610), 18610);
  assert.match(zig, /fn var6\(var9: \[\]i64,/u);
  checkInput('zig', 18610);
});

it('widens the Crystal size used as the Hopido puzzle sentinel', () => {
  const { crystal } = priorityInputs(recipe(10176), 10176);
  assert.ok(crystal.includes('var5 = var2.size.to_i64'));
  checkInput('crystal', 10176);
});

it('copies the live Kova string accumulator when storing tokens', () => {
  const { kova } = priorityInputs(recipe(377), 377);
  assert.equal(kova.match(/\[usize\(var3\)\] = var4\.clone\(\)/gu)?.length, 2);
  checkInput('kova', 377);
});

it('writes the unconditional Kova loop without a true guard', () => {
  const { kova } = priorityInputs(recipe(4709), 4709);
  assert.match(kova, /\bfor \{/u);
  assert.doesNotMatch(kova, /\bfor true \{/u);
  checkInput('kova', 4709);
});

it('anchors literal arithmetic in Blood and Kova interpolations', () => {
  const { blood, kova } = priorityInputs(recipe(3157), 3157);
  assert.ok(blood.includes('1i64 * 2'));
  assert.ok(kova.includes('i64(1) * 2'));
  checkInput('blood', 3157);
  checkInput('kova', 3157);
});

for (const [page, vector] of [
  [780, ': Vec<f64> = Vec.filled(0, 0.0)'],
  [1173, ': Vec<i64> = [7, -4, 7, 0]'],
]) {
  it(`types the independent Blood traversal on page ${page}`, () => {
    const fixture = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
        'utf8'
      )
    );
    const sources = classicInputs(page, fixture.sources.python);
    assert.ok(sources.blood.includes(vector));
    verifySource({ ...fixture, sources }, 'blood', javascriptEngine());
  });
}

it('reserves only the elements written by a counted append loop', () => {
  for (const pageid of [1219, 7461, 10451]) {
    const source = profiles.nasm.render(recipe(pageid));
    const fixture = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
        'utf8'
      )
    );
    const js = javascriptEngine().translate(source, 'nasm', 'javascript');
    assertBehavior(fixtureObserver(), js, 'javascript', fixture.runs);
  }
  // Start with two initialized values and append the current element.
  // Reading slot two instead would read past the end on the first iteration.
  const rows = recipe(7461);
  const one = ['number', '1'];
  rows[4][2].value = ['array', { elements: ['items', [one, one]] }];
  const append = rows[7][2];
  rows[6][2].condition[1].left = ['length', { array: append.array }];
  append.value = ['element', { array: append.array, index: rows[5][2].name }];
  rows.splice(8, 0, globalThis.structuredClone(rows[7]));
  const source = profiles.nasm.render(rows);
  const js = javascriptEngine().translate(source, 'nasm', 'javascript');
  assertBehavior(fixtureObserver(), js, 'javascript', [
    { stdout: '1\n'.repeat(11) },
  ]);
  append.value[1].index = ['number', '2'];
  assert.throws(
    () => profiles.nasm.render(rows),
    /Unsupported array-append recipe/u
  );
  const loop = recipe(7461);
  loop[8][2].value[1].right = ['number', '0'];
  assert.throws(
    () => profiles.nasm.render(loop),
    /Unsupported array-append recipe/u
  );
});

it('keeps effectful Lean operands inside the short-circuit actions', () => {
  const source = readbackProfiles.lean.render(recipe(5351));
  for (const op of ['andM', 'orM']) {
    assert.ok(source.includes(`← _root_.${op} (do return`), source);
  }
  checkInput('lean', 5351);
});

it('reads Bash percolation, expression searches and consecutive divisor counts', () => {
  for (const pageid of [9677, 11549, 14182]) {
    checkInput('bash', pageid);
  }
});

it('calls standalone Bash predicates directly inside loop bodies', () => {
  for (const [pageid, condition] of [
    [11682, '(!REPLY)'],
    [14176, 'REPLY'],
  ]) {
    const source = profiles.bash.render(recipe(pageid));
    assert.ok(source.includes(`if (( ${condition} )); then`));
    checkedTranslation(javascriptEngine(), source, 'bash', 'javascript');
  }
});

it('reads real Bash callback dispatch and recursive predicates before native review', () => {
  for (const pageid of [796, 11682]) {
    const source = profiles.bash.render(recipe(pageid));
    const js = checkedTranslation(
      javascriptEngine(),
      source,
      'bash',
      'javascript'
    );
    const { runs } = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
        'utf8'
      )
    );
    assertBehavior(fixtureObserver(), js, 'javascript', runs);
  }
});

it('rejects mixed integer and real results in the same Bash dispatcher', () => {
  const rows = recipe(796);
  const callback = rows.find(
    ([, key, fields]) =>
      key === 'return-value' && fields.value[0] === 'multiply'
  );
  callback[2].value = ['number', '3'];
  assert.throws(
    () => profiles.bash.render(rows),
    /matching numeric Bash callback signatures/u
  );
});

it('reads binary64 array arithmetic in independent machine inputs', () => {
  for (const pageid of [2257, 13030]) {
    const { runs } = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
        'utf8'
      )
    );
    for (const id of ['arm64', 'llvm', 'gas', 'nasm', 'jvm', 'cil']) {
      const source = profiles[id].render(recipe(pageid));
      const js = checkedTranslation(
        javascriptEngine(),
        source,
        id,
        'javascript'
      );
      assertBehavior(fixtureObserver(), js, 'javascript', runs);
    }
  }
});
