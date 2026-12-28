import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createTranslator } from '../src/index.js';
import { checkRequest } from '../src/live/request.js';
import { itNative } from './translation-only.js';

const t = createTranslator();
const source = readFileSync(
  'examples/translation/c-macros/conditions.h',
  'utf8'
);
const cpp = (text, cppMacros) => t.translate(text, 'c', 'cpp', { cppMacros });

describe('C definitions to C++17', () => {
  it('splices the original table and reads all three nested fields through Meta', () => {
    const options = { cppMacros: 'constexpr' };
    const meta = t.toMeta(source, 'c');
    assert.equal(meta.definitions[0].parameters, '(a)');
    const table = t.fromMeta(meta, 'cpp', options);
    assert.match(table, /std::array<std::array<std::string_view, 3>, 3>/u);
    for (const permission of ['READ', 'WRITE', 'EXEC']) {
      assert.ok(
        table.includes(
          `"CS_MEMPROT_${permission}", "cs_arg_bitop", "Extra(num = PROT_${permission})"`
        )
      );
    }
    assert.equal(cpp(source.replaceAll('\n', '\r\n'), 'auto'), table);
    assert.equal(t.translateFragment(source, 'c', 'cpp', options), table);
    assert.deepEqual(t.unsupportedConcepts(source, 'c', 'cpp', options), []);
    assert.match(cpp(source), /^#define CS_TABLE_CONDITIONS\(a\) a\(/u);
    assert.equal(cpp(source.trimEnd(), 'constexpr'), table);
    assert.equal(
      t.translatePartial(source, 'c', 'cpp', options).complete,
      true
    );
  });
  it('keeps delimiters in strings, character literals, nested arguments and comments', () => {
    const text = `#define ROWS(X) X("a,b", ')', f(1,2)) /* (, */ X("(", ',', f(3,4))`;
    assert.ok(cpp(text, 'constexpr').includes(JSON.stringify('"a,b"')));
    assert.ok(
      cpp(text, 'values').includes(`std::make_tuple("(", ',', f(3,4))`)
    );
    assert.ok(cpp(text, 'visitor').includes(`visit("a,b", ')', f(1,2));`));
    assert.match(
      cpp('#define A 1\n#define S(x) ((x)*(x))', 'inline'),
      /A = \(1\);\ninline constexpr auto S = \[\]\(auto x\)/u
    );
    assert.match(cpp('#define A (1)', 'inline'), /A = \(\(1\)\);/u);
  });
  it('keeps non-tables in auto mode and refuses a forced lossy conversion', () => {
    for (const text of [
      '#define T(X) X(1) X(2,3)',
      '#define T(X) X(1) other()',
      '#define T(X) X(X)',
      '#define T(X) X("',
      '#define T(X) X(1',
      '#define T(X) X(#X)',
      '#define T(X) X(1) ## X(2)',
    ]) {
      assert.equal(cpp(text, 'auto'), `${text}\n`);
      assert.throws(() => cpp(text, 'constexpr'), /Cannot convert macro T/u);
    }
    for (const text of [
      source,
      '#define D(x,x) x',
      '#define S(x) do { x; } while(0)',
    ]) {
      assert.throws(() => cpp(text, 'inline'), /Cannot convert macro/u);
    }
    assert.throws(() => cpp(source, 'other'), /Unknown C\+\+ macro strategy/u);
    assert.throws(
      () => t.translate(source, 'c', 'python'),
      /C macro definitions/u
    );
    assert.equal(
      checkRequest({ source, from: 'c', to: 'cpp', cppMacros: 'values' })
        .options.cppMacros,
      'values'
    );
    assert.throws(() =>
      checkRequest({ source, from: 'c', to: 'cpp', cppMacros: 'other' })
    );
  });
  itNative('checks each representation with C++17 static assertions', () => {
    const rows = '#define VALUES(X) X(1,2) X(3,4)';
    const outputs = [
      `${cpp(
        source,
        'constexpr'
      )}static_assert(CS_TABLE_CONDITIONS[2][2] == "Extra(num = PROT_EXEC)");`,
      `${cpp('#define ROW(X) X(1,2)', 'auto')}static_assert(ROW[0][1] == "2");`,
      `${cpp(rows, 'values')}static_assert(std::get<1>(VALUES[1]) == 4);`,
      `${cpp(
        rows.replace('VALUES', 'VISIT'),
        'visitor'
      )}constexpr int sum(){int n=0; VISIT([&](int x,int y){n+=x+y;});return n;} static_assert(sum()==10);`,
      `${cpp('#define S(x) ((x)*(x))', 'inline')}static_assert(S(5)==25);`,
      `${cpp(
        source
      )}#define COUNT(a,b,c) +1\nstatic_assert(0 CS_TABLE_CONDITIONS(COUNT)==3);`,
    ];
    execFileSync('g++', ['-std=c++17', '-fsyntax-only', '-x', 'c++', '-'], {
      input: outputs.join('\n'),
    });
  });
});
