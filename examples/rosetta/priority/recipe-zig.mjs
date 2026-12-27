// Independent Zig spelling of the controlled fixture rows. Array storage
// belongs to the input arena so slices can cross function boundaries.
import closures from '../../../data/runtime/subprogram-closures.json' with { type: 'json' };
import textBuilding from '../../../data/runtime/text-building.json' with { type: 'json' };
import { files, operation, symbols } from './recipe-operations.mjs';
import { recipeTree } from './recipe-range.mjs';
import { expandSteps, infer } from './typed-braces.mjs';

const scalars = {
  int: 'i64',
  double: 'f64',
  boolean: 'bool',
  String: '[]const u8',
};
const formats = { int: '{d}', double: '{d}', boolean: '{}', String: '{s}' };
const operators = {
  ...symbols,
  equal: '==',
  'not-equal': '!=',
  and: 'and',
  or: 'or',
};
const isFunction = ({ kind }) =>
  kind === 'function' || kind === 'function-without-parameters';
function quote(s) {
  // Escape controls in the original text so literal backslashes survive.
  const escaped = s.replace(/[\p{Cc}"\\]/gu, (c) => {
    if (c.codePointAt(0) > 127) {
      return c;
    }
    const named = {
      '\n': '\\n',
      '\r': '\\r',
      '\t': '\\t',
      '"': '\\"',
      '\\': '\\\\',
    };
    return named[c] ?? `\\x${c.codePointAt(0).toString(16).padStart(2, '0')}`;
  });
  return `"${escaped}"`;
}

function spelling(type, writable = false) {
  if (type === 'ut_fn' || type?.startsWith('*const fn ')) {
    return type;
  }
  if (Object.hasOwn(scalars, type)) {
    return scalars[type];
  }
  if (type?.endsWith('[]')) {
    return `[]${writable ? '' : 'const '}${spelling(type.slice(0, -2))}`;
  }
  throw new Error(`Unsupported Zig type ${type}`);
}

function id([kind, name]) {
  if (kind !== 'name' || !/^(?:var|pos)\d+$/u.test(name)) {
    throw new Error('Expected recipe identifier');
  }
  return name;
}

// The same private name can be reused in independent procedures and
// sibling loops. Give every binding a distinct identity before inference.
function scopedRows(rows, spellings) {
  const functions = new Set(
    rows.filter(([, kind]) => isFunction({ kind })).map(([, , a]) => id(a.name))
  );
  let serial = 0;
  const scopes = [new Map()];
  function bind(scope, term) {
    while (functions.has(`var${serial}`)) {
      serial++;
    }
    const name = ['name', `var${serial++}`];
    if (term[0] === 'literal-name' && /^\p{L}+$/u.test(term[1])) {
      spellings.set(
        name[1],
        /^[A-Za-z]+$/u.test(term[1]) ? term[1] : `@${quote(term[1])}`
      );
      scope.set(term[1], name);
    } else {
      scope.set(id(term), name);
    }
    return name;
  }
  function resolve(term) {
    if (Array.isArray(term)) {
      if (term[0] === 'name' || term[0] === 'literal-name') {
        return (
          scopes.findLast((scope) => scope.has(term[1]))?.get(term[1]) ?? term
        );
      }
      if (term[0] === 'lambda') {
        const local = new Map();
        scopes.push(local);
        const params = term[1].parameters[1].map((p) => bind(local, p));
        const body = resolve(term[1].body);
        scopes.pop();
        return ['lambda', { parameters: ['params', params], body }];
      }
      return term.map(resolve);
    }
    if (term && typeof term === 'object') {
      return Object.fromEntries(
        Object.entries(term).map(([field, item]) => [field, resolve(item)])
      );
    }
    return term;
  }
  return rows.map(([level, kind, a]) => {
    scopes.length = level + 1;
    scopes[level] ??= new Map();
    if (isFunction({ kind })) {
      const parameters = new Map();
      scopes.push(parameters);
      const params = (a.parameters?.[1] ?? []).map((p) => bind(parameters, p));
      return [level, kind, { name: a.name, parameters: ['params', params] }];
    }
    const fields = resolve(a);
    if (kind === 'declare') {
      fields.name = bind(scopes[level], a.name);
    }
    return [level, kind, fields];
  });
}

