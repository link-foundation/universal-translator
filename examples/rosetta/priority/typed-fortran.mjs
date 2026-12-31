// Independent Fortran spelling of the controlled Python fixtures.
import realPrinting from '../../../data/runtime/real-printing.json' with { type: 'json' };
import textBuilding from '../../../data/runtime/text-building.json' with { type: 'json' };
import { operation } from './recipe-operations.mjs';

import { nameTemporaries, scanBindings } from './typed-cpp.mjs';
import { BindingConflict, functions } from './typed-inference.mjs';
import { encodeLiteral, scopedRows } from './recipe-signatures.mjs';

function arithmetic([kind, data]) {
  return (
    kind === 'number' ||
    kind === 'name' ||
    (['add', 'subtract', 'multiply'].includes(kind) &&
      arithmetic(data.left) &&
      arithmetic(data.right))
  );
}

// Only separate a draw when it is evaluated exactly once on entry to the
// statement. Do not cross another call, a short-circuit guard or a loop test.
function separateDraw(term, bind) {
  const [kind, a] = term;
  if (kind === 'call' && a.callee[1] === 'random-below') {
    return bind(term);
  }
  if (kind === 'element' && a.array[0] === 'name') {
    return [kind, { ...a, index: separateDraw(a.index, bind) }];
  }
  if (['add', 'multiply', 'subtract', 'equal', 'not-equal'].includes(kind)) {
    if (arithmetic(a.left)) {
      return [kind, { ...a, right: separateDraw(a.right, bind) }];
    }
    if (arithmetic(a.right)) {
      return [kind, { ...a, left: separateDraw(a.left, bind) }];
    }
  }
  return term;
}

export function separateDraws(rows) {
  const { names } = scanBindings(rows, functions);
  let index = 0;
  return rows.flatMap(([depth, key, a]) => {
    const field = key === 'if' ? 'condition' : 'value';
    const term = a[field];
    if (
      !term ||
      (key === 'set-element' && !arithmetic(a.index)) ||
      (term[0] === 'call' && key !== 'set-element' && key !== 'if')
    ) {
      return [[depth, key, a]];
    }
    const before = [];
    const value = separateDraw(term, (draw) => {
      while (names.has(`pos${index}`)) {
        index++;
      }
      const name = ['name', `pos${index++}`];
      before.push([depth, 'declare', { name, value: draw }]);
      return name;
    });
    return [...before, [depth, key, { ...a, [field]: value }]];
  });
}

export function fortranBindings(rows, render) {
  // A procedure can write to an array argument. A literal constructor
  // is not a definable actual argument in Fortran.
  const { statements } = nameTemporaries(
    separateDraws(rows),
    functions,
    (kind) => kind === 'array',
    arithmetic
  );
  const literals = new Map();
  try {
    return render(statements, literals);
  } catch (error) {
    if (!(error instanceof BindingConflict)) {
      throw error;
    }
    // Preserve the reviewed spelling unless unrelated procedure locals
    // collide or a literal identifier needs a case-sensitive encoding.
    const scoped = scopedRows(statements, (name, literal) =>
      literals.set(name, encodeLiteral(literal))
    );
    return render(scoped, literals);
  }
}

const operators = { and: '.and.', or: '.or.', 'not-equal': '/=', equal: '==' };
const controls = new Map([
  ['\r', 'c_carriage_return'],
  ['\t', 'c_horizontal_tab'],
  ['\0', 'c_null_char'],
]);
const types = {
  int: 'integer(8)',
  double: 'real(8)',
  boolean: 'logical',
  String: 'character(len=:), allocatable',
};

function quoted(text, helpers) {
  const parts = text
    .split(/([\t\r\n\0])/u)
    .filter(Boolean)
    .map((part) => {
      if (part === '\n') {
        return "new_line('a')";
      }
      if (!controls.has(part)) {
        return part
          .match(/.{1,24}/gsu)
          .map((piece) => `'${piece.replaceAll("'", "''")}'`)
          .join(' // ');
      }
      const id = `ut_${controls.get(part)}`;
      helpers.set(
        id,
        `use, intrinsic :: iso_c_binding, only: ${id} => ${controls.get(part)}`
      );
      return id;
    });
  return parts.length > 1 ? `(${parts.join(' // ')})` : (parts[0] ?? "''");
}

