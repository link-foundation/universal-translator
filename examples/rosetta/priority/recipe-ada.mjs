// Independent Ada 2022 fixtures. The only shared Ada code is the audited
// runtime (scalar operations, closures and shortest real formatting).
import closures from '../../../data/runtime/subprogram-closures.json' with { type: 'json' };
import printers from '../../../data/runtime/real-printing.json' with { type: 'json' };
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import { files, operation, symbols } from './recipe-operations.mjs';
import { recipeTree } from './recipe-range.mjs';
import {
  callbackTypes,
  encodeLiteral,
  id,
  scopedRows,
  specializeEmptyArrays,
} from './recipe-signatures.mjs';
import { expandSteps } from './typed-braces.mjs';

const types = {
  int: 'Long_Long_Integer',
  double: 'Long_Float',
  boolean: 'Boolean',
  String: 'Unbounded_String',
  'int[]': 'Integer_Array',
  'double[]': 'Real_Array',
  'String[]': 'Text_Array',
};
const owners = {
  'int[]': 'Ut_Integers',
  'double[]': 'Ut_Reals',
  'String[]': 'Ut_Texts',
};
const operators = {
  ...symbols,
  equal: '=',
  'not-equal': '/=',
  remainder: 'rem',
  'integer-divide': '/',
  and: 'and then',
  or: 'or else',
  join: '&',
};
const controls =
  'NUL SOH STX ETX EOT ENQ ACK BEL BS HT LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US DEL'.split(
    ' '
  );
const text = (s) => `Ada.Strings.Unbounded.To_Unbounded_String (${s})`;
const string = (s) => `Ada.Strings.Unbounded.To_String (${s})`;
const list = (args) => (args.length ? ` (${args.join(', ')})` : '');
const routine = (a) =>
  ['function', 'function-without-parameters'].includes(a.kind);
const indent = (lines) => lines.map((line) => line && `    ${line}`);

function bindings(rows) {
  const { inputs, type, handles, lifted } = callbackTypes(rows);
  const mutable = new Set();
  const vectors = new Map();
  for (const [, k, a] of rows) {
    if (k === 'assign' || k === 'set-element') {
      mutable.add(id(a.name));
    }
    if (k === 'array-append') {
      vectors.set(id(a.array), owners[type(a.array)]);
    }
  }
  function spelling(term) {
    const key = term[0] === 'name' && id(term);
    const targets = inputs.get(key);
    if (handles.has(key) || (targets && lifted)) {
      return 'ut_fn';
    }
    if (targets) {
      const signatures = new Set(
        [...targets].map((fn) => {
          const args = fn.parameters[1].map((p) => `${id(p)} : ${spelling(p)}`);
          const params = args.length ? ` (${args.join('; ')})` : '';
          return type(fn.name)
            ? `access function${params} return ${spelling(fn.name)}`
            : `access procedure${params}`;
        })
      );
      // Parameter names do not form part of the signature.
      const shapes = new Set(
        [...signatures].map((s) => s.replaceAll(/var\d+/gu, 'arg'))
      );
      if (shapes.size !== 1) {
        throw new Error('Inconsistent Ada callback types');
      }
      return [...signatures][0];
    }
    const name = types[type(term)];
    if (!name) {
      throw new Error(`Unsupported Ada type ${type(term)}`);
    }
    return name;
  }
  return { mutable, vectors, type, spelling, lifted, handles };
}

function closuresFor({ helpers, lifted, spelling }, value) {
  let environment;
  function lambda(a) {
    const args = a.parameters[1];
    if (!lifted || args.length !== 1 || environment) {
      throw new Error('Expected unary Ada closure');
    }
    const param = id(args[0]);
    const captures = new Map();
    environment = (term) => {
      const name = id(term);
      if (name === param) {
        return param;
      }
      if (spelling(term) !== 'ut_fn') {
        throw new Error('Unsupported Ada capture');
      }
      if (!captures.has(name)) {
        captures.set(name, captures.size);
      }
      return `ut_fn_at (ut_fn_env, ${captures.get(name)})`;
    };
    const result = value(a.body);
    environment = undefined;
    const evaluator = `ut_fn_eval${helpers.size}`;
    helpers.set(
      evaluator,
      `function ${evaluator} (ut_fn_env : ut_fn; ${param} : Long_Long_Integer) return Long_Long_Integer is
begin
    return ${result};
end ${evaluator};`
    );
    const slots = [...captures.keys()].reduceRight(
      (tail, name) => `ut_fn_cons (${name}, ${tail})`,
      'ut_fn_nil'
    );
    return `ut_fn_bind (${evaluator}'Access, ${slots})`;
  }
  return {
    lambda,
    name: (term, fallback) =>
      environment ? environment(term) : fallback(term),
  };
}

