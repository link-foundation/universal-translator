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
const guarded = `// Table of small primes
#ifndef PRIMES_H
#define PRIMES_H
#include <stdint.h>
#define PRIMES(X) X(2) X(3)
#endif /* PRIMES_H */
`;

const conditional = `#ifndef ROWS_H
#define ROWS_H
#if defined(FAST)
#ifdef WIDE
#define ROWS(X) X(1) X(2)
#else // narrow
#define ROWS(X) X(3)
#endif
#elif SLOW
#define ROWS(X) X(4)
#else
#ifndef CUSTOM
#define ROWS(X) X(5)
#endif /* CUSTOM */
#endif
#endif // ROWS_H
`;

describe('C preprocessor structure', () => {
  it('keeps nested conditional tables editable and shares headers across all branches', () => {
    const meta = t.toMeta(conditional, 'c');
    const condition = meta.definitions[1];
    assert.equal(condition.kind, 'CHeaderConditional');
    assert.equal(condition.directive, 'if');
    assert.equal(condition.tokens.join(''), 'defined(FAST)');
    assert.equal(t.fromMeta(meta, 'c'), conditional);
    condition.tokens[2] = 'QUICK';
    assert.equal(t.fromMeta(meta, 'cpp'), conditional.replace('FAST', 'QUICK'));
    const output = cpp(conditional, 'values');
    assert.ok(
      output.includes(
        '#define ROWS_H\n#include <array>\n#include <tuple>\n#if defined(FAST)'
      )
    );
    assert.equal(output.split('inline constexpr auto ROWS').length, 5);
    assert.equal(output.split('#include <array>').length, 2);
    assert.ok(output.includes('#else // narrow'));
    for (const invalid of [
      '#if',
      ' #ifdef ONE TWO',
      '#if X\n#else\n#else',
      '#if X\n#else\n#elif Y',
      '#else',
      '#elif TEST',
      '#if X\n#endif unexpected',
    ]) {
      assert.throws(() =>
        cpp(`${invalid}\n#define ITEMS(X) X(1)\n#endif`, 'values')
      );
    }
  });
  it('keeps multiline comments distinct from directives and quoted fields', () => {
    const license = '/* License\n   #define OLD 0\n */';
    const note = '/* unit\n  note */';
    const text = `${license}\n#define LIST(X) X("/*", ${note} 2) X("//", 4) // end\n`;
    const tree = t.toMeta(text, 'c');
    assert.equal(tree.definitions.length, 2);
    assert.equal(tree.definitions[0].spelling, license);
    assert.equal(t.fromMeta(tree, 'c'), text);
    const output = cpp(text, 'values');
    assert.ok(output.startsWith(license));
    assert.ok(output.includes(`${note}\n// end\ninline constexpr auto LIST`));
    assert.ok(output.includes('std::make_tuple("/*", 2)'));
    assert.ok(output.includes('std::make_tuple("//", 4)'));
    assert.equal(
      cpp('#define HALF(x) ((x)/2) /* half */', 'inline'),
      '/* half */\ninline constexpr auto HALF = [](auto x) { return (((x)/2)); };\n'
    );
  });
  it('edits a nested table field once for the preprocessor and C++ writers', () => {
    const text =
      '#define LIST(X) /* a */ X (1, f(2, 3)) /* b */ X(4, /* id */ 5) // end\n';
    const meta = t.toMeta(text, 'c');
    const [first, second] = meta.definitions[0].rows;
    assert.equal(first.kind, 'CMacroRow');
    assert.equal(first.fields[1].kind, 'CMacroField');
    assert.equal(first.fields[1].tokens.join(''), ' f(2, 3)');
    assert.equal(second.before, ' /* b */ ');
    assert.equal(t.fromMeta(meta, 'c'), text);
    first.fields[1].tokens[3] = '7';
    assert.equal(t.fromMeta(meta, 'cpp'), text.replace('f(2', 'f(7'));
    const values = t.fromMeta(meta, 'cpp', { cppMacros: 'visitor' });
    assert.ok(values.includes('visit(1, f(7, 3));\n  visit(4, 5);'));
  });
  it('keeps header guards, comments and includes outside the conversion', () => {
    assert.equal(cpp(guarded), guarded);
    const tree = t.toMeta(guarded, 'c');
    assert.deepEqual(
      tree.definitions.map(({ kind }) => kind),
      [
        'CHeaderComment',
        'CGuardStart',
        'CHeaderInclude',
        'CDefine',
        'CGuardEnd',
      ]
    );
    const output = t.fromMeta(tree, 'cpp', { cppMacros: 'values' });
    assert.ok(
      output.startsWith(guarded.slice(0, guarded.indexOf('#define PRIMES(')))
    );
    assert.match(
      output,
      /#include <array>\n#include <tuple>\ninline constexpr auto PRIMES/u
    );
    assert.ok(output.endsWith('#endif /* PRIMES_H */\n'));
    assert.equal(
      cpp('#pragma once\n#include "data.h"\n#define SIZE 4', 'inline'),
      '#pragma once\n#include "data.h"\ninline constexpr auto SIZE = (4);\n'
    );
    for (const input of [
      guarded.replace('#define PRIMES_H', '#define OTHER'),
      guarded.slice(0, guarded.indexOf('#endif')),
      guarded.replace('#endif', '#else\n#endif'),
      guarded.replace('#ifndef', '#if'),
    ]) {
      assert.throws(() => cpp(input, 'values'));
    }
  });
});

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
      '#define T(X) X(/* no argument */)',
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
      ...[
        '#define FAST\n#define WIDE',
        '#define FAST',
        '#define SLOW 1',
        '',
      ].map(
        (flags, i) =>
          `${flags}\n${cpp(conditional.replaceAll('ROWS', `ROWS${i}`), 'values')}static_assert(std::get<0>(ROWS${i}[0]) == ${[1, 3, 4, 5][i]});\n#undef FAST\n#undef WIDE\n#undef SLOW`
      ),
      cpp(guarded, 'values').repeat(2),
      'static_assert(std::get<0>(PRIMES[1]) == 3);',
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