function formatted(term, value, type, helpers) {
  const t = type(term);
  if (t === 'String') {
    return value(term);
  }
  const real = t === 'double';
  const name = real ? 'real_text' : 'ut_text';
  helpers.set(
    name,
    (real ? realPrinting : textBuilding).fortran.replaceAll('$TEXT$', name)
  );
  return `${name}(${value(term)})`;
}

export function fortranExpression(term, value, type, helpers) {
  const [key, a] = term;
  switch (key) {
    case 'number':
      return type(term) === 'int'
        ? `${a}_8`
        : Number(a).toExponential().replace('e', 'd');
    case 'bool':
      return `.${a}.`;
    case 'text':
      return quoted(a, helpers);
    case 'not':
      return `(.not. ${value(a.operand)})`;
    case 'remainder':
      return `mod(${value(a.left)}, ${value(a.right)})`;
    case 'length':
      return `size(${value(a.array)}, kind=8)`;
    case 'new-array':
      if (type(term) === 'String[]') {
        return `spread(ut_key(${value(a.fill)}), 1, ${value(a.length)})`;
      }
      return `spread(${value(a.fill)}, 1, ${value(a.length)})`;
    case 'array': {
      const element = (t) =>
        type(t) === 'String' ? `ut_key(${value(t)})` : value(t);
      return `[${a.elements[1].map(element).join(', ')}]`;
    }
    case 'element': {
      const item = `${value(a.array)}(${value(a.index)} + 1)`;
      return type(term) === 'String' ? `ut_map_key_text(${item})` : item;
    }
    case 'format-text':
      return formatted(a.value, value, type, helpers);
  }
  return binary(term, value, type, helpers);
}

function binary(term, value, type, helpers) {
  const [key, a] = term;
  if (key === 'join' || (key === 'add' && type(term) === 'String')) {
    const text = (t) => formatted(t, value, type, helpers);
    return `(${text(a.left)} // ${text(a.right)})`;
  }
  if (Object.hasOwn(operators, key)) {
    const op = operators[key];
    let left = value(a.left),
      right = value(a.right);
    if (type(a.left) === 'String') {
      left = `${operation('scalar-compare', 'fortran', helpers, '!')}(${
        left
      }, ${right})`;
      right = '0';
    }
    return `(${left} ${op} ${right})`;
  }
}

function declared(type, parameter = false) {
  if (type === 'String' && parameter) {
    return 'character(len=*), intent(in)';
  }
  if (!type.endsWith('[]')) {
    return types[type] + (parameter ? ', value' : '');
  }
  const base = type === 'String[]' ? 'type(ut_key)' : types[type.slice(0, -2)];
  return `${base + (parameter ? '' : ', allocatable')}, dimension(:)`;
}

