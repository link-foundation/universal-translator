import { defaultFill } from './typed-arrays.mjs';
// Independent Visual Basic .NET fixtures from the typed Python recipes.
import { operation, symbols } from './recipe-operations.mjs';

const operators = {
  ...symbols,
  equal: '=',
  'not-equal': '<>',
  'integer-divide': '\\',
  remainder: 'Mod',
  and: 'AndAlso',
  or: 'OrElse',
  join: '+',
};

function typeName(type) {
  if (type.endsWith('[]')) {
    return `${typeName(type.slice(0, -2))}()`;
  }
  return {
    int: 'Long',
    String: 'String',
    double: 'Double',
    boolean: 'Boolean',
  }[type];
}

function expressions({ type, system, id, literal, helpers, allocate }) {
  function binary(key, a) {
    const left = value(a.left),
      right = value(a.right);
    const op = operators[key];
    if (key === 'join') {
      const text = (v, t) => (type(t) === 'String' ? v : `$"{${v}}"`);
      return `(${text(left, a.left)} + ${text(right, a.right)})`;
    }
    if (
      ['<', '>', '<=', '>=', '=', '<>'].includes(op) &&
      type(a.left) === 'String'
    ) {
      const compare = operation('scalar-compare', 'vb', helpers, "'");
      return `(${compare}(${left}, ${right}) ${op} 0)`;
    }
    return `(${left} ${op} ${right})`;
  }

  function value(term) {
    const [key, a] = term;
    if (Object.hasOwn(operators, key)) {
      return binary(key, a);
    }
    if (Object.hasOwn(system, key)) {
      const name = key.replace(/(^|-)([a-z])/gu, (_, sep, l) =>
        l.toUpperCase()
      );
      return `CommonLibrary.${name}(${Object.values(a).map(value).join(', ')})`;
    }
    switch (key) {
      case 'name':
        return id(term);
      case 'number':
        literal(key, a);
        return a;
      case 'bool':
        return a ? 'True' : 'False';
      case 'text':
        return a
          .split('\n')
          .map((line) => `"${line.replaceAll('"', '""')}"`)
          .join(' & vbLf & ');
      case 'negate':
        return `(-(${value(a.operand)}))`;
      case 'not':
        return `(Not (${value(a.operand)}))`;
      case 'format-text':
        return `$"{${value(a.value)}}"`;
      default:
        return arrayOrCall(key, a, term);
    }
  }

  function arrayOrCall(key, a, term) {
    switch (key) {
      case 'new-array':
        return allocate(term);
      case 'array':
        return `{${a.elements[1].map(value).join(', ')}}`;
      case 'element':
        return `${value(a.array)}(${value(a.index)})`;
      case 'length':
        return `${value(a.array)}.Length`;
      case 'call':
      case 'call-without-arguments': {
        const method = operation(a.callee[1], 'vb', helpers, "'");
        if (!/^\w+$/u.test(method)) {
          throw new Error('unsupported operation');
        }
        return `${method}(${(a.arguments?.[1] ?? []).map(value).join(', ')})`;
      }
      default:
        throw new Error(`Unsupported VB expression ${key}`);
    }
  }
  return value;
}

export function vbProgram(rows, context) {
  const helpers = new Map();
  // VB declares the inclusive last index. A length of zero therefore
  // needs upper bound -1, even when passed directly to a function.
  let temporary = 0;
  function allocate(term) {
    const name = `buffer${temporary++}`;
    write(arrayDeclaration(name, term));
    return name;
  }
  const value = expressions({ ...context, helpers, allocate });
  const binding = (p) => `${value(p)} As ${typeName(context.type(p))}`;
  const lines = ['Module Program'];
  const blocks = [];
  const write = (line) => lines.push('    '.repeat(blocks.length + 1) + line);
  function close(depth) {
    while (blocks.length > depth) {
      const block = blocks.pop();
      write(block === 'For' ? 'Next' : `End ${block}`);
    }
  }
  function arrayDeclaration(name, [, data]) {
    const { length, fill } = data;
    if (!defaultFill(data)) {
      throw new Error('Expected zero fill');
    }
    return `Dim ${name}(${value(length)} - 1) As ${typeName(context.type(fill))}`;
  }
  function declare(a) {
    if (a.value[0] === 'new-array') {
      return arrayDeclaration(value(a.name), a.value);
    }
    return `Dim ${binding(a.name)} = ${value(a.value)}`;
  }
  function statement(key, a) {
    switch (key) {
      case 'declare':
        return declare(a);
      case 'assign':
        return `${value(a.name)} = ${value(a.value)}`;
      case 'set-element':
        return `${value(a.name)}(${value(a.index)}) = ${value(a.value)}`;
      case 'evaluate':
        return value(a.expression);
      case 'print':
        return `Console.Write(${value(a.value)})`;
      case 'print-line':
        return `Console.WriteLine(${value(a.value)})`;
      case 'return-value':
        return `Return ${value(a.value)}`;
      case 'break-loop':
        return `Exit ${blocks.findLast((b) => b === 'For' || b === 'While')}`;
      default:
        throw new Error(`Unsupported VB statement ${key}`);
    }
  }
  let main = 0;
  for (const [depth, key, a] of rows) {
    close(depth + main + Number(key === 'else'));
    if (key === 'function' || key === 'function-without-parameters') {
      const params = (a.parameters?.[1] ?? []).map(binding);
      write(
        `Function ${value(a.name)}(${params.join(', ')}) As ${typeName(context.type(a.name))}`
      );
      blocks.push('Function');
      continue;
    }
    if (!depth && !main) {
      main = 1;
      write('Sub Main()');
      blocks.push('Sub');
    }
    if (key === 'else') {
      lines.push(`${'    '.repeat(blocks.length)}Else`);
    } else if (key === 'if') {
      write(`If ${value(a.condition)} Then`);
      blocks.push('If');
    } else if (key === 'for') {
      const end = value(a.end ?? a.last[1].left);
      write(`For ${binding(a.variable)} = ${value(a.start)} To ${end} - 1`);
      blocks.push('For');
    } else if (key === 'while') {
      write(`While ${value(a.condition)}`);
      blocks.push('While');
    } else {
      write(statement(key, a));
    }
  }
  close(0);
  for (const helper of helpers.values()) {
    lines.push(...helper.split('\n').map((line) => `    ${line}`));
  }
  return [...lines, 'End Module', ''].join('\n');
}
