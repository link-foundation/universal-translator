import { defaultFill } from './typed-arrays.mjs';
// Free Pascal ports of the independently parsed Python recipes.
import realPrinting from '../../../data/runtime/real-printing.json' with { type: 'json' };
import { operation } from './recipe-operations.mjs';

const operators = {
  equal: '=',
  'not-equal': '<>',
  'integer-divide': 'div',
  remainder: 'mod',
  and: 'and',
  or: 'or',
};
const scalar = {
  int: 'Int64',
  String: 'UTF8String',
  double: 'Double',
  boolean: 'Boolean',
};

export function pascalIo(key, a, group, value, helpers) {
  helpers.set('CommonLibrary', 'CommonLibrary');
  const method = key.replace(/(^|-)([a-z])/gu, (_, sep, l) => l.toUpperCase());
  const qualified = group === 'CommandLine' || group === 'FileSystem';
  return `${qualified ? 'CommonLibrary.' : ''}${method}(${Object.values(a).map(value).join(', ')})`;
}

function quoted(text) {
  const parts = text
    .split(/([\n\r\0])/u)
    .filter(Boolean)
    .map((part) =>
      /^[\n\r\0]$/u.test(part)
        ? `System.Chr(${part.charCodeAt(0)})`
        : `'${part.replaceAll("'", "''")}'`
    );
  return parts.length > 1
    ? `System.Concat(${parts.join(', ')})`
    : (parts[0] ?? "''");
}

export function pascalExpression(term, value, type, helpers) {
  const [key, a] = term;
  function text(t) {
    if (type(t) === 'String') {
      return value(t);
    }
    helpers.set('SysUtils', 'SysUtils');
    return `SysUtils.IntToStr(${value(t)})`;
  }
  if (key === 'text') {
    return quoted(a);
  }
  if (key === 'format-text') {
    return text(a.value);
  }
  if (key === 'join' || (key === 'add' && type(term) === 'String')) {
    return `System.Concat(${text(a.left)}, ${text(a.right)})`;
  }
  if (key === 'not') {
    return `(not (${value(a.operand)}))`;
  }
  if (key === 'array') {
    return `[${a.elements[1].map(value).join(', ')}]`;
  }
  if (key === 'length') {
    return `Length(${value(a.array)})`;
  }
  if (Object.hasOwn(operators, key)) {
    const left = value(a.left);
    const right = value(a.right);
    const op = operators[key];
    if (type(a.left) === 'String') {
      const compare = operation('scalar-compare', 'pascal', helpers, '//');
      return `(${compare}(${left}, ${right}) ${op} 0)`;
    }
    return `(${left} ${op} ${right})`;
  }
}

function block(rows, { value, types, helpers }, typeName) {
  const locals = new Map();
  const lines = [];
  let nesting = 0;
  function line(s) {
    lines.push(`${'    '.repeat(1 + nesting)}${s}`);
  }
  function close(depth, otherwise = false) {
    while (nesting > depth) {
      nesting--;
      line(otherwise && nesting === depth ? 'end' : 'end;');
    }
  }
  function printed(term) {
    const expression = value(term);
    if (types(term) !== 'double') {
      return expression;
    }
    helpers.set(
      'RealText',
      realPrinting.pascal.replaceAll('$TEXT$', 'RealText')
    );
    return `RealText(${expression})`;
  }
  function declaration({ name, value: initial }) {
    const key = value(name);
    locals.set(key, typeName(name));
    if (initial[0] === 'new-array') {
      const { fill, length } = initial[1];
      if (!defaultFill({ length, fill })) {
        throw new Error('Expected zero-filled Pascal array');
      }
      return `${key} := nil; SetLength(${key}, ${value(length)})`;
    }
    return `${key} := ${value(initial)}`;
  }
  function simple(key, a) {
    switch (key) {
      case 'declare':
        return declaration(a);
      case 'assign':
        return `${value(a.name)} := ${value(a.value)}`;
      case 'set-element':
        return `${value(a.name)}[${value(a.index)}] := ${value(a.value)}`;
      case 'evaluate':
        return value(a.expression);
      case 'return-value':
        return `Exit(${value(a.value)})`;
      case 'print-line':
        return `WriteLn(${printed(a.value)})`;
      case 'print':
        return `Write(${printed(a.value)})`;
      case 'break-loop':
        return 'System.Break';
      default:
        throw new Error(`Unsupported Pascal statement ${key}`);
    }
  }
  for (const [depth, key, a] of rows) {
    close(depth, key === 'else');
    if (key === 'while' || key === 'if') {
      line(`${key} ${value(a.condition)} ${key === 'while' ? 'do' : 'then'}`);
    } else if (key === 'else') {
      line('else');
    } else {
      line(`${simple(key, a)};`);
      continue;
    }
    line('begin');
    nesting++;
  }
  close(0);
  const vars = [...locals].map(([name, type]) => `    ${name}: ${type};`);
  return [...(vars.length ? ['var', ...vars] : []), 'begin', ...lines];
}

export function pascalProgram(rows, context, prototypes) {
  const { value, types, helpers } = context;
  const aliases = new Map();
  function typeName(term) {
    const type = types(term);
    if (!type.endsWith('[]')) {
      return scalar[type];
    }
    const base = scalar[type.slice(0, -2)];
    const name = `ValuesOf${base}`;
    aliases.set(name, `type ${name} = array of ${base};`);
    return name;
  }
  const forwards = [];
  const methods = [];
  let cursor = 0;
  while (cursor < rows.length && rows[cursor][1].startsWith('function')) {
    const a = rows[cursor++][2];
    const args = (a.parameters?.[1] ?? []).map(
      (p) => `${value(p)}: ${typeName(p)}`
    );
    const signature = `function ${value(a.name)}(${args.join('; ')}): ${typeName(a.name)};`;
    if (prototypes.some((p) => p.name[1] === a.name[1])) {
      forwards.push(`${signature} forward;`);
    }
    const body = [];
    while (cursor < rows.length && rows[cursor][0] > 0) {
      const [depth, key, data] = rows[cursor++];
      body.push([depth - 1, key, data]);
    }
    methods.push(signature, ...block(body, context, typeName), 'end;');
  }
  const main = block(rows.slice(cursor), context, typeName);
  const units = ['CommonLibrary', 'SysUtils'].filter((id) =>
    helpers.delete(id)
  );
  return [
    'program Main;',
    '{$codepage utf8}',
    ...(units.length ? [`uses ${units.join(', ')};`] : []),
    ...aliases.values(),
    ...helpers.values(),
    ...forwards,
    ...methods,
    ...main,
    'end.',
    '',
  ].join('\n');
}