// Empty Python lists use a zero-length allocation with a dummy integer
// fill. A nonempty literal passed to the same parameter supplies the
// element type without changing any value or evaluating another argument.
function specializeEmptyArrays(rows) {
  const fills = new Map();
  const pending = [];
  function visit(term) {
    if (!term || typeof term !== 'object') {
      return;
    }
    if (term[0] === 'call') {
      const { callee, arguments: args } = term[1];
      args[1].forEach(([kind, fields], i) => {
        const slot = `${callee[1]}:${i}`;
        if (kind === 'array') {
          const first = fields.elements[1][0];
          if (first[0] === 'text') {
            fills.set(slot, ['text', '']);
          }
          if (first[0] === 'number' && /[.eE]/u.test(first[1])) {
            fills.set(slot, ['number', '0.0']);
          }
        }
        if (
          kind === 'new-array' &&
          fields.length[0] === 'number' &&
          fields.length[1] === '0' &&
          fields.fill[0] === 'number' &&
          fields.fill[1] === '0'
        ) {
          pending.push([slot, fields]);
        }
      });
    }
    Object.values(term).forEach(visit);
  }
  visit(rows);
  for (const [slot, fields] of pending) {
    fields.fill = fills.get(slot) ?? fields.fill;
  }
}

// Count uses separately from declarations. Zig rejects both unused
// bindings and variables declared mutable without a subsequent assignment.
function bindings(rows) {
  const mutable = new Set(),
    appended = new Set(),
    written = new Set(),
    used = new Set();
  function visit(term) {
    if (Array.isArray(term) && term[0] === 'name') {
      used.add(term[1]);
    } else if (term && typeof term === 'object') {
      Object.values(term).forEach(visit);
    }
  }
  for (const [, key, a] of rows) {
    if (key === 'assign') {
      mutable.add(id(a.name));
    }
    if (key === 'set-element') {
      written.add(id(a.name));
    }
    if (key === 'array-append') {
      appended.add(id(a.array));
      mutable.add(id(a.array));
    }
    if (key === 'declare') {
      visit(a.value);
    } else if (!isFunction({ kind: key })) {
      visit(a);
    }
  }
  return { mutable, appended, written, used };
}

// Resolve callback arguments from the named functions passed at call sites.
// These constraints are only for inference. Calls in the source still go
// through the supplied function pointer, including nested invocations.
function callbackInputs(rows) {
  const procedures = new Map();
  const inputs = new Map();
  for (const [, kind, a] of rows) {
    if (isFunction({ kind })) {
      procedures.set(id(a.name), a);
    }
  }
  function visit(term) {
    if (!term || typeof term !== 'object') {
      return;
    }
    if (term[0] === 'call') {
      const { callee, arguments: args } = term[1];
      args[1].forEach(([key, arg], i) => {
        if (key === 'function-reference') {
          const slot = id(procedures.get(id(callee)).parameters[1][i]);
          const targets = inputs.get(slot) ?? new Set();
          targets.add(procedures.get(id(arg.name)));
          inputs.set(slot, targets);
        }
      });
    }
    Object.values(term).forEach(visit);
  }
  visit(rows);
  return inputs;
}

function closureHandles(rows) {
  const handles = new Set();
  let current;
  for (const [, kind, a] of rows) {
    if (isFunction({ kind })) {
      current = id(a.name);
    }
    if (kind === 'return-value' && a.value[0] === 'lambda') {
      handles.add(current);
    }
    if (
      kind === 'declare' &&
      a.value[0] === 'call' &&
      handles.has(id(a.value[1].callee))
    ) {
      handles.add(id(a.name));
    }
  }
  return handles;
}

