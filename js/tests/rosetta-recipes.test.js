import assert from 'node:assert/strict';
import { describe, expect, it } from 'test-anywhere';
import { juliaSource } from '../../examples/rosetta/priority/julia.mjs';
import { pairedFlags } from '../../examples/rosetta/priority/paired-flags.mjs';
import { perlSource } from '../../examples/rosetta/priority/perl.mjs';
import { phpSource } from '../../examples/rosetta/priority/php.mjs';
import { rSource } from '../../examples/rosetta/priority/r.mjs';
import { rubySource } from '../../examples/rosetta/priority/ruby.mjs';

const name = ['name', 'total'];
const zero = ['number', '0'];
const print = (value) => [0, 'print-line', { value }];

describe('Ruby priority inputs', () => {
  it('distinguishes interpolation from literal Ruby syntax and appends exactly one newline', () => {
    const text = ['text', '#{total} #@name #$HOME\n'];
    expect(rubySource([print(['join', { left: text, right: name }])])).toBe(
      'print("\\#{total} \\#@name \\#$HOME\\n#{total}", "\\n")\n'
    );
  });

  it('retains the difference between method references and zero-argument lambdas', () => {
    const run = (target) => print(['invoke-without-arguments', { target }]);
    expect(
      rubySource([
        run(['function-reference', { name }]),
        run(['lambda-without-parameters', { body: zero }]),
      ])
    ).toBe(
      'print(method(:total).call(), "\\n")\nprint(->() { 0 }.call(), "\\n")\n'
    );
  });

  it('snapshots the limit and signed stride of dynamic ranges before the loop', () => {
    const code = rubySource([
      [
        0,
        'for-stepped',
        { variable: ['name', 'i'], start: zero, end: name, step: name },
      ],
      [1, 'assign', { name, value: zero }],
    ]);
    assert.ok(code.includes('limit0 = total\nstride0 = total\nwhile '));
    assert.ok(
      code.includes(
        '(stride0 > 0 && i < limit0) || (stride0 < 0 && i > limit0)'
      )
    );
    assert.ok(code.endsWith('  total = 0\n  i = i + stride0\nend\n'));
  });
});

describe('PHP priority inputs', () => {
  const one = ['number', '1'];
  const two = ['number', '2'];

  it('distinguishes array and division syntax and keeps dollar signs literal', () => {
    const rows = [
      [
        0,
        'declare',
        { name, value: ['array', { elements: ['items', [one]] }] },
      ],
      [
        0,
        'array-append',
        { array: name, value: ['integer-divide', { left: one, right: two }] },
      ],
      print(['text', '$total']),
    ];
    const modern = phpSource(rows, 'php');
    const legacy = phpSource(rows, 'php@5');
    assert.ok(modern.includes('$total = [1];\n$total[] = intdiv(1, 2);'));
    assert.ok(legacy.includes('$total = array(1);\n$total[] = (int) (1 / 2);'));
    for (const code of [modern, legacy]) {
      assert.ok(code.endsWith('echo "\\$total", "\\n";\n'));
    }
  });

  it('captures outer variables and uses the legacy callback spelling', () => {
    const closure = ['lambda-without-parameters', { body: name }];
    const rows = [print(['invoke-without-arguments', { target: closure }])];
    expect(phpSource(rows, 'php@5')).toContain(
      'call_user_func(function () use ($total) { return $total; })'
    );
    expect(phpSource(rows, 'php')).toContain(
      '(function () use ($total) { return $total; })()'
    );
    expect(
      phpSource([print(['list-directory', { path: ['text', '.'] }])], 'php')
    ).toContain('utListDirectory(".")');
  });

  it('pairs fixed flags only when every store sets one and the buffer stays local', () => {
    const length = ['add', { left: ['name', 'limit'], right: one }];
    const buffer = [
      1,
      'declare',
      { name, value: ['new-array', { length, fill: zero }] },
    ];
    const mark = (index, value) => [1, 'set-element', { name, index, value }];
    const rows = [buffer, mark(zero, one), mark(one, one), mark(one, one)];
    const packed = pairedFlags(rows);
    expect(packed.length).toBe(7);
    expect(packed.filter(([, key]) => key === 'if').length).toBe(3);
    for (const extra of [
      print(name),
      print(['length', { array: name }]),
      mark(zero, two),
      mark(['call-without-arguments', { callee: ['name', 'next'] }], one),
    ]) {
      const unsafe = [...rows, extra];
      expect(pairedFlags(unsafe)).toBe(unsafe);
    }
    expect(rows[0][2].value[1].length).toEqual(length);
  });
});

