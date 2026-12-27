import assert from 'node:assert/strict';
import { matlabSource } from '../../examples/rosetta/priority/recipe-matlab.mjs';

const one = ['number', '1'];
const three = ['number', '3'];
const name = ['name', 'var0'];
const variable = ['name', 'var1'];
const text = ['text', "isn't"];
const array = ['array', { elements: ['items', [text]] }];
const fill = ['new-array', { fill: text, length: three }];

assert.equal(
  matlabSource([
    [0, 'declare', { name, value: array }],
    [0, 'set-element', { name, index: one, value: text }],
    [0, 'array-append', { array: name, value: text }],
    [0, 'assign', { name, value: fill }],
    [0, 'print-line', { value: ['element', { array: name, index: one }] }],
    [0, 'print', { value: ['text', '20%\n'] }],
  ]),
  String.raw`1;
var0 = {'isn''t'};
var0{1 + 1} = 'isn''t';
var0{numel(var0) + 1} = 'isn''t';
var0 = repmat({'isn''t'}, 1, 3);
fprintf('%s\n', var0{1 + 1});
fprintf('%s', sprintf('20%%\n'));
`
);

function loop(step) {
  return matlabSource([
    [
      0,
      'declare',
      { name, value: ['new-array', { fill: one, length: three }] },
    ],
    [0, 'for-stepped', { variable, start: three, end: one, step }],
    [1, 'set-element', { name, index: one, value: variable }],
  ]);
}
assert.match(
  loop(['number', '-1']),
  /for var1 = 3:-1:2\n {2}var0\(1 \+ 1\) = var1;\nend/u
);
assert.match(
  loop(['element', { array: name, index: one }]),
  /stride1 = var0\(1 \+ 1\);\nvar1 = first1;\nwhile /u
);
assert.throws(() => loop(['number', '0']), /Zero MATLAB stride/u);
assert.throws(
  () => matlabSource([[0, 'print', { value: ['unknown', {}] }]]),
  /Unsupported MATLAB expression/u
);
