// GameMaker Language: a script with JavaScript's statements and functions,
// whose output is show_debug_message and whose template strings are
// $"text {value}". Arrays are spelled in array-spellings.js.

import { block, name, node, number, text } from '../../meta/tree.js';
import { inheritOrigin } from '../../translation/source-origins.js';
import { integerFragment } from '../runtime-operations.js';
import { lowerBufferedGmlLines } from '../gml-output.js';

const stdout = '/dev/stdout';
const stderr = '/dev/stderr';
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

// Plain OpenGML strings use the GML 1.4 lexer, which reads backslashes literally.
function quoteNativeText(value) {
  if (!value.includes('"')) {
    return `"${value}"`;
  }
  if (!value.includes("'")) {
    return `'${value}'`;
  }
  return `(${value
    .split('"')
    .map((part) => `"${part}"`)
    .join(` + '"' + `)})`;
}

function consoleLiteral(value) {
  if (isText(value)) {
    return value;
  }
  const pending = [value];
  const fragments = [];
  while (pending.length) {
    const part = pending.pop();
    if (isText(part)) {
      fragments.push(part.value);
    } else if (part?.kind === 'Binary' && part.operator === 'add') {
      pending.push(part.right, part.left);
    } else {
      return undefined;
    }
  }
  return text(fragments.join(''));
}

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

function consoleKind(handle) {
  if (
    handle?.kind === 'Declaration' &&
    handle.mutable &&
    isCall(handle.value, open, 1) &&
    handle.value.arguments[0].kind === 'Text'
  ) {
    const path = handle.value.arguments[0].value;
    if (path === stdout) {
      return 'Print';
    }
    if (path === stderr) {
      return 'PrintError';
    }
  }
  return undefined;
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

// Recognize closed writes to an inherited stream of the headless runner.
function readConsolePair(handle, guard) {
  const kind = consoleKind(handle);
  if (!kind || !guardsHandle(guard, handle.name)) {
    return undefined;
  }
  const binding = handle.name;
  const body = guard.then.statements;
  const last = body.findLastIndex((item) => !isLayout(item));
  if (!usesHandle(body[last], close, binding)) {
    return undefined;
  }
  const output = [];
  for (let index = 0; index < body.length; index += 1) {
    const item = body[index];
    if (isLayout(item)) {
      output.push(item);
    } else if (index !== last) {
      const value = consoleLiteral(item.expression?.arguments?.[1]);
      if (!usesHandle(item, write, binding, 2) || !value) {
        return undefined;
      }
      const newline = usesHandle(body[index + 1], lineEnd, binding);
      output.push(inheritOrigin(node(kind, { value, newline }), item));
      index += Number(newline);
    }
  }
  return output;
}

function consoleWrites(items) {
  const executable = items.filter((item) => !isLayout(item));
  const replacements = new Map();
  for (let index = 0; index < executable.length; index += 2) {
    const [handle, guard] = [executable[index], executable[index + 1]];
    const output = readConsolePair(handle, guard);
    if (!output) {
      return items;
    }
    replacements.set(handle, []);
    replacements.set(guard, output);
  }
  return items.flatMap((item) => replacements.get(item) ?? [item]);
}

function writeConsolePair({ kind, items }, index) {
  const handle = index === 0 ? 'utOutput' : `utOutput${index}`;
  const destination = kind === 'PrintError' ? stderr : stdout;
  const actions = items.flatMap((item) => {
    if (isLayout(item)) {
      return [item];
    }
    const emit = inheritOrigin(evaluate(write, name(handle), item.value), item);
    return item.newline ? [emit, evaluate(lineEnd, name(handle))] : [emit];
  });
  return [
    node('Declaration', {
      name: handle,
      value: call(open, text(destination)),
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
  ];
}

const isConsoleWrite = (item) =>
  (item.kind === 'Print' || item.kind === 'PrintError') && isText(item.value);

function lowerConsoleWrites(program) {
  const { main } = program;
  if (
    program.functions.length ||
    program.definitions?.length ||
    program.imports?.length ||
    !main.statements.some(
      (item) =>
        item.kind === 'PrintError' || (item.kind === 'Print' && !item.newline)
    ) ||
    !main.statements.every((item) => isLayout(item) || isConsoleWrite(item))
  ) {
    return program;
  }
  const groups = [];
  const leading = [];
  for (const item of main.statements) {
    const group = groups.at(-1);
    if (isLayout(item)) {
      (group?.items ?? leading).push(item);
    } else if (group?.kind === item.kind) {
      group.items.push(item);
    } else {
      groups.push({ kind: item.kind, items: [item] });
    }
  }
  return {
    ...program,
    main: {
      ...main,
      statements: [...leading, ...groups.flatMap(writeConsolePair)],
    },
  };
}

const parser = (Base) =>
  class GameMakerParser extends Base {
    program() {
      const program = super.program();
      return { ...program, items: consoleWrites(program.items) };
    }
  };

const emitter = (Base) =>
  class GameMakerEmitter extends Base {
    program(program) {
      const output = lowerConsoleWrites(program);
      return super.program(
        output === program ? lowerBufferedGmlLines(program) : output
      );
    }

    countingLoop({ variable, start, end, body, step }) {
      if (step) {
        throw new Error('GameMaker counting loops require a unit step');
      }
      // OpenGML's ++ narrows subsequent sums involving the index to i32.
      const initial = this.expression(start);
      const limit = this.expression(end, 5);
      this.openBlock(
        `for (var ${variable} = ${initial}; ${variable} < ${limit}; ${variable} += 1)`
      );
      this.body(body);
      this.closeBlock();
    }

    quote(value) {
      if (!value.includes('\0')) {
        return quoteNativeText(value);
      }
      return `(${value.split('\0').map(quoteNativeText).join(' + chr(0) + ')})`;
    }

    // show_debug_message ends every line it writes.
    print({ value, newline }) {
      if (!newline) {
        const output = this.runtimeOperations.get('PrintInteger');
        // The integer helper writes string(value) through a file handle.
        // Keep literal separators on the same stream between integers.
        if (output && (integerFragment(value) || isText(value))) {
          return `${output}(${this.expression(value)});`;
        }
        throw new Error(
          `${this.syntax.label} writes whole lines only (show_debug_message)`
        );
      }
      return this.ownSpelling(
        'print.line',
        `show_debug_message(${this.printed(value)});`
      );
    }

    // OpenGML predates the template literal syntax accepted by the reader.
    interpolation(parts) {
      return this.concatenation(parts);
    }
  };

export const gml = { emitter, parser };