function callSource({ helpers, type }, value, term) {
  const [key, a] = term;
  const linked = files.has(key);
  let name;
  let args;
  if (linked) {
    name =
      (key.endsWith('-bytes') ? '' : 'Common_Library.') +
      key
        .split('-')
        .map((word) => word[0].toUpperCase() + word.slice(1))
        .join('_');
    args = Object.values(a);
  } else if (key === 'process-arguments') {
    name = 'ut_process_arguments';
    helpers.set(
      name,
      `-- Universal Translator I/O operation: ${name}\n${runtime.ada.ProcessArguments.replaceAll('@NAME@', name)}`
    );
    args = [a.includeProgram];
  } else {
    name = operation(a.callee[1], 'ada', helpers, '--');
    args = a.arguments?.[1] ?? [];
    if (name === a.callee[1]) {
      return id(a.callee) + list(args.map(value));
    }
  }
  const code =
    name +
    list(
      args.map((arg) =>
        type(arg) === 'String' ? string(value(arg)) : value(arg)
      )
    );
  return type(term) === 'String' ? text(code) : code;
}
function expressions(ctx) {
  const { helpers, type, vectors, lifted, spelling } = ctx;
  const closure = closuresFor(ctx, value);
  function image(term) {
    const s = value(term);
    switch (type(term)) {
      case 'String':
        return string(s);
      case 'int':
        return `Ada.Strings.Fixed.Trim (Long_Long_Integer'Image (${s}), Ada.Strings.Left)`;
      case 'boolean':
        return `Ada.Characters.Handling.To_Lower (Boolean'Image (${s}))`;
      case 'double':
        helpers.set(
          'Real_Text',
          printers.ada.replaceAll('$TEXT$', 'Real_Text')
        );
        return `Real_Text (${s})`;
      default:
        throw new Error('Unsupported Ada output');
    }
  }
  function binary(key, a) {
    if (key === 'join') {
      ctx.textOperators = true;
      const part = (t) => (type(t) === 'String' ? value(t) : text(image(t)));
      return `(${part(a.left)} & ${part(a.right)})`;
    }
    const real =
      key === 'divide' || [a.left, a.right].some((t) => type(t) === 'double');
    const operand = (t) =>
      real && type(t) === 'int' ? `Long_Float (${value(t)})` : value(t);
    const isText = type(a.left) === 'String';
    ctx.textOperators ||= isText;
    const op = key === 'add' && isText ? '&' : operators[key];
    return `(${operand(a.left)} ${op} ${operand(a.right)})`;
  }
  function scalar(term) {
    const [key, a] = term;
    switch (key) {
      case 'number': {
        const n = a.replace(/^(-?\d+)([eE])/u, '$1.0$2');
        return n.startsWith('-') ? `(${n})` : n;
      }
      case 'bool':
        return a ? 'True' : 'False';
      case 'text':
        return text(
          `"${a
            .replaceAll('"', '""')
            .replace(/\p{Cc}/gu, (c) =>
              c.charCodeAt(0) > 127
                ? c
                : `" & Ada.Characters.Latin_1.${controls[c === '\x7f' ? 32 : c.charCodeAt(0)]} & "`
            )}"`
        );
      case 'not':
        return `(not (${value(a.operand)}))`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      case 'format-text':
        return text(image(a.value));
      case 'function-reference':
        return lifted
          ? `ut_fn_named (${id(a.name)}'Access)`
          : `${id(a.name)}'Access`;
      case 'lambda':
        return closure.lambda(a);
      case 'invoke-without-arguments':
        return `${value(a.target)}.all`;
      case 'invoke': {
        const target = value(a.target);
        const args = a.arguments[1].map(value);
        return lifted
          ? `ut_fn_apply${list([target, ...args])}`
          : target + list(args);
      }
    }
    throw new Error(`Unsupported Ada expression ${key}`);
  }
  function value(term) {
    const [key, a] = term;
    if (Object.hasOwn(operators, key)) {
      return binary(key, a);
    }
    if (
      files.has(key) ||
      ['process-arguments', 'call', 'call-without-arguments'].includes(key)
    ) {
      return callSource(ctx, value, term);
    }
    const owner = vectors.get(a.array?.[1]);
    switch (key) {
      case 'name': {
        const name = closure.name(term, ctx.nameOf);
        return vectors.has(name)
          ? `${vectors.get(name)}.Items (${name})`
          : name;
      }
      case 'length':
        return owner
          ? `${owner}.Count (${id(a.array)})`
          : `${value(a.array)}'Length`;
      case 'element':
        return owner
          ? `${owner}.Get (${id(a.array)}, ${value(a.index)})`
          : `${value(a.array)} (${value(a.index)})`;
      case 'array':
        return `${spelling(term)}'[${a.elements[1].map((v, i) => `${i} => ${value(v)}`).join(', ')}]`;
      case 'new-array':
        if (a.length[0] === 'number' && a.length[1] === '0') {
          return '[0 .. -1 => <>]';
        }
        break;
      default:
        return scalar(term);
    }
    throw new Error(`Unsupported Ada expression ${key}`);
  }
  return { value, image };
}