describe('Perl priority inputs', () => {
  it('escapes both sigils and selects UTF-8 for Unicode programs', () => {
    const code = perlSource([print(['text', 'Δ $total @items'])]);
    assert.ok(
      code.includes('use utf8;\nuse open qw(:std :encoding(UTF-8));\n')
    );
    assert.ok(code.endsWith('print("Δ \\$total \\@items" . "\\n");\n'));
  });

  it('unpacks parameters and distinguishes false from numeric zero', () => {
    const code = perlSource([
      [
        0,
        'function',
        { name: ['name', 'check'], parameters: ['params', [name]] },
      ],
      [1, 'return-value', { value: ['bool', false] }],
      print(zero),
    ]);
    assert.ok(
      code.endsWith(
        'sub check {\n  my ($total) = @_;\n  return !(!0);\n}\nprint(0 . "\\n");\n'
      )
    );
  });

  it('compares scalar text independently of numeric equality', () => {
    const equal = (left, right) => ['equal', { left, right }];
    const code = perlSource([
      print(equal(['text', '1'], ['text', '01'])),
      print(equal(zero, zero)),
    ]);
    assert.ok(code.includes('ut_scalar_compare("1", "01") == 0'));
    assert.ok(code.includes('(0 == 0)'));
  });
});

describe('R priority inputs', () => {
  it('distinguishes real literals from integers requiring exact decimal output', () => {
    const code = rSource([
      print(['number', '-2.5']),
      print(['number', '10000000']),
    ]);
    assert.ok(
      code.endsWith(
        'cat(-2.5, "\\n", sep = "")\ncat(ut_integer_text(10000000), "\\n", sep = "")\n'
      )
    );
  });

  it('compares and writes text containing NUL through the byte-aware library', () => {
    const rows = [
      [0, 'declare', { name, value: ['read-character', {}] }],
      [
        0,
        'if',
        { condition: ['not-equal', { left: name, right: ['text', ''] }] },
      ],
      [1, 'print-line', { value: name }],
    ];
    const code = rSource(rows);
    expect(code).toContain('ut_input_codes(left)');
    expect(code).toContain('print_line(total)');
    assert.ok(!code.includes('enc2utf8(left)'));
  });

  it('extracts one value from byte-aware text lists', () => {
    const code = rSource([
      [
        0,
        'declare',
        { name, value: ['read-file-lines', { path: ['text', 'list.txt'] }] },
      ],
      print(['element', { array: name, index: zero }]),
    ]);
    expect(code).toContain('print_line(total[[0 + 1]])');
  });

  it('evaluates range controls before testing an empty interval', () => {
    const rows = [
      [
        0,
        'for-stepped',
        { variable: name, start: zero, end: zero, step: ['number', '-1'] },
      ],
      [1, 'print-line', { value: name }],
    ];
    const code = rSource(rows);
    expect(code).toContain(
      'limit0 <- 0\nstride0 <- -1\nwhile (total > limit0) {'
    );
    expect(code).toContain('total <- total + stride0');
  });
});

describe('Ruby and Julia stepped loops', () => {
  it('updates the dynamic counter on continue only for the nearest loop', () => {
    const rows = [
      [
        0,
        'for-stepped',
        { variable: ['name', 'i'], start: zero, end: name, step: name },
      ],
      [1, 'while', { condition: ['bool', false] }],
      [2, 'continue-loop', {}],
      [1, 'if', { condition: ['bool', true] }],
      [2, 'continue-loop', {}],
    ];
    for (const [write, jump] of [
      [rubySource, 'next'],
      [juliaSource, 'continue'],
    ]) {
      const code = write(rows);
      const indentedJump = (write === juliaSource ? '      ' : '    ') + jump;
      expect(code.match(/i = i \+ stride0/gu)?.length).toBe(2);
      expect(code).toContain(`while false\n${indentedJump}`);
      expect(code).toContain(`i = i + stride0\n${indentedJump}`);
    }
  });
});

describe('Julia priority inputs', () => {
  it('distinguishes interpolation from literal dollar signs', () => {
    const text = ['text', '$5 $(qty) '];
    const code = juliaSource([print(['join', { left: text, right: name }])]);
    expect(code).toContain('println("\\$5 \\$(qty) $(total)")');
  });

  it('uses one-based vector indexing and inclusive signed stops', () => {
    const i = ['name', 'i'];
    const code = juliaSource([
      [
        0,
        'for-stepped',
        {
          variable: i,
          start: ['number', '7'],
          end: ['number', '-1'],
          step: ['number', '-2'],
        },
      ],
      [1, 'set-element', { name, index: i, value: zero }],
    ]);
    expect(code).toContain('for i in 7:-2:0\n    total[i + 1] = 0\n  end');
  });

  it('evaluates a variable stride and stop once within main', () => {
    const code = juliaSource([
      [
        0,
        'for-stepped',
        { variable: ['name', 'i'], start: zero, end: name, step: name },
      ],
      [1, 'assign', { name, value: zero }],
    ]);
    expect(code).toContain(
      'function main()\n  i = 0\n  limit0 = total\n  stride0 = total\n  while '
    );
    expect(code).toContain(
      '    total = 0\n    i = i + stride0\n  end\nend\nmain()'
    );
  });
});
