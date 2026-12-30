// Each @slot is a numeric text operation in an otherwise integer program.
// Attach the same checked public library as other standalone examples.
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import { render } from '../../../experiments/issue-57-session/controlled-phrases.mjs';
import { naturalLanguage } from '../../../js/src/natural/catalog.js';

const operations = {
  RandomBelow: ['random-below', 'randomBelow', 'bounded random'],
  ReadFileBytes: ['read-file-bytes', 'readBytes', 'I/O'],
  WriteFileBytes: ['write-file-bytes', 'writeBytes', 'I/O'],
  ReadLine: ['read-line', 'readLine', 'I/O'],
  TextLength: ['scalar-length', 'scalarCount', 'Unicode scalar'],
  TextUtf8Length: ['utf8-length', 'byteCount', 'UTF-8'],
  TextItem: ['scalar-at', 'scalar', 'Unicode scalar'],
  TextCompare: ['scalar-compare', 'compareText', 'Unicode scalar'],
};
const native = (key) => `ut_${operations[key][0].replaceAll('-', '_')}`;
function helpers(id, keys) {
  const token = ['crystal', 'elixir'].includes(id) ? '#' : '//';
  return keys
    .map((key) => {
      const fn = native(key);
      const body = runtime[id][key] ?? runtime.rust[key];
      return `${token} Universal Translator ${operations[key][2]} operation: ${fn}\n${body.replaceAll('@NAME@', fn)}`;
    })
    .join('\n');
}
function languages(id) {
  if (id === 'agda') {
    return {
      literal: (s) => `(string ${JSON.stringify(s)})`,
      get: (key) => `(fetch v-${key})`,
      zero: '(integer (pos 0))',
      call: (key, ...args) => `(${operations[key][1]} ${args.join(' ')})`,
    };
  }
  if (id.endsWith('hebrew')) {
    const language = naturalLanguage(id);
    const { name, text, phrase } = render(language);
    return {
      literal: text,
      get: name,
      zero: '0',
      call: (key, ...args) =>
        phrase('call', {
          callee: name(operations[key][0]),
          arguments: args.join(`${language.listSeparator} `),
        }),
    };
  }
  return {
    literal: JSON.stringify,
    get: (key) => key,
    zero: '0',
    call: (key, ...args) => {
      if (id === 'rattle') {
        args = args.map((value, i) =>
          (key === 'TextItem' && i === 1) || value.startsWith('"')
            ? value
            : `&${value}`
        );
      }
      return `${native(key)}(${args.join(', ')})`;
    },
  };
}
function declarations(id, bindings) {
  if (id.endsWith('hebrew')) {
    const { line, name, phrase } = render(naturalLanguage(id));
    return bindings
      .map((key) =>
        line(0, 'declare', { name: name(key), value: phrase('read-line', {}) })
      )
      .join('\n');
  }
  const read =
    { blood: 'ut_read_line()?', kova: 'try ut_read_line(io)' }[id] ??
    'ut_read_line()';
  const prefix = ['kova', 'rattle', 'blood'].includes(id) ? 'let ' : '';
  return bindings
    .map((key) => `${prefix}${key} = ${read}${id === 'rattle' ? ';' : ''}`)
    .join('\n');
}
const indent = (block, width) =>
  block
    .split('\n')
    .map((s) => ' '.repeat(width) + s)
    .join('\n');