// The shared fixture inference assumes 32-bit integers. Infer from the
// literal category alone after checking Zig's signed 64-bit range. The
// writer always emits the original digits, without a Number round trip.
function zigTypes(rows) {
  const terms = new WeakMap();
  const inputs = callbackInputs(rows);
  const constraints = [];
  const handles = closureHandles(rows);
  const lifted = handles.size > 0;
  const integer = ['number', '0'];
  function constrain(fn, args) {
    const call = ['call', { callee: fn.name, arguments: ['items', args] }];
    constraints.push([0, 'evaluate', { expression: call }]);
    return call;
  }
  function invocation(a) {
    const args = (a.arguments?.[1] ?? []).map(shape);
    if (lifted && args.length === 1) {
      return integer;
    }
    const targets = inputs.get(id(a.target));
    if (!targets) {
      throw new Error('Unknown Zig callback');
    }
    return [...targets].map((fn) => constrain(fn, args))[0];
  }
  function shape(item) {
    if (Array.isArray(item)) {
      if (item[0] === 'number') {
        return numberShape(item[1]);
      }
      const result = ['invoke', 'invoke-without-arguments'].includes(item[0])
        ? invocation(item[1])
        : item.map(shape);
      terms.set(item, result);
      return result;
    }
    if (item && typeof item === 'object') {
      return Object.fromEntries(
        Object.entries(item).map(([k, v]) => [k, shape(v)])
      );
    }
    return item;
  }
  const shaped = shape(rows);
  const signatures = new Map();
  if (lifted) {
    for (const targets of inputs.values()) {
      for (const fn of targets) {
        constrain(fn, [integer]);
      }
    }
  }
  const type = infer([...shaped, ...constraints]);
  for (const [param, targets] of inputs) {
    const types = new Set(
      [...targets].map((fn) => {
        const args = (fn.parameters?.[1] ?? []).map((p) => spelling(type(p)));
        const result = type(fn.name);
        return `*const fn (${args.join(', ')}) ${result ? spelling(result) : 'void'}`;
      })
    );
    if (types.size !== 1 || (lifted && !types.has('*const fn (i64) i64'))) {
      throw new Error('Incompatible Zig callbacks');
    }
    signatures.set(param, lifted ? 'ut_fn' : [...types][0]);
  }
  for (const handle of handles) {
    signatures.set(handle, 'ut_fn');
  }
  const lookup = (term) =>
    (term[0] === 'name' && signatures.get(id(term))) ||
    type(
      term[0] === 'number' ? numberShape(term[1]) : (terms.get(term) ?? term)
    );
  return { type: lookup, lifted };
}

function numberShape(text) {
  if (
    !/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/u.test(text) ||
    !Number.isFinite(Number(text))
  ) {
    throw new Error('Invalid Zig number');
  }
  if (/[.eE]/u.test(text)) {
    return ['number', '0.0'];
  }
  const integer = BigInt(text);
  if (BigInt.asIntN(64, integer) !== integer) {
    throw new Error('Integer outside Zig i64 range');
  }
  return ['number', '0'];
}

const callableTerms = new Set([
  'name',
  'lambda',
  'function-reference',
  'invoke',
  'invoke-without-arguments',
]);

function callableWriter(type, nameOf, lifted, runtime, value) {
  let environment;
  function lambda({ parameters, body }) {
    if (parameters[1].length !== 1 || environment) {
      throw new Error('Expected a unary Zig closure');
    }
    const arg = id(parameters[1][0]);
    const captures = new Map();
    environment = (term) => {
      const key = id(term);
      if (key === arg) {
        return arg;
      }
      if (type(term) !== 'ut_fn') {
        throw new Error('Expected a Zig callback capture');
      }
      if (!captures.has(key)) {
        captures.set(key, captures.size);
      }
      return `ut_fn_at(ut_fn_env, ${captures.get(key)})`;
    };
    const result = value(body);
    environment = undefined;
    const fn = `ut_fn_eval${runtime.evaluators.length}`;
    runtime.evaluators.push(`fn ${fn}(ut_fn_env: ut_fn, ${arg}: i64) i64 {
    return ${result};
}`);
    const slots = [...captures.keys()].reduceRight(
      (tail, slot) => `ut_fn_cons(${slot}, ${tail})`,
      'ut_fn_nil'
    );
    return `ut_fn_bind(&${fn}, ${slots})`;
  }
  function callable(key, a) {
    if (key === 'function-reference') {
      const fn = id(a.name);
      return lifted ? `ut_fn_named(&${fn})` : fn;
    }
    if (key === 'lambda') {
      return lambda(a);
    }
    const target = value(a.target);
    const args = (a.arguments?.[1] ?? []).map(value).join(', ');
    return lifted ? `ut_fn_apply(${target}, ${args})` : `${target}(${args})`;
  }

  return (term) =>
    term[0] === 'name' ? (environment ?? nameOf)(term) : callable(...term);
}

