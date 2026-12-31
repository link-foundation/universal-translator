import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { typedSource } from '../../examples/rosetta/priority/typed-braces.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  attachTyped,
  fortranFile,
  typedFile,
  typedProfiles,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const page = 11503;
const line = (file, id = page) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .find((value) => value.startsWith(`{"pageid":${id},`));
const recipe = line(controlledFile);
const entry = line(typedFile);

it('checks only the requested shard of the selected typed pages', () => {
  const output = execFileSync(
    process.execPath,
    [
      'experiments/issue-89/typed-recipes.mjs',
      '--profile=fortran',
      '--shard=2/3',
      '7796',
      '889',
      '2337',
      '403',
      '11503',
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, UT_RUST: '', ROSETTA_VERBOSE: '1' },
    }
  );
  assert.deepEqual(output.match(/Checking typed inputs for page \d+/gu), [
    'Checking typed inputs for page 889',
    'Checking typed inputs for page 11503',
  ]);
  assert.match(output, /Verified 2 inputs with JavaScript/u);
});

it('preserves the full safe integer range when returning parsed digits', () => {
  const { rows } = JSON.parse(line(controlledFile, 2221));
  const c = typedSource(rows, 'c');
  assert.match(c, /long long var0\(/u);
  assert.ok(c.includes('printf("%lld\\n", var0('));
  assert.match(typedSource(rows, 'cpp'), /long long var0\(/u);
  for (const language of ['java', 'java@1.4', 'csharp']) {
    assert.match(typedSource(rows, language), /static long var0\(/u);
  }
  assert.match(typedSource(rows, 'kotlin'), /fun var0\(.+\): Long/u);
});

function contract(id = page) {
  const {
    revision,
    sources: { python },
    runs,
  } = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
      'utf8'
    )
  );
  return { revision, sources: { python }, runs };
}

it('moves a sole nonrecursive procedure into the typed entry point', () => {
  const id = 7414;
  const test = contract(id);
  const record = line(controlledFile, id);
  attachTyped(
    new Map([[id, test]]),
    [record],
    line(typedFile, id),
    line(fortranFile, id)
  );
  const engine = javascriptEngine();
  for (const profile of [...typedProfiles, 'fortran']) {
    const source = test.sources[profile];
    assert.doesNotMatch(source, /var0/u);
    const js = checkedTranslation(engine, source, profile, 'javascript');
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
  const { rows } = JSON.parse(record);
  const [fn, print, call] = rows;
  const selfCall = [1, ...call.slice(1)];
  assert.throws(
    () => typedSource([fn, selfCall, call], 'java'),
    /Recursive or mismatched procedure call/u
  );
  const twice = typedSource([fn, print, call, call], 'java');
  assert.deepEqual(twice.match(/"started"/gu), ['"started"', '"started"']);
});

it('reads the independent array function in all typed profiles and javac bytecode', () => {
  const test = contract();
  attachTyped(new Map([[page, test]]), [recipe], entry);
  const engine = javascriptEngine();
  for (const profile of typedProfiles) {
    const signatures = {
      c: /int var0\(int var1\[\], ut_array_length ut_count0\)/u,
      objc: /int var0\(int var1\[\], ut_array_length ut_count0\)/u,
      dart: /int var0\(List<int> var1\)/u,
      nim: /proc var0\(var1: seq\[int\]\): int =/u,
      pascal: /function var0\(var1: ValuesOfInt64\): Int64;/u,
      d: /long var0\(long\[\] var1\)/u,
      cpp: /int var0\(std::vector<int> var1\)/u,
      vb: /Function var0\(var1 As Long\(\)\) As Long/u,
      groovy: /long var0\(List<Long> var1\)/u,
      scala: /def var0\(var1: Array\[Long\]\): Long/u,
      'scala@2.9': /def var0\(var1: Array\[Long\]\): Long/u,
      kotlin: /fun var0\(var1: IntArray\): Int/u,
      swift: /func var0\(_ var1: \[Int\]\) -> Int/u,
      'swift@1': /func var0\(var1: \[Int\]\) -> Int/u,
    };
    assert.match(
      test.sources[profile],
      signatures[profile] ?? /static int var0\(int\[\] var1\)/u
    );
    assert.ok(
      checkedTranslation(engine, test.sources[profile], profile, 'javascript')
    );
  }
  assert.equal(test.binaries['jvm-class'].length, test.runs.length);
  assert.ok(
    checkedTranslation(
      engine,
      Buffer.from(test.binaries['jvm-class'][0], 'base64'),
      'jvm-class',
      'javascript'
    )
  );
});
it('rejects changed recipes, classes, stale Python and duplicate sources', () => {
  const test = contract();
  const map = new Map([[page, test]]);
  const attach = (r, e) => attachTyped(map, [r], e);
  const changed = { ...JSON.parse(entry), jvm: 'yv66vg==' };
  assert.throws(
    () => attach(recipe, JSON.stringify(changed)),
    /Changed typed/u
  );
  assert.throws(
    () => attach(recipe.replace('["number","5"]', '["number","6"]'), entry),
    /Changed typed/u
  );
  test.sources.java = 'other';
  assert.throws(() => attach(recipe, entry), /Duplicate java/u);
  test.sources.python += '\n';
  assert.throws(() => attach(recipe, entry), /Stale typed/u);
});

it('reads typed fixtures for command-line loops and file appends', () => {
  const engine = javascriptEngine();
  for (const id of [403, 7796]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      line(typedFile, id)
    );
    for (const profile of typedProfiles) {
      assert.match(
        test.sources[profile],
        profile === 'kotlin' || profile.startsWith('swift')
          ? /ut(?:ProcessArguments|AppendFile)\(/u
          : profile === 'c'
            ? /#include "common_library.h"/u
            : profile === 'cpp'
              ? /#include "common_library.hpp"/u
              : profile === 'dart'
                ? /import 'common_library\.dart';/u
                : profile === 'd' || profile === 'nim'
                  ? /import common_library[;\n]/u
                  : /CommonLibrary/u
      );
      assert.ok(
        checkedTranslation(engine, test.sources[profile], profile, 'javascript')
      );
    }
  }
});

it('keeps C and Objective-C array lengths, ownership and embedded NUL output', () => {
  const engine = javascriptEngine();
  for (const [id, pattern] of [
    [6296, /sizeof var1 \/ sizeof var1\[0\]/u],
    [6760, /ut_heap_take\(pos\d+, var12\(/u],
    [10580, /ut_heap_replace\(var7, var0\(/u],
    [18610, /int\* var9 = var7;/u],
    [5191, /print(?:_l|L)ine\(var0\);/u],
    [9701, /ut_heap_write\("output.b64", var19\);/u],
  ]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      line(typedFile, id)
    );
    for (const profile of ['c', 'objc']) {
      const source = test.sources[profile];
      assert.match(source, pattern);
      const js = checkedTranslation(engine, source, profile, 'javascript');
      assertBehavior(observeProgram, js, 'javascript', test.runs);
    }
  }
});

it('reads C++ forward calls, named vectors and mutable vector copies', () => {
  const engine = javascriptEngine();
  for (const [id, pattern] of [
    [1975, /int var2\(int var1\);/u],
    [889, /std::vector<int> pos\d+\(0, 0\);/u],
    [2337, /std::vector<int> var1 = initialvar1;/u],
    [10006, /std::vector<int>/u],
    [403, /ut_set_process_arguments\(utNativeCount, utNativeArgs\);/u],
  ]) {
    const test = contract(id);
    const map = new Map([[id, test]]);
    const lines = [line(controlledFile, id)];
    const selected = line(typedFile, id);
    const omitted = { ...JSON.parse(selected), sha256: undefined };
    assert.throws(
      () => attachTyped(map, lines, JSON.stringify(omitted)),
      /Changed typed/u
    );
    attachTyped(map, lines, selected);
    assert.match(test.sources.cpp, pattern);
    const js = checkedTranslation(
      engine,
      test.sources.cpp,
      'cpp',
      'javascript'
    );
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
});

it('preserves Pascal array writes, loop exits, reused counters and UTF-8 paths', () => {
  const engine = javascriptEngine();
  for (const id of [889, 7581, 13066, 475]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      line(typedFile, id)
    );
    const js = checkedTranslation(
      engine,
      test.sources.pascal,
      'pascal',
      'javascript'
    );
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
});

it('initializes D real arrays in the streaming statistics recipe', () => {
  const id = 2257;
  const test = contract(id);
  attachTyped(
    new Map([[id, test]]),
    [line(controlledFile, id)],
    line(typedFile, id)
  );
  assert.doesNotMatch(test.sources.d, /return new double\[/u);
  assert.match(test.sources.d, /\[pos\d+\] = 0\.0;/u);
  const js = checkedTranslation(
    javascriptEngine(),
    test.sources.d,
    'd',
    'javascript'
  );
  assertBehavior(observeProgram, js, 'javascript', test.runs);
});

it('copies mutable Kotlin parameters and evaluates range arguments once', () => {
  const engine = javascriptEngine();
  for (const [id, pattern] of [
    [5187, /var var1 = initialvar1/u],
    [4426, /10 downTo 1 step 1/u],
    [13786, /val pos\d+ = var8/u],
  ]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      line(typedFile, id)
    );
    assert.match(test.sources.kotlin, pattern);
    assert.ok(
      checkedTranslation(engine, test.sources.kotlin, 'kotlin', 'javascript')
    );
  }
});

it('saves dynamic Swift bounds and scopes each reused counter to its loop', () => {
  const engine = javascriptEngine();
  for (const id of [1952, 2337, 10006]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      line(typedFile, id)
    );
    for (const profile of ['swift', 'swift@1']) {
      const source = test.sources[profile];
      assert.match(source, /while \(\(pos\d+ < pos\d+\)\)/u);
      const js = checkedTranslation(engine, source, profile, 'javascript');
      assertBehavior(observeProgram, js, 'javascript', test.runs);
    }
  }
});

it('binds Scala exits to their owning loops in both editions', () => {
  const id = 1180;
  const test = contract(id);
  attachTyped(
    new Map([[id, test]]),
    [line(controlledFile, id)],
    line(typedFile, id)
  );
  const engine = javascriptEngine();
  for (const profile of ['scala', 'scala@2.9']) {
    const source = test.sources[profile];
    assert.match(
      source,
      /val (exitLoop\d+) = new _root_\.scala\.util\.control\.Breaks[\s\S]*?\1\.breakable[\s\S]*?\1\.break\(\)/u
    );
    const js = checkedTranslation(engine, source, profile, 'javascript');
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
});

it('passes Groovy lists to methods and limits stepped counters to their loop', () => {
  const engine = javascriptEngine();
  for (const [id, pattern] of [
    [2257, /String var0\(List<Double> var1, long var2\)/u],
    [14386, /while [^\n]+\{\n {4}long var6 = pos\d+\n/u],
  ]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      line(typedFile, id)
    );
    const source = test.sources.groovy;
    assert.match(source, pattern);
    const js = checkedTranslation(engine, source, 'groovy', 'javascript');
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
});

it('preserves empty Visual Basic arrays and text containing computed numbers', () => {
  const engine = javascriptEngine();
  for (const [id, pattern] of [
    [
      11503,
      /Dim (buffer\d+)\(0 - 1\) As Long\s+Console\.WriteLine\(var0\(\1\)\)/u,
    ],
    [250, /\$"\{var1\}" \+ " "/u],
  ]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      line(typedFile, id)
    );
    const source = test.sources.vb;
    assert.match(source, pattern);
    const js = checkedTranslation(engine, source, 'vb', 'javascript');
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
});

for (const [description, ids] of [
  ['arrays whose lengths depend on method inputs', [12412, 13774]],
  ['string concatenation across recursion and loops', [250, 10070]],
]) {
  it(`reads javac ${description}`, () => {
    const engine = javascriptEngine();
    for (const id of ids) {
      const test = contract(id);
      attachTyped(
        new Map([[id, test]]),
        [line(controlledFile, id)],
        line(typedFile, id)
      );
      const binary = Buffer.from(test.binaries['jvm-class'][0], 'base64');
      const code = checkedTranslation(
        engine,
        binary,
        'jvm-class',
        'javascript'
      );
      assertBehavior(observeProgram, code, 'javascript', test.runs);
    }
  });
}

it('reads Dart integer division, interpolation, filled lists and partial lines', () => {
  const engine = javascriptEngine();
  for (const [id, pattern] of [
    [504, /var10 ~\/ var11/u],
    [250, /"\$\{var1\}"/u],
    [889, /List\.filled\(var2, 0, growable: true\)/u],
    [1180, /stdout\.write\(var0\)/u],
    [403, /utSetProcessArguments\(utNativeArgs\)/u],
  ]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      line(typedFile, id)
    );
    assert.match(test.sources.dart, pattern);
    const js = checkedTranslation(
      engine,
      test.sources.dart,
      'dart',
      'javascript'
    );
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
});

it('fills typed string arrays and stores function results in Fortran keys', () => {
  const id = 1392;
  const test = contract(id);
  attachTyped(
    new Map([[id, test]]),
    [line(controlledFile, id)],
    line(typedFile, id),
    line(fortranFile, id)
  );
  const { java, kotlin, fortran } = test.sources;
  assert.match(java, /new String\[/u);
  assert.match(java, /\[pos\d+\] = "";/u);
  assert.match(kotlin, /Array<String>\(\w+\) \{ "" \}/u);
  assert.match(fortran, /(word\d+) = var\d+\(.*\)\n.* = ut_key\(\1\)/u);
  const engine = javascriptEngine();
  for (const profile of ['java', 'kotlin', 'fortran']) {
    const js = checkedTranslation(
      engine,
      test.sources[profile],
      profile,
      'javascript'
    );
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
});

it('checks independent Fortran arrays, guarded subscripts, paths and output from calls', () => {
  const engine = javascriptEngine();
  for (const id of [11503, 889, 2337, 8307, 13823]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      line(typedFile, id),
      line(fortranFile, id)
    );
    const source = test.sources.fortran;
    assert.match(source, /^program main\nuse common_library/u);
    const js = checkedTranslation(engine, source, 'fortran', 'javascript');
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
});

it('rejects stale, conflicting and duplicate Fortran evidence', () => {
  const record = line(fortranFile);
  const attach = (rows, test = contract()) =>
    attachTyped(new Map([[page, test]]), [recipe], entry, rows);
  assert.throws(
    () => attach(JSON.stringify({ pageid: page, sha256: 'stale' })),
    /Changed Fortran/u
  );
  assert.throws(
    () => attach([record, record].join('\n')),
    /Duplicate Fortran/u
  );
  const test = contract();
  test.sources.fortran = 'other';
  assert.throws(() => attach(record, test), /Unexpected Fortran/u);
});

it('keeps literal names distinct when a target folds case or restricts its alphabet', () => {
  const { rows } = JSON.parse(line(controlledFile, 6667));
  const source = typedSource(rows, 'vb').toLowerCase();
  for (const token of [
    'utidx64x6fx67var0',
    'utidx44x6fx67var1',
    'utidx44x4fx47var2',
  ]) {
    assert.equal(source.split(token).length, 3);
  }
  const delta = JSON.parse(line(controlledFile, 7361));
  assert.match(typedSource(delta.rows, 'c'), /utidx394var0/u);
});

it('binds callbacks and evaluates direct procedure arguments once in typed inputs', () => {
  const engine = javascriptEngine();
  for (const id of [
    245, 796, 1917, 5351, 6667, 7361, 7434, 9863, 10163, 22236,
  ]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      line(typedFile, id),
      line(fortranFile, id)
    );
    for (const profile of [...typedProfiles, 'fortran']) {
      const js = checkedTranslation(
        engine,
        test.sources[profile],
        profile,
        'javascript'
      );
      assertBehavior(observeProgram, js, 'javascript', test.runs);
    }
  }
});

it('rejects recursive action expansion in a typed callback fixture', () => {
  const { rows } = JSON.parse(line(controlledFile, 10163));
  rows[1] = [
    1,
    'evaluate',
    { expression: ['call-without-arguments', { callee: rows[0][2].name }] },
  ];
  assert.throws(
    () => typedSource(rows, 'java'),
    /Recursive or mismatched procedure call/u
  );
});

it('checks independent Fortran pages without requiring a Java input', () => {
  const engine = javascriptEngine();
  for (const id of [
    252, 1982, 2262, 5351, 6667, 6783, 7117, 7361, 8047, 10323, 10591, 11933,
    20594,
  ]) {
    const test = contract(id);
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      '',
      line(fortranFile, id)
    );
    assert.deepEqual(Object.keys(test.sources).sort(), ['fortran', 'python']);
    const source = test.sources.fortran;
    const js = checkedTranslation(engine, source, 'fortran', 'javascript');
    assertBehavior(observeProgram, js, 'javascript', test.runs);
  }
});

it('pins the revision, Python source and digest on Fortran-only shards', () => {
  const id = 8047;
  const evidence = line(fortranFile, id);
  const attach = (test, manifest = evidence) =>
    attachTyped(
      new Map([[id, test]]),
      [line(controlledFile, id)],
      '',
      manifest
    );
  const test = contract(id);
  assert.throws(() => attach({ ...test, revision: 0 }), /Stale typed recipe/u);
  assert.throws(
    () => attach({ ...test, sources: { python: 'pass' } }),
    /Stale typed recipe/u
  );
  assert.throws(
    () => attach(test, JSON.stringify({ pageid: id, sha256: 'stale' })),
    /Changed Fortran/u
  );
  assert.throws(
    () => attach(test, [evidence, evidence].join('\n')),
    /Duplicate Fortran/u
  );
  attach(test);
  assert.match(test.sources.fortran, /call ut_append_text\(/u);
  assert.throws(() => attach(test), /Unexpected Fortran/u);
});

it('accepts 64-bit Fortran literals without widening 32-bit recipe profiles', () => {
  const print = (number) => [[0, 'print-line', { value: ['number', number] }]];
  assert.match(
    typedSource(print('9223372036854775807'), 'fortran'),
    /9223372036854775807_8/u
  );
  assert.throws(
    () => typedSource(print('9223372036854775808'), 'fortran'),
    /outside int range/u
  );
  assert.throws(
    () => typedSource(print('9007199254740992'), 'java', true),
    /outside int range/u
  );
  assert.throws(
    () => typedSource(print('2147483648'), 'java'),
    /outside int range/u
  );
});

it('preserves wide intermediates, arrays and checked JVM indices on reviewed pages', () => {
  const id = 9408;
  const test = contract(id);
  const record = line(controlledFile, id);
  const reviewed = line(typedFile, id);
  attachTyped(new Map([[id, test]]), [record], reviewed);
  assert.match(test.sources.c, /ut_heap_i64\(/u);
  assert.match(test.sources.cpp, /std::vector<std::int64_t>/u);
  assert.match(test.sources.java, /new long\[Math\.toIntExact\(/u);
  assert.match(
    test.sources['java@1.4'],
    /Integer\.parseInt\(Long\.toString\(/u
  );
  assert.match(test.sources.kotlin, /longArrayOf\(1L,/u);
  assert.throws(
    () =>
      attachTyped(
        new Map([[id, contract(id)]]),
        [record],
        JSON.stringify({ ...JSON.parse(reviewed), wide: false })
      ),
    /Changed typed inputs/u
  );
});

it('checks wide scalar positions at the boundary of int helpers', () => {
  const { rows } = JSON.parse(line(controlledFile, 12373));
  for (const [language, index] of [
    ['java', 'Math.toIntExact(var22)'],
    ['java@1.4', 'Integer.parseInt(Long.toString(var22))'],
    ['kotlin', 'Math.toIntExact(var22)'],
    ['csharp', 'var22'],
    ['csharp@5', 'var22'],
    ['scala', 'var22'],
  ]) {
    const code = typedSource(rows, language, true);
    assert.ok(code.includes(`ut_scalar_at(var3, ${index})`), language);
    if (language.startsWith('csharp')) {
      assert.match(code, /ut_scalar_at\(string text, long index\)/u);
    }
  }
});

it('keeps the checked draw bound narrow inside wide integer recipes', () => {
  const { rows } = JSON.parse(line(controlledFile, 7760));
  for (const lang of ['java', 'java@1.4', 'kotlin', 'csharp', 'csharp@5']) {
    const code = typedSource(rows, lang, true);
    assert.match(code, /ut_random_below\(2147483646\) \+ 1L/u, lang);
  }
});

it('widens copied byte values but preserves the library buffer type', () => {
  const { rows } = JSON.parse(line(controlledFile, 8170));
  for (const lang of ['java', 'java@1.4', 'csharp', 'csharp@5']) {
    const code = typedSource(rows, lang, true);
    assert.match(code, /int\[\] var7/u, lang);
    assert.match(code, /long var9 = var7\[/u, lang);
  }
  const code = typedSource(rows, 'kotlin', true);
  assert.match(code, /var7: IntArray/u);
  assert.match(code, /var var9 = \(0L \+ var7\[/u);
});

it('widens Kotlin scalar helper results before array sizing and comparison', () => {
  const { rows } = JSON.parse(line(controlledFile, 7991));
  const source = typedSource(rows, 'kotlin', true);
  assert.ok(source.includes('(0L + ut_scalar_length('));
  assert.ok(source.includes('(0L + ut_scalar_compare('));
});

it('keeps a Fortran draw at the point of evaluation', () => {
  const draw = [
    'call',
    {
      callee: ['name', 'random-below'],
      arguments: ['items', [['number', '2']]],
    },
  ];
  const condition = ['equal', { left: draw, right: ['number', '0'] }];
  const program = (kind, predicate) =>
    typedSource(
      [
        [0, 'declare', { name: ['name', 'pos0'], value: ['number', '12'] }],
        [0, kind, { condition: predicate }],
        [1, 'print-line', { value: ['name', 'pos0'] }],
      ],
      'fortran'
    );
  const single = program('if', condition);
  assert.match(single, /pos1 = ut_random_below\(2_8\)\n +if \(\(pos1 == 0_8/u);
  assert.match(program('while', condition), /do while \(\(ut_random_below/u);
  const guarded = program('if', [
    'and',
    { left: ['bool', 'false'], right: condition },
  ]);
  assert.match(guarded, /if \(test\d+\) then\n +test\d+ = \(ut_random_below/u);
});

it('separates unrelated strings, counters and arrays across typed procedures', () => {
  for (const pageid of [1035, 12999]) {
    const { rows } = JSON.parse(line(controlledFile, pageid));
    for (const profile of ['java', 'c', 'kotlin']) {
      const source = typedSource(rows, profile, true);
      const js = checkedTranslation(
        javascriptEngine(),
        source,
        profile,
        'javascript'
      );
      assertBehavior(
        fixtureObserver(),
        js,
        'javascript',
        contract(pageid).runs
      );
    }
  }
});

it('still rejects two incompatible types in the same typed binding', () => {
  const name = ['name', 'var0'];
  assert.throws(
    () =>
      typedSource(
        [
          [0, 'declare', { name, value: ['number', '1'] }],
          [0, 'assign', { name, value: ['text', 'one'] }],
        ],
        'java'
      ),
    /inconsistent types/u
  );
});

it('borrows the seed until a C array result replaces it and evaluates nested producers once', () => {
  for (const pageid of [12998, 13007]) {
    const { rows } = JSON.parse(line(controlledFile, pageid));
    for (const lang of ['c', 'objc']) {
      const source = typedSource(rows, lang, true);
      assert.match(source, /ut_heap_borrow\(var\d+, var\d+, ut_count\d+\)/u);
      assert.doesNotMatch(source, /sizeof var\d+\(/u);
      const js = checkedTranslation(
        javascriptEngine(),
        source,
        lang,
        'javascript'
      );
      assertBehavior(
        fixtureObserver(),
        js,
        'javascript',
        contract(pageid).runs
      );
    }
  }
});

it('preserves explicit text fills when scoping locals and accepts computed vector lengths', () => {
  for (const [pageid, profile] of [
    [12953, 'java'],
    [2262, 'cpp'],
  ]) {
    const { rows } = JSON.parse(line(controlledFile, pageid));
    const source = typedSource(rows, profile, true);
    if (profile === 'java') {
      assert.match(source, /var\d+\[Math\.toIntExact\(var\d+\)\] = ""/u);
    }
    const js = checkedTranslation(
      javascriptEngine(),
      source,
      profile,
      'javascript'
    );
    assertBehavior(fixtureObserver(), js, 'javascript', contract(pageid).runs);
  }
});

it('grows local integer and text arrays across branches and repeated calls', () => {
  for (const pageid of [10529, 8047, 11603]) {
    const { rows } = JSON.parse(line(controlledFile, pageid));
    const test = contract(pageid);
    for (const language of ['java', 'cpp', 'c']) {
      const source = typedSource(rows, language, pageid === 11603);
      const js = javascriptEngine().translate(source, language, 'javascript');
      assertBehavior(fixtureObserver(), js, 'javascript', test.runs);
    }
  }
});

it('rejects a growing local vector shared by another binding', () => {
  const { rows } = JSON.parse(line(controlledFile, 10529));
  const index = rows.findIndex(([, kind]) => kind === 'array-append');
  const target = rows[index][2].array;
  rows.splice(index, 0, [
    rows[index][0],
    'declare',
    { name: ['name', 'var99'], value: target },
  ]);
  for (const language of ['c', 'java']) {
    assert.throws(
      () => typedSource(rows, language),
      /Unsupported array-append recipe/u
    );
  }
});

it('keeps recursive directory traversal as a call in every typed profile', () => {
  const { rows } = JSON.parse(line(controlledFile, 326));
  const { runs } = contract(326);
  for (const language of typedProfiles) {
    const source = typedSource(rows, language);
    if (language === 'nim') {
      assert.equal(source.match(/let ignoredResult\d+ = /gu)?.length, 2);
    }
    const js = javascriptEngine().translate(source, language, 'javascript');
    assertBehavior(fixtureObserver(), js, 'javascript', runs);
  }
});
