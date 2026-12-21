import assert from 'node:assert/strict';
import { describe, expect, it } from 'test-anywhere';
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