function expressions(type, nameOf, lifted) {
  const helpers = new Map();
  const runtime = {
    helpers,
    library: lifted,
    evaluators: [],
    args: false,
    text: false,
    output: false,
  };
  function library(name, args) {
    runtime.library = true;
    return `common_library.${name}(${args.join(', ')})`;
  }
  function call(a) {
    const key = a.callee[1];
    if (['scalar-characters', 'format-integer-radix'].includes(key)) {
      runtime.library = true;
    }
    const fn = operation(key, 'zig', helpers, '//');
    if (fn === key) {
      id(a.callee);
    }
    return `${fn}(${(a.arguments?.[1] ?? []).map(value).join(', ')})`;
  }
  function format(values) {
    const pattern = values
      .map((term) => {
        const token = formats[type(term)];
        if (!token) {
          throw new Error('Expected Zig scalar output');
        }
        return token;
      })
      .join('');
    return [pattern, `.{${values.map(value).join(', ')}}`];
  }
  function output(term, newline) {
    runtime.output = true;
    const [pattern, tuple] = format([term]);
    return `out.print("${pattern}${newline ? '\\n' : ''}", ${tuple}) catch {};`;
  }
  function build(values) {
    runtime.text = true;
    const [pattern, tuple] = format(values);
    return `utText("${pattern}", ${tuple})`;
  }
  function binary(key, a) {
    const l = type(a.left),
      r = type(a.right);
    if (key === 'join' || (key === 'add' && [l, r].includes('String'))) {
      return build([a.left, a.right]);
    }
    const real = key === 'divide' || [l, r].includes('double');
    const operand = (term, t) =>
      real && t === 'int'
        ? `@as(f64, @floatFromInt(${value(term)}))`
        : value(term);
    const left = operand(a.left, l),
      right = operand(a.right, r);
    if (key === 'integer-divide') {
      return `@divTrunc(${left}, ${right})`;
    }
    if (key === 'remainder') {
      return `@rem(${left}, ${right})`;
    }
    if (l === 'String' && r === 'String') {
      const compare = operation('scalar-compare', 'zig', helpers, '//');
      return `(${compare}(${left}, ${right}) ${operators[key]} 0)`;
    }
    return `(${left} ${operators[key]} ${right})`;
  }
  function array(term) {
    const [key, a] = term;
    const element = spelling(type(term)?.slice(0, -2));
    if (element === 'bool') {
      throw new Error('Unsupported Zig boolean array');
    }
    if (key === 'array') {
      return library('copyNumbers', [
        element,
        `&.{${a.elements[1].map(value).join(', ')}}`,
      ]);
    }
    return library('makeNumbers', [
      element,
      `@intCast(${value(a.length)})`,
      value(a.fill),
    ]);
  }
  const writeCallable = callableWriter(type, nameOf, lifted, runtime, value);
  function value(term) {
    const [key, a] = term;
    if (callableTerms.has(key)) {
      return writeCallable(term);
    }
    if (
      Object.hasOwn(operators, key) ||
      key === 'join' ||
      key === 'integer-divide'
    ) {
      return binary(key, a);
    }
    if (files.has(key)) {
      return library(
        key.replace(/-([a-z])/gu, (_, c) => c.toUpperCase()),
        Object.values(a).map(value)
      );
    }
    if (key === 'array' || key === 'new-array') {
      return array(term);
    }
    return simple(term);
  }
  function simple(term) {
    const [key, a] = term;
    switch (key) {
      case 'number':
        return String(a);
      case 'bool':
        return JSON.stringify(a);
      case 'text':
        return quote(a);
      case 'format-text':
        return build([a.value]);
      case 'length':
        return `@as(i64, @intCast(${value(a.array)}.len))`;
      case 'element':
        return `${value(a.array)}[@intCast(${value(a.index)})]`;
      case 'not':
      case 'negate':
        return `(${key === 'not' ? '!' : '-'}(${value(a.operand)}))`;
      case 'call':
      case 'call-without-arguments':
        return call(a);
      case 'process-arguments':
        runtime.args = true;
        return library('processArguments', [value(a.includeProgram)]);
      default:
        throw new Error(`Unsupported Zig expression ${key}`);
    }
  }
  return { value, output, runtime, library };
}

function programLines(runtime, functions, main) {
  const { library, args, text, helpers, output } = runtime;
  const lines = ['const std = @import("std");', ''];
  if (output) {
    lines.push('var out: *std.Io.Writer = undefined;');
  }
  if (library) {
    lines.push('const common_library = @import("common_library.zig");');
  }
  if (runtime.evaluators.length) {
    lines.push('', ...closures.zig, '', ...runtime.evaluators);
  }
  if (text) {
    lines.push('', textBuilding.zig.replaceAll('$TEXT$', 'utText').trimEnd());
  }
  for (const body of helpers.values()) {
    lines.push('', body);
  }
  lines.push(
    '',
    ...functions,
    `pub fn main(${args || output ? 'init: std.process.Init' : ''}) void {`
  );
  if (args) {
    lines.push('    common_library.setProcessArguments(init);');
  }
  if (library) {
    lines.push('    defer common_library.releaseInput();');
  }
  if (text) {
    lines.push('    defer utText_arena.deinit();');
  }
  if (output) {
    lines.push(
      '    var buffer: [4096]u8 = undefined;',
      '    var writer = std.Io.File.stdout().writer(init.io, &buffer);',
      '    out = &writer.interface;',
      '    defer out.flush() catch {};'
    );
  }
  return [...lines, '', ...main, '}', ''].join('\n');
}