function arrayDeclaration(ctx, a) {
  const { value, spelling, vectors } = ctx;
  const name = id(a.name),
    kind = spelling(a.name),
    owner = vectors.get(name);
  if (owner) {
    return [
      `${name} : ${owner}.Vector := ${owner}.Create (${value(a.value)});`,
    ];
  }
  const object = ctx.mutable.has(name) ? kind : `constant ${kind}`;
  if (a.value[0] !== 'new-array') {
    return [`${name} : ${object} := ${value(a.value)};`];
  }
  const { length, fill } = a.value[1];
  const bounds = `0 .. ${value(length)} - 1`;
  if (length[0] === 'number' && Number(length[1]) < 65536) {
    return [`${name} : ${object} (${bounds}) := [others => ${value(fill)}];`];
  }
  // Keep dynamic and large arrays off the stack, reclaimed at block exit.
  return [
    `${name}_Pool : System.Pool_Local.Unbounded_Reclaim_Pool;`,
    `type ${name}_Ptr is access ${kind};`,
    `for ${name}_Ptr'Storage_Pool use ${name}_Pool;`,
    `${name} : ${kind} renames ${name}_Ptr'(new ${kind}'[${bounds} => ${value(fill)}]).all;`,
  ];
}

function bodyWriter(ctx, locals) {
  const { type, value, image, spelling, vectors } = ctx;
  function statement(a) {
    switch (a.kind) {
      case 'declare':
        locals.push(`${ctx.nameOf(a.name)} : ${spelling(a.name)};`);
        if (a.value[0] === 'bool') {
          // GNAT diagnoses negation of an assigned literal as a constant condition.
          ctx.helpers.set(
            'Ut_Input_boolean',
            'function Ut_Input_boolean (Item : Boolean) return Boolean is (Item);'
          );
          return `${ctx.nameOf(a.name)} := Ut_Input_boolean (${value(a.value)});`;
        }
        return `${ctx.nameOf(a.name)} := ${value(a.value)};`;
      case 'assign':
        return `${ctx.nameOf(a.name)} := ${value(a.value)};`;
      case 'set-element':
        return `${id(a.name)} (${value(a.index)}) := ${value(a.value)};`;
      case 'array-append':
        return `${vectors.get(id(a.array))}.Push (${id(a.array)}, ${value(a.value)});`;
      case 'evaluate':
        return `${value(a.expression)};`;
      case 'return-value':
        return `return ${value(a.value)};`;
      case 'break-loop':
        return 'exit;';
      case 'print':
        if (type(a.value) === 'int') {
          ctx.integerIO = true;
          return `Put (${value(a.value)}, 0);`;
        }
        return `GNAT.IO.Put (GNAT.IO.Standard_Output, ${image(a.value)});`;
      case 'print-line':
        return `Put_Line (${image(a.value)});`;
      default:
        throw new Error(`Unsupported Ada statement ${a.kind}`);
    }
  }
  function block(items) {
    const lines = [];
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      if (a.kind === 'declare' && type(a.name)?.endsWith('[]')) {
        lines.push(
          'declare',
          ...indent(arrayDeclaration(ctx, a)),
          'begin',
          ...indent(block(items.slice(i + 1))),
          'end;'
        );
        break;
      }
      if (a.kind === 'if') {
        lines.push(`if ${value(a.condition)} then`, ...indent(block(a.body)));
        if (items[i + 1]?.kind === 'else') {
          lines.push('else', ...indent(block(items[++i].body)));
        }
        lines.push('end if;');
      } else if (a.kind === 'while') {
        lines.push(
          `while ${value(a.condition)} loop`,
          ...indent(block(a.body)),
          'end loop;'
        );
      } else {
        lines.push(statement(a));
      }
    }
    return lines.length ? lines : ['null;'];
  }
  return block;
}
function procedure(ctx, a) {
  const { mutable, type, spelling, handles } = ctx;
  const locals = [];
  const name = id(a.name);
  const args = a.parameters[1].map((p) => {
    const input = id(p),
      kind = spelling(p);
    if (mutable.has(input)) {
      locals.push(`${input} : ${kind} := initial_${input};`);
      return `initial_${input} : ${kind}`;
    }
    return `${input} : ${kind}`;
  });
  const params = args.length ? ` (${args.join('; ')})` : '';
  const heading =
    type(a.name) || handles.has(name)
      ? `function ${name}${params} return ${spelling(a.name)}`
      : `procedure ${name}${params}`;
  const body = bodyWriter(ctx, locals)(a.body);
  return {
    heading,
    lines: [
      `${heading} is`,
      ...indent(locals),
      'begin',
      ...indent(body),
      `end ${name};`,
    ],
  };
}