export function assemble(id, source, bindings, keys) {
  if (id === 'agda') {
    return source;
  }
  const prelude = declarations(id, bindings);
  const body = `${[prelude, source.trimEnd()].filter(Boolean).join('\n')}\n`;
  if (id.endsWith('hebrew')) {
    return body;
  }
  const library = helpers(id, keys);
  if (id === 'elixir') {
    return `defmodule Main do\n${indent(library, 2)}\n  def main() do\n${indent(body.trimEnd(), 4)}\n  end\nend\nMain.main()\n`;
  }
  if (id === 'crystal') {
    return `${library}\n${body}`;
  }
  const start = source.indexOf(id === 'blood' ? 'pub fn main' : 'fn main');
  const imports =
    source.slice(0, start) +
    (id === 'kova' && bindings.length ? 'import std::fs\n' : '') +
    (id === 'kova' && library.includes('utf8::') ? 'import std::utf8\n' : '');
  let main = source.slice(start);
  if (bindings.length) {
    if (id === 'blood') {
      main = main.replace(
        'std.sys.IoError }',
        'std.sys.IoError, std.Malformed }'
      );
    }
    const at =
      main.indexOf('\n', id === 'blood' ? main.indexOf('provide') : 0) + 1;
    main = `${
      main.slice(0, at) + indent(prelude, id === 'blood' ? 8 : 4)
    }\n${main.slice(at)}`;
  }
  return `${imports + library}\n${main}`;
}
function lengths(python) {
  const slots = {};
  const lines = [];
  const samples = [...python.matchAll(/^show_lengths\((".*")\)$/gmu)];
  if (samples.length !== 4) {
    throw new Error('Unexpected Unicode sample count');
  }
  for (const [, quoted] of samples) {
    for (const key of ['TextLength', 'TextUtf8Length']) {
      const slot = `sample${'abcdefgh'[lines.length / 2]}`;
      slots[slot] = ({ call, literal }) =>
        call(key, literal(JSON.parse(quoted)));
      lines.push(`result = @${slot}`, 'print(result)');
    }
  }
  return {
    bindings: [],
    slots,
    body: lines.join('\n'),
    keys: ['TextLength', 'TextUtf8Length'],
  };
}
const keys = ['ReadLine', 'TextLength', 'TextItem', 'TextCompare'];
function palindrome() {
  return {
    bindings: ['sample'],
    keys,
    slots: {
      size: ({ call, get }) => call('TextLength', get('sample')),
      pair: ({ call, get }) =>
        call(
          'TextCompare',
          ...['front', 'back'].map((key) =>
            call('TextItem', get('sample'), get(key))
          )
        ),
    },
    body: `front = 0
back = @size
failed = 0
while front < back:
    back = back - 1
    difference = @pair
    if difference != 0:
        failed = 1
    front = front + 1
if failed == 0:
    print("yes")
if failed != 0:
    print("no")`,
  };
}
function comparison() {
  const slots = {};
  function decimal(key, result) {
    slots[key] = ({ call, get }) => call('TextLength', get(key));
    slots[`${key}digit`] = ({ call, get, literal }) =>
      call(
        'TextCompare',
        call('TextItem', get(key), get('position')),
        call('TextItem', literal('0123456789'), get('digit'))
      );
    slots[`${key}sign`] = ({ call, get, literal, zero }) =>
      call('TextCompare', call('TextItem', get(key), zero), literal('-'));
    return `${result} = 0
position = 0
size = @${key}
while position < size:
    digit = 0
    while digit < 10:
        difference = @${key}digit
        if difference == 0:
            ${result} = ${result} * 10
            ${result} = ${result} + digit
        digit = digit + 1
    position = position + 1
sign = @${key}sign
if sign == 0:
    ${result} = 0 - ${result}`;
  }
  return {
    bindings: ['first', 'second'],
    slots,
    keys,
    body: `${decimal('first', 'left')}
${decimal('second', 'right')}
if left == right:
    print("equal")
if left > right:
    print("greater")
if left < right:
    print("less")`,
  };
}
export function textExamples(pageid, python, integerInputs) {
  const {
    body,
    slots,
    bindings,
    keys: required,
  } = { 832: lengths, 1541: palindrome, 469: comparison }[pageid](python);
  const inputs = integerInputs(body, {
    program(id, { names, statements }) {
      const functions = languages(id);
      return {
        bindings,
        names,
        statements: statements.map((item) => {
          if (!item.call) {
            return item;
          }
          const expression = slots[item.call](functions);
          return { ...item, expression, left: expression };
        }),
      };
    },
  });
  return Object.fromEntries(
    Object.entries(inputs).map(([id, s]) => [
      id,
      assemble(id, s, bindings, required),
    ])
  );
}