export function zigSource(rows) {
  // Use the fixture expander's private counters to evaluate ranges once.
  const spellings = new Map();
  const nameOf = (term) => spellings.get(id(term)) ?? id(term);
  const expanded = scopedRows(expandSteps(rows, 'machine'), spellings);
  specializeEmptyArrays(expanded);
  const { type, lifted } = zigTypes(expanded);
  const { mutable, appended, written, used } = bindings(expanded);
  const { value, output, runtime, library } = expressions(type, nameOf, lifted);
  const tree = recipeTree(expanded);
  // A borrowed input slice may share storage. Give a growing list its own
  // backing allocation before the first append, copying the input once.
  function ownedLines(a, name) {
    const input = `input${name}`;
    const index = `index${name}`;
    const length = `@as(i64, @intCast(${input}.len))`;
    return [
      `const ${input} = ${value(a.value)};`,
      `var ${name} = common_library.makeNumbers([]const u8, @intCast(${length}), "");`,
      `var ${index}: i64 = 0;`,
      `while (${index} < ${length}) : (${index} += 1) {`,
      `    ${name}[@intCast(${index})] = ${input}[@intCast(${index})];`,
      '}',
    ];
  }
  function declaration(a) {
    if (a.value[0] === 'read-file-lines' && appended.has(id(a.name))) {
      return ownedLines(a, nameOf(a.name));
    }
    const name = id(a.name);
    const keyword = mutable.has(name) ? 'var' : 'const';
    const annotation = type(a.name)?.endsWith('[]')
      ? ''
      : `: ${spelling(type(a.name))}`;
    const line = `${keyword} ${nameOf(a.name)}${annotation} = ${value(a.value)};`;
    return used.has(name) ? [line] : [line, `_ = ${nameOf(a.name)};`];
  }
  function statement(a) {
    switch (a.kind) {
      case 'declare':
        return declaration(a);
      case 'assign':
        return [`${nameOf(a.name)} = ${value(a.value)};`];
      case 'set-element':
        return [
          `${id(a.name)}[@intCast(${value(a.index)})] = ${value(a.value)};`,
        ];
      case 'array-append': {
        const name = id(a.array);
        return [`${name} = ${library('appendValue', [name, value(a.value)])};`];
      }
      case 'return-value':
        return [`return ${value(a.value)};`];
      case 'print':
      case 'print-line':
        return [output(a.value, a.kind === 'print-line')];
      case 'evaluate':
        return [
          `${[undefined, 'void'].includes(type(a.expression)) ? '' : '_ = '}${value(a.expression)};`,
        ];
      case 'break-loop':
        return ['break;'];
      default:
        throw new Error(`Unsupported Zig statement ${a.kind}`);
    }
  }
  function block(items, depth) {
    const indent = '    '.repeat(depth);
    const lines = [];
    for (const a of items) {
      if (a.kind === 'if' || a.kind === 'while' || a.kind === 'else') {
        const heading =
          a.kind === 'else' ? 'else' : `${a.kind} (${value(a.condition)})`;
        lines.push(
          `${indent}${heading} {`,
          ...block(a.body, depth + 1),
          `${indent}}`
        );
      } else {
        lines.push(...statement(a).map((line) => indent + line));
      }
    }
    return lines;
  }
  function returnsValue(items) {
    return items.some(
      (item) => item.kind === 'return-value' || returnsValue(item.body)
    );
  }
  function procedure(a) {
    const setup = [];
    const params = (a.parameters?.[1] ?? []).map((p) => {
      const name = id(p);
      const copy = mutable.has(name);
      const input = copy ? `initial${name}` : name;
      const t = spelling(type(p), written.has(name) || copy);
      if (copy) {
        setup.push(`    var ${name}: ${t} = ${input};`);
      }
      if (!used.has(name)) {
        setup.push(`    _ = ${name};`);
      }
      return `${input}: ${t}`;
    });
    return [
      `fn ${id(a.name)}(${params.join(', ')}) ${returnsValue(a.body) ? spelling(type(a.name), true) : 'void'} {`,
      ...setup,
      ...block(a.body, 1),
      '}',
      '',
    ];
  }
  const functions = tree.filter(isFunction).flatMap(procedure);
  const main = block(
    tree.filter((a) => !isFunction(a)),
    1
  );
  return programLines(runtime, functions, main);
}