// Ada array bounds belong on declarations and a random draw must stand
// alone. Lift only eager arithmetic and named-array indices. In particular,
// never hoist a draw past a short-circuit operator or out of a loop.
function localValues(rows) {
  const result = [];
  for (const [depth, key, a] of rows) {
    function local(value) {
      const name = ['name', `pos${result.length}`];
      result.push([depth, 'declare', { name, value }]);
      return name;
    }
    function eager(term) {
      const [op, fields] = term;
      if (op === 'call' && fields.callee[1] === 'random-below') {
        return local(term);
      }
      if (op === 'add' || op === 'multiply') {
        fields.left = eager(fields.left);
        fields.right = eager(fields.right);
      }
      if (op === 'element' && fields.array[0] === 'name') {
        fields.index = eager(fields.index);
      }
      return term;
    }
    if (key === 'return-value' && a.value[0] === 'new-array') {
      a.value = local(a.value);
    } else if (key === 'assign' || key === 'print-line') {
      a.value = eager(a.value);
    }
    result.push([depth, key, a]);
  }
  // A counted loop can ignore its index. Keep the counter and bounds,
  // but omit the unused index copy emitted by expandSteps.
  const used = new Set();
  function visit(term) {
    if (Array.isArray(term) && term[0] === 'name') {
      used.add(term[1]);
    } else if (term && typeof term === 'object') {
      Object.values(term).forEach(visit);
    }
  }
  for (const [, key, a] of result) {
    visit(key === 'declare' ? a.value : a);
  }
  return result.filter(
    ([, key, a]) =>
      key !== 'declare' || a.value[0] !== 'name' || used.has(a.name[1])
  );
}