function block(rows, { value, types: type, helpers }, result) {
  const locals = new Map();
  const lines = [];
  const end = [];
  function line(text) {
    lines.push('  '.repeat(1 + end.length) + text);
  }
  function close(depth) {
    while (end.length > depth) {
      line(end.pop());
    }
  }
  // Fortran permits eager evaluation of both operands even if the left
  // operand already determined the result (e.g. a subscript guard).
  function guard(term) {
    const [key, a] = term;
    if (key !== 'and' && key !== 'or') {
      return value(term);
    }
    const flag = `test${locals.size}`;
    locals.set(flag, 'logical');
    line(`${flag} = ${guard(a.left)}`);
    line(`if (${key === 'or' ? '.not. ' : ''}${flag}) then`);
    end.push('end if');
    line(`${flag} = ${guard(a.right)}`);
    line(end.pop());
    return flag;
  }
  function append(a) {
    const array = value(a.array);
    let item = value(a.value);
    if (a.value[0] === 'call') {
      const tmp = `item${locals.size}`;
      locals.set(tmp, declared(type(a.value)));
      line(`${tmp} = ${item}`);
      item = tmp;
    }
    if (type(a.array) === 'String[]') {
      return `call ut_append_text(${array}, ${item})`;
    }
    return `${array} = [integer(8) :: ${array}, ${item}]`;
  }

  function store(a) {
    const target = `${value(a.name)}(${value(a.index)} + 1)`;
    const item = value(a.value);
    if (type(a.name) !== 'String[]') {
      return `${target} = ${item}`;
    }
    // gfortran can capture a deferred-length function result from the
    // wrong scope inside the structure constructor. Evaluate it once.
    if (a.value[0] === 'call') {
      const tmp = `word${locals.size}`;
      locals.set(tmp, declared('String'));
      line(`${tmp} = ${item}`);
      return `${target} = ut_key(${tmp})`;
    }
    return `${target} = ut_key(${item})`;
  }

  function simple(key, a) {
    switch (key) {
      case 'declare':
      case 'assign':
        return `${value(a.name)} = ${guard(a.value)}`;
      case 'array-append':
        return append(a);
      case 'set-element':
        return store(a);
      case 'return-value':
        return `${result} = ${value(a.value)}`;
      case 'evaluate':
        return `call ${value(a.expression)}`;
      case 'break-loop':
        return 'exit';
      case 'print':
      case 'print-line': {
        let item =
          type(a.value) === 'double'
            ? formatted(a.value, value, type, helpers)
            : value(a.value);
        if (a.value[0].startsWith('call')) {
          const tmp = `output${locals.size}`;
          locals.set(
            tmp,
            declared(type(a.value) === 'double' ? 'String' : type(a.value))
          );
          line(`${tmp} = ${item}`);
          item = tmp;
        }
        const mode =
          key === 'print'
            ? "write (*, '(*(g0))', advance='no') "
            : "print '(*(g0))', ";
        return mode + item;
      }
      default:
        throw new Error(`Unsupported Fortran statement ${key}`);
    }
  }
  for (const [depth, key, a] of rows) {
    close(key === 'else' ? depth + 1 : depth);
    if (key === 'declare') {
      locals.set(value(a.name), declared(type(a.name)));
    }
    if (key === 'while' || key === 'if') {
      if (key === 'while' && ['and', 'or'].includes(a.condition[0])) {
        line('do while (.true.)');
        end.push('end do');
        line(`if (.not. ${guard(a.condition)}) exit`);
        continue;
      }
      const condition = `(${guard(a.condition)})`;
      line(key === 'while' ? `do while ${condition}` : `if ${condition} then`);
      end.push(key === 'while' ? 'end do' : 'end if');
    } else if (key === 'else') {
      end.pop();
      line('else');
      end.push('end if');
    } else {
      line(simple(key, a));
      if (key === 'return-value') {
        line('return');
      }
    }
  }
  close(0);
  return [...locals].map(([name, t]) => `  ${t} :: ${name}`).concat(lines);
}

// Only split between tokens, including when the text contains spaces.
const utf8 = new globalThis.TextEncoder();
function wrap(line) {
  if (utf8.encode(line).length <= 132) {
    return [line];
  }
  const lines = [];
  let quoted = false,
    current = '',
    part = '';
  for (const ch of `${line} `) {
    if (ch === "'") {
      quoted = !quoted;
    }
    part += ch;
    if (!quoted && ch === ' ') {
      if (utf8.encode(current + part).length > 128) {
        lines.push(`${current}&`);
        current = '  & ';
      }
      current += part;
      part = '';
    }
  }
  lines.push(current.trimEnd());
  return lines;
}

export function fortranProgram(rows, context) {
  const { value, types: type, helpers } = context;
  const methods = [];
  let i = 0;
  while (rows[i]?.[1].startsWith('function')) {
    const { name, parameters } = rows[i++][2];
    const args = parameters?.[1] ?? [];
    const result = `${value(name)}_result`;
    const body = [];
    while (rows[i]?.[0] > 0) {
      const [depth, k, a] = rows[i++];
      body.push([depth - 1, k, a]);
    }
    const returnsValue = body.some(([, k]) => k === 'return-value');
    const kind = returnsValue ? 'function' : 'subroutine';
    const suffix = returnsValue ? ` result(${result})` : '';
    methods.push(
      `recursive ${kind} ${value(name)}(${args.map(value).join(', ')})${suffix}`,
      ...args.map((p) => `  ${declared(type(p), true)} :: ${value(p)}`),
      ...(returnsValue ? [`  ${declared(type(name))} :: ${result}`] : []),
      ...block(body, context, result),
      `end ${kind} ${value(name)}`
    );
  }
  const main = block(rows.slice(i), context);
  const imports = ['use common_library'];
  for (const text of helpers.values()) {
    if (text.startsWith('use,')) {
      imports.push(text);
    } else {
      methods.push('', ...text.split('\n'));
    }
  }
  return [
    'program main',
    ...imports,
    'implicit none',
    ...main,
    ...(methods.length ? ['contains', ...methods] : []),
    'end program main',
    '',
  ]
    .flatMap(wrap)
    .join('\n');
}
