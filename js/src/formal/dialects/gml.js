// GameMaker Language: a script with JavaScript's statements and functions,
// whose output is show_debug_message and whose template strings are
// $"text {value}". Arrays are spelled in array-spellings.js.

import { block, name, node, number, text } from '../../meta/tree.js';
import { inheritOrigin } from '../../translation/source-origins.js';
import { lowerBufferedGmlLines } from '../gml-output.js';

const stdout = '/dev/stdout';
const open = 'file_text_open_append';
const write = 'file_text_write_string';
const lineEnd = 'file_text_writeln';
const close = 'file_text_close';
const isLayout = ({ kind }) => kind === 'Comment' || kind === 'Blank';
const isText = (value) =>
  value?.kind === 'Text' && !/[\0\uD800-\uDFFF]/u.test(value.value);
const isName = (value, binding) =>
  value?.kind === 'Name' && value.name === binding;
const call = (callee, ...args) => node('Call', { callee, arguments: args });
const evaluate = (callee, ...args) =>
  node('Evaluate', { expression: call(callee, ...args) });

function isCall(value, callee, arity) {
  return (
    value?.kind === 'Call' &&
    value.callee === callee &&
    value.arguments.length === arity
  );
}

function usesHandle(statement, callee, binding, arity = 1) {
  return (
    statement?.kind === 'Evaluate' &&
    isCall(statement.expression, callee, arity) &&
    isName(statement.expression.arguments[0], binding)
  );
}

function opensStdout(handle) {
  return (
    handle?.kind === 'Declaration' &&
    handle.mutable &&
    isCall(handle.value, open, 1) &&
    handle.value.arguments[0].kind === 'Text' &&
    handle.value.arguments[0].value === stdout
  );
}

function guardsHandle(guard, binding) {
  const condition = guard?.condition;
  return (
    guard?.kind === 'If' &&
    !guard.otherwise &&
    condition?.kind === 'Binary' &&
    condition.operator === 'greaterOrEqual' &&
    isName(condition.left, binding) &&
    condition.right.kind === 'Number' &&
    condition.right.value === 0
  );
}

// Recognize closed writes to the inherited stdout of the headless runner.
function stdoutWrites(items) {
  const [handle, guard, extra] = items.filter((item) => !isLayout(item));
  if (extra || !opensStdout(handle) || !guardsHandle(guard, handle.name)) {
    return items;
  }
  const binding = handle.name;
  const body = guard.then.statements;
  const last = body.findLastIndex((item) => !isLayout(item));
  if (!usesHandle(body[last], close, binding)) {
    return items;
  }
  const output = [];
  for (let index = 0; index < body.length; index += 1) {
    const item = body[index];
    if (isLayout(item)) {
      output.push(item);
    } else if (index !== last) {
      const value = item.expression?.arguments?.[1];
      if (!usesHandle(item, write, binding, 2) || !isText(value)) {
        return items;
      }
      const newline = usesHandle(body[index + 1], lineEnd, binding);
      output.push(inheritOrigin(node('Print', { value, newline }), item));
      index += Number(newline);
    }
  }
  return items.flatMap((item) =>
    item === handle ? [] : item === guard ? output : [item]
  );
}

function lowerStdoutWrites(program) {
  const { main } = program;
  if (
    program.functions.length ||
    program.definitions?.length ||
    program.imports?.length ||
    !main.statements.some((item) => item.kind === 'Print' && !item.newline) ||
    !main.statements.every(
      (item) => isLayout(item) || (item.kind === 'Print' && isText(item.value))
    )
  ) {
    return program;
  }
  const handle = 'utOutput';
  const actions = main.statements.flatMap((item) => {
    if (isLayout(item)) {
      return [item];
    }
    const emit = inheritOrigin(evaluate(write, name(handle), item.value), item);
    return item.newline ? [emit, evaluate(lineEnd, name(handle))] : [emit];
  });
  return {
    ...program,
    main: {
      ...main,
      statements: [
        node('Declaration', {
          name: handle,
          value: call(open, text(stdout)),
          mutable: true,
        }),
        node('If', {
          condition: node('Binary', {
            operator: 'greaterOrEqual',
            left: name(handle),
            right: number(0),
          }),
          then: block([...actions, evaluate(close, name(handle))]),
        }),
      ],
    },
  };
}

const parser = (Base) =>
  class GameMakerParser extends Base {
    program() {
      const program = super.program();
      return { ...program, items: stdoutWrites(program.items) };
    }
  };

const emitter = (Base) =>
  class GameMakerEmitter extends Base {
    program(program) {
      const output = lowerStdoutWrites(program);
      return super.program(
        output === program ? lowerBufferedGmlLines(program) : output
      );
    }

    countingLoop({ variable, start, end, body, step }) {
      if (step) {
        throw new Error('GameMaker counting loops require a unit step');
      }
      const initial = this.expression(start);
      const limit = this.expression(end, 5);
      this.openBlock(
        `for (var ${variable} = ${initial}; ${variable} < ${limit}; ${variable}++)`
      );
      this.body(body);
      this.closeBlock();
    }

    quote(value) {
      if (!value.includes('\0')) {
        return super.quote(value);
      }
      return `(${value
        .split('\0')
        .map((part) => super.quote(part))
        .join(' + chr(0) + ')})`;
    }

    // show_debug_message ends every line it writes.
    print({ value, newline }) {
      if (!newline) {
        throw new Error(
          `${this.syntax.label} writes whole lines only (show_debug_message)`
        );
      }
      return this.ownSpelling(
        'print.line',
        `show_debug_message(${this.expression(value)});`
      );
    }

    // Join text with literal braces or NUL explicitly.
    interpolation(parts) {
      const needsConcatenation = parts.some(
        (part) =>
          part.kind === 'Text' &&
          (/[{}]/.test(part.value) || part.value.includes('\0'))
      );
      return needsConcatenation
        ? this.concatenation(parts)
        : this.embedded(parts, { prefix: '$', open: '{', close: '}' });
    }
  };

export const gml = { emitter, parser };