export function adaSource(rows) {
  // expandSteps expects an inclusive range in the form stop - 1.
  for (const [, kind, a] of rows) {
    if (
      kind === 'for' &&
      !a.end &&
      (a.last?.[0] !== 'subtract' ||
        a.last[1].right[0] !== 'number' ||
        a.last[1].right[1] !== '1')
    ) {
      throw new Error('Invalid inclusive Ada range');
    }
  }
  const literals = new Map();
  const program = localValues(
    scopedRows(expandSteps(rows, 'machine'), (name, literal) =>
      literals.set(name, literal)
    )
  );
  const folded = new Set();
  const collisions = new Set();
  for (const literal of literals.values()) {
    const key = literal.toLowerCase();
    if (folded.has(key)) {
      collisions.add(key);
    }
    folded.add(key);
  }
  for (const [name, literal] of literals) {
    if (
      !/^[A-Za-z]+$/u.test(literal) ||
      collisions.has(literal.toLowerCase())
    ) {
      literals.set(name, encodeLiteral(literal));
    }
  }
  specializeEmptyArrays(program);
  const ctx = {
    ...bindings(program),
    helpers: new Map(),
    nameOf: (term) => literals.get(id(term)) ?? id(term),
  };
  Object.assign(ctx, expressions(ctx));
  const tree = recipeTree(program);
  const routines = tree.filter(routine).map((a) => procedure(ctx, a));
  const locals = [];
  const main = bodyWriter(ctx, locals)(tree.filter((a) => !routine(a)));
  const packages = Object.entries(owners)
    .filter(([, owner]) => [...ctx.vectors.values()].includes(owner))
    .map(
      ([type, owner]) =>
        `package ${owner} is new Common_Library.Growing_Arrays (${types[type.slice(0, -2)]}, ${types[type]});`
    );
  const declarations = [
    ...packages,
    ...[...ctx.helpers.values()].flatMap((code) => code.split('\n')),
    ...routines.map((r) => `${r.heading};`),
    ...routines.flatMap((r) => r.lines),
    ...locals,
  ];
  const lines = [
    // closuresFor accepts only functions in capture slots, so the integer
    // boxing and unboxing operations in the shared library are unused.
    ...(ctx.lifted
      ? [...closures.ada, '    pragma Unreferenced (ut_fn_box, ut_fn_value);']
      : []),
    ...indent(declarations),
    'begin',
    ...indent(main),
    'end Main;',
    '',
  ];
  return [...prelude(lines, ctx), ...lines].join('\n');
}

// Import the units used in declarations, helper bodies and statements.
// Ignore quoted text, including Ada's doubled quotes.
function prelude(lines, { integerIO, textOperators }) {
  const code = lines.join('\n').replace(/"(?:[^"]|"")*"/gu, '');
  const units = [
    'Ada.Strings.Fixed',
    'Ada.Characters.Handling',
    'Ada.Characters.Latin_1',
    'Ada.Strings.UTF_Encoding.Wide_Wide_Strings',
    'Ada.Numerics.Big_Numbers.Big_Integers',
    'Ada.Command_Line',
    'Ada.Numerics.Discrete_Random',
    'GNAT.IO',
    'System.Pool_Local',
  ];
  const imports = units
    .filter((unit) => code.includes(unit))
    .map((unit) => `with ${unit};`);
  if (integerIO || /\bPut_Line \(/u.test(code)) {
    imports.push('with Ada.Text_IO; use Ada.Text_IO;');
  }
  function library(unit, used) {
    if (used || code.includes(`${unit}.`)) {
      imports.push(used ? `with ${unit}; use ${unit};` : `with ${unit};`);
    }
  }
  // Text_Array belongs to Common_Library. Literal control characters
  // use String concatenation before the qualified conversion.
  library(
    'Ada.Strings.Unbounded',
    textOperators || /\bUnbounded_String\b/u.test(code)
  );
  library(
    'Common_Library',
    /\b(?:Integer_Array|Text_Array|Read_File_Bytes|Write_File_Bytes)\b/u.test(
      code
    )
  );
  const linesOut = [...imports, 'procedure Main is'];
  if (integerIO) {
    linesOut.push(
      '    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;'
    );
  }
  if (code.includes('Real_Array')) {
    linesOut.push(
      '    type Real_Array is array (Long_Long_Integer range <>) of Long_Float;'
    );
  }
  return linesOut;
}
