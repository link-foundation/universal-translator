// Independent Rocq programs from controlled fixture rows. The fixed action
// prelude and Unicode helper bodies are shared runtime code.
import { proofRadix } from './recipe-proof-radix.mjs';
import { rocqRuntime, rocqReals } from '../../../js/src/formal/rocq-runtime.js';
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import { recipeTree } from './recipe-range.mjs';
import {
  callbackTypes,
  id,
  scopedRows,
  specializeEmptyArrays,
} from './recipe-signatures.mjs';
import { expandSteps } from './typed-braces.mjs';

const types = {
  int: 'Z',
  double: 'float',
  boolean: 'bool',
  String: 'string',
  'int[]': 'list Z',
  'double[]': 'list float',
  'String[]': 'list string',
};
const symbols = {
  add: '+',
  subtract: '-',
  multiply: '*',
  less: '<?',
  greater: '>?',
  'less-or-equal': '<=?',
  'greater-or-equal': '>=?',
  equal: '=?',
  and: '&&',
  or: '||',
};
const floats = {
  add: 'PrimFloat.add',
  subtract: 'PrimFloat.sub',
  multiply: 'PrimFloat.mul',
  divide: 'PrimFloat.div',
  remainder: 'real_remainder',
  equal: 'PrimFloat.eqb',
  less: 'PrimFloat.ltb',
  greater: 'real_gt',
  'less-or-equal': 'PrimFloat.leb',
  'greater-or-equal': 'real_ge',
};
const scalars = {
  'scalar-length': 'TextLength',
  'scalar-at': 'TextItem',
  'scalar-compare': 'TextCompare',
  'scalar-characters': 'TextCharacters',
  'scalar-slice': 'TextSlice',
};
const inputs = {
  'read-character': [],
  'read-line': [],
  'read-file': ['path'],
  'read-file-lines': ['path'],
  'read-file-bytes': ['path'],
  'is-file': ['path'],
  'is-directory': ['path'],
  'is-symlink': ['path'],
  'list-directory': ['path'],
  'real-path': ['path'],
  'file-size': ['path'],
  'try-truncate-file': ['path', 'size'],
  'process-arguments': ['includeProgram'],
};
const outputs = {
  'write-file': ['path', 'contents'],
  'write-file-bytes': ['path', 'contents'],
  'append-file': ['path', 'contents'],
  'make-directory': ['path'],
  'remove-file': ['path'],
  'remove-directory': ['path'],
  'rename-path': ['path', 'destination'],
};
const isFunction = ({ kind }) =>
  kind === 'function' || kind === 'function-without-parameters';
const hostName = (key) => `HostIO.${key.replaceAll('-', '_')}`;

// Identify calls that must preserve output or input state across a return.
function dependencies(body) {
  const calls = new Set();
  let effects = false;
  function visit(item) {
    if (!item || typeof item !== 'object') {
      return;
    }
    const key = item[0] ?? item.kind;
    if (key === 'call' || key === 'call-without-arguments') {
      const fn = item[1].callee[1];
      calls.add(fn);
      effects ||= fn === 'random-below';
    }
    effects ||=
      Object.hasOwn(inputs, key) ||
      Object.hasOwn(outputs, key) ||
      ['print', 'print-line'].includes(key);
    Object.values(item).forEach(visit);
  }
  visit(body);
  return { calls, effects };
}

function signatures(program, inferred) {
  const functions = program.filter(isFunction);
  const info = new Map(
    functions.map((fn) => [id(fn.name), dependencies(fn.body)])
  );
  const actions = new Set();
  let count;
  do {
    count = actions.size;
    for (const [name, { effects, calls }] of info) {
      if (effects || [...calls].some((c) => actions.has(c))) {
        actions.add(name);
      }
    }
  } while (count !== actions.size);
  const callbacks = new Map();
  function spelling(term) {
    const t = inferred.type(term);
    const result = callbacks.get(term[1]) ?? types[t];
    if (!result) {
      throw new Error(`Unknown Rocq type ${t}`);
    }
    return result;
  }
  for (const [param, targets] of inferred.inputs) {
    for (const fn of targets) {
      const args = fn.parameters[1].map(spelling).join(' -> ') || 'unit';
      const result = inferred.type(fn.name)
        ? spelling(fn.name)
        : 'Action unit unit';
      callbacks.set(param, `(${args} -> ${result})`);
    }
  }
  for (const handle of inferred.handles) {
    callbacks.set(handle, '(Z -> Z)');
  }
  return {
    functions,
    info,
    actions,
    spelling,
    returns: (term) => inferred.type(term) || callbacks.get(id(term)),
  };
}

function scalar(helpers, key, args) {
  const fn = `ut_${key.replaceAll('-', '_')}`;
  const body = runtime.rocq[scalars[key]].replaceAll('@NAME@', fn);
  helpers.set(
    fn,
    `(* Universal Translator Unicode scalar operation: ${fn} *)\n${body}`
  );
  return `(${fn} ${args})`;
}

function invoke(ctx, a, value, bind) {
  const { helpers, actions, returns } = ctx;
  const args = (a.arguments?.[1] ?? []).map(value).join(' ') || 'tt';
  if (a.target) {
    return `(${value(a.target)} ${args})`;
  }
  const key = a.callee[1];
  if (key === 'random-below') {
    return bind(`HostIO.random_below ${args}`);
  }
  if (Object.hasOwn(scalars, key)) {
    return scalar(helpers, key, args);
  }
  if (key.endsWith('-radix')) {
    throw new Error('Unsupported Rocq radix helper');
  }
  const structural = ctx.structural.has(key)
    ? ctx.structural.has(ctx.current)
      ? 'ut_struct '
      : 'ut_struct_zero '
    : '';
  const call = `(${id(a.callee)} ${structural}${args})`;
  return actions.has(key) && returns(a.callee)
    ? bind(`HostIO.result ${call}`)
    : call;
}

function stringOperator(helpers, key, l, r) {
  if (key === 'add') {
    return `(${l} ++ ${r})`;
  }
  if (key === 'equal') {
    return `(String.eqb ${l} ${r})`;
  }
  if (!['less', 'greater', 'less-or-equal', 'greater-or-equal'].includes(key)) {
    throw new Error(`Unsupported Rocq text operator ${key}`);
  }
  const compared = scalar(helpers, 'scalar-compare', `${l} ${r}`);
  return `(${compared} ${symbols[key]} 0)`;
}

function number(ctx, literal) {
  if (!/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/u.test(literal)) {
    throw new Error('Invalid Rocq number');
  }
  if (!/[.eE]/u.test(literal)) {
    return literal.startsWith('-') ? `(${literal})` : literal;
  }
  ctx.real = true;
  return literal.startsWith('-')
    ? `(PrimFloat.opp (${literal.slice(1)}%float))`
    : `(${literal}%float)`;
}

function expressions(ctx) {
  const { type, nameOf } = ctx;
  function listOperation(array, op) {
    const t = type(array);
    if (t === 'double[]') {
      return `real_${op}`;
    }
    if (t === 'String[]') {
      ctx.host = true;
      return `HostIO.text_${op}`;
    }
    if (t !== 'int[]') {
      throw new Error(`Unsupported Rocq ${op} on ${t}`);
    }
    return op;
  }
  function bind(action) {
    ctx.host = true;
    const tmp = `ut_io_value_${ctx.serial++}`;
    ctx.pending.push(`${tmp} <- ${action} ;;`);
    return tmp;
  }
  const real = (term, v) =>
    type(term) === 'double' ? v : `(real_of_integer ${v})`;
  function binary(key, { left, right }) {
    const start = ctx.pending.length;
    const l = value(left);
    const pending = ctx.pending.length;
    const r = value(right);
    if ((key === 'and' || key === 'or') && pending !== ctx.pending.length) {
      const rhs = [...ctx.pending.splice(pending), `pure ${r}`].join(' ');
      const lhs = [...ctx.pending.splice(start), `pure ${l}`].join(' ');
      return bind(`HostIO.${key}_values (${lhs}) (${rhs})`);
    }
    return operator(key, left, right, l, r);
  }
  function operator(key, left, right, l, r) {
    const t = type(left);
    if (key === 'divide' || t === 'double' || type(right) === 'double') {
      ctx.real = true;
      if (!Object.hasOwn(floats, key)) {
        throw new Error(`Unsupported Rocq real operator ${key}`);
      }
      return `(${floats[key]} ${real(left, l)} ${real(right, r)})`;
    }
    if (t === 'String') {
      return stringOperator(ctx.helpers, key, l, r);
    }
    if (key === 'equal' && t === 'boolean') {
      return `(Bool.eqb ${l} ${r})`;
    }
    if (key === 'integer-divide' || key === 'remainder') {
      return `(Z.${key === 'remainder' ? 'rem' : 'quot'} ${l} ${r})`;
    }
    return `(${l} ${symbols[key]} ${r})`;
  }
  function shown(term) {
    const v = value(term);
    return type(term) === 'String' ? v : `(show ${v})`;
  }
  function value(term) {
    const [key, a] = term;
    if (
      Object.hasOwn(symbols, key) ||
      ['divide', 'integer-divide', 'remainder'].includes(key)
    ) {
      return binary(key, a);
    }
    switch (key) {
      case 'name':
        return nameOf(term);
      case 'number':
        return number(ctx, a);
      case 'bool':
        return String(a);
      case 'text':
        return `"${a.replaceAll('"', '""')}"`;
      case 'join':
        return `(${shown(a.left)} ++ ${shown(a.right)})`;
      case 'format-text':
        // A standalone show loses its text conversion on readback.
        // Keep a string operand to make the conversion explicit.
        return `(${shown(a.value)} ++ "")`;
      case 'not-equal':
        return `(negb ${binary('equal', a)})`;
      case 'not':
        return `(negb ${value(a.operand)})`;
      case 'negate':
        return `(${type(term) === 'double' ? 'PrimFloat.opp' : '-'} ${value(a.operand)})`;
      default:
        return compound(term);
    }
  }
  function compound(term) {
    const [key, a] = term;
    if (Object.hasOwn(inputs, key)) {
      return bind(
        `${hostName(key)} ${inputs[key].map((field) => value(a[field])).join(' ') || 'tt'}`
      );
    }
    switch (key) {
      case 'array':
        return `[${a.elements[1].map(value).join('; ')}]`;
      case 'new-array':
        if (
          type(term) === 'String[]' &&
          a.length[0] === 'number' &&
          a.length[1] === '0' &&
          a.fill[0] === 'text'
        ) {
          return '[]';
        }
        return `(${listOperation(term, 'filled')} ${value(a.length)} ${value(a.fill)})`;
      case 'length':
        return `(${listOperation(a.array, 'size')} ${value(a.array)})`;
      case 'element':
        return `(${listOperation(a.array, 'item')} ${value(a.array)} ${value(a.index)})`;
      default:
        return callable(key, a);
    }
  }
  function callable(key, a) {
    switch (key) {
      case 'call':
      case 'call-without-arguments':
      case 'invoke':
      case 'invoke-without-arguments':
        return invoke(ctx, a, value, bind);
      case 'function-reference':
        return id(a.name);
      case 'lambda':
        if (a.parameters[1].length !== 1) {
          throw new Error('Unsupported Rocq closure');
        }
        return `(fun (${id(a.parameters[1][0])} : Z) => ${value(a.body)})`;
      default:
        throw new Error(`Unsupported Rocq expression ${key}`);
    }
  }
  return { value, shown, listOperation };
}

// Only bindings assigned inside a branch or loop and declared outside it
// cross its boundary. A nested loop owns any breaks in its body.
function stateOf(body, nameOf) {
  const local = new Set(),
    changed = new Set();
  let breaks = false;
  function scan(items, nested) {
    for (const a of items) {
      if (a.kind === 'declare') {
        local.add(nameOf(a.name));
      }
      if (['assign', 'set-element', 'array-append'].includes(a.kind)) {
        changed.add(nameOf(a.name ?? a.array));
      }
      if (a.kind === 'break-loop' && !nested) {
        breaks = true;
      }
      scan(a.body, nested || a.kind === 'while');
    }
  }
  scan(body, false);
  const names = [...changed].filter((name) => !local.has(name));
  const state = names.length > 1 ? `(${names.join(', ')})` : (names[0] ?? 'tt');
  const pattern = names.length > 1 ? `'${state}` : (names[0] ?? '_');
  return {
    breaks,
    state,
    pattern,
    binder: names.length ? `${pattern} <- ` : '',
  };
}

function actions(ctx) {
  const { nameOf, spelling } = ctx;
  const { value, shown, listOperation } = expressions(ctx);
  const exits = [];
  function statement(a) {
    switch (a.kind) {
      case 'declare':
        return `let ${nameOf(a.name)} : ${spelling(a.name)} := ${value(a.value)} in`;
      case 'assign':
        return `let ${nameOf(a.name)} := ${value(a.value)} in`;
      case 'array-append':
        return `let ${nameOf(a.array)} := List.app ${nameOf(a.array)} [${value(a.value)}] in`;
      case 'set-element':
        return `let ${nameOf(a.name)} := ${listOperation(a.name, 'with_item')} ${nameOf(a.name)} ${value(a.index)} ${value(a.value)} in`;
      case 'print':
      case 'print-line':
        return `${a.kind.replace('-', '_')} ${shown(a.value)} ;;`;
      case 'return-value':
        return `stop ${exits.reduce(
          (v) => `(HostIO.return_from_loop ${v})`,
          value(a.value)
        )}`;
      case 'break-loop':
        if (!exits.length) {
          throw new Error('Rocq break outside loop');
        }
        return `stop (HostIO.break_loop ${exits.at(-1)})`;
      case 'evaluate': {
        const [key, fields] = a.expression;
        if (Object.hasOwn(outputs, key)) {
          ctx.host = true;
          return `${hostName(key)} ${outputs[key].map((field) => value(fields[field])).join(' ')} ;;`;
        }
        const expr = value(a.expression);
        return ctx.type(a.expression)
          ? `let _ := ${expr} in`
          : `call ${expr} ;;`;
      }
      default:
        throw new Error(`Unsupported Rocq statement ${a.kind}`);
    }
  }
  function block(body, depth, ending) {
    const indent = '  '.repeat(depth);
    const lines = [];
    function line(s) {
      lines.push(...ctx.pending.splice(0).map((p) => indent + p), indent + s);
    }
    for (let i = 0; i < body.length; i++) {
      const a = body[i];
      if (a.kind === 'if') {
        const other = body[i + 1]?.kind === 'else' ? body[++i].body : [];
        const { binder, state } = stateOf([...a.body, ...other], nameOf);
        line(`${binder}(if ${value(a.condition)} then`);
        lines.push(block(a.body, depth + 1, `pure ${state}`));
        line('else');
        lines.push(`${block(other, depth + 1, `pure ${state}`)}) ;;`);
      } else if (a.kind === 'while') {
        const { binder, pattern, state, breaks } = stateOf(a.body, nameOf);
        const test = value(a.condition);
        const io = ctx.pending.length > 0;
        const loop = breaks
          ? 'HostIO.loop_while_break'
          : io
            ? 'HostIO.loop_while_io'
            : 'loop_while';
        const condition =
          breaks || io
            ? [...ctx.pending.splice(0), `pure ${test}`].join(' ')
            : test;
        if (breaks) {
          ctx.host = true;
          exits.push(state);
        }
        line(
          `${binder}${loop} (fun ${pattern} => ${condition}) (fun ${pattern} =>`
        );
        lines.push(`${block(a.body, depth + 1, `pure ${state}`)}) ${state} ;;`);
        if (breaks) {
          exits.pop();
        }
      } else {
        line(statement(a));
        if (['return-value', 'break-loop'].includes(a.kind)) {
          if (i === body.length - 1) {
            return lines.join('\n');
          }
          lines[lines.length - 1] += ' ;;';
        }
      }
    }
    line(ending);
    return lines.join('\n');
  }
  return block;
}

function functionHeader(ctx, fn, recursive, first) {
  const { spelling } = ctx;
  const name = id(fn.name);
  const params = fn.parameters[1];

  const witness =
    recursive && params.length && ctx.type(params[0]) === 'double';
  if (witness) {
    ctx.structural.add(name);
  }
  const args =
    params.map((p) => `(${id(p)} : ${spelling(p)})`).join(' ') ||
    '(no_arguments : unit)';
  const result = ctx.returns(fn.name) && spelling(fn.name);
  const signature = !result
    ? 'Action unit unit := ('
    : ctx.actions.has(name)
      ? `Action (${result}) (${result}) := (`
      : `${result} := value (`;
  const keyword = !recursive
    ? 'Definition'
    : first
      ? '#[bypass_check(guard)]\nFixpoint'
      : 'with';
  const structural = recursive
    ? ` {struct ${witness ? 'ut_struct' : params.length ? id(params[0]) : 'no_arguments'}}`
    : '';
  return {
    header: `${keyword} ${name} ${witness ? '(ut_struct : nat) ' : ''}${args}${structural} : ${signature}`,
    result,
  };
}

function functionDefinitions(ctx, block) {
  const definitions = [];
  const { functions, info } = ctx;
  let last = -1;
  for (const [i, fn] of functions.entries()) {
    const name = id(fn.name);
    const calls = info.get(name).calls;
    const first = i > last;
    last = Math.max(
      last,
      functions.findLastIndex((f) => calls.has(id(f.name)))
    );
    const recursive = last >= i;
    ctx.current = name;
    const { header, result } = functionHeader(ctx, fn, recursive, first);
    definitions.push(
      `${header}\n${block(fn.body, 1, result ? 'stop default' : 'pure tt')})${i < last ? '' : '.'}`
    );
  }
  ctx.current = undefined;
  return definitions;
}

export function rocqSource(rows) {
  for (const [, kind, a] of rows) {
    if (
      kind === 'for' &&
      !a.end &&
      (a.last?.[0] !== 'subtract' ||
        a.last[1].right[0] !== 'number' ||
        a.last[1].right[1] !== '1')
    ) {
      throw new Error('Unsupported Rocq inclusive range');
    }
  }
  const literals = new Map();
  // The shared private-counter expansion captures each range bound once.
  const program = scopedRows(
    expandSteps(proofRadix(rows), 'machine'),
    (name, literal) => literals.set(name, literal)
  );
  specializeEmptyArrays(program);
  const inferred = callbackTypes(program);
  const tree = recipeTree(program);
  const ctx = {
    type: inferred.type,
    nameOf: (t) => literals.get(id(t)) ?? id(t),
    helpers: new Map(),
    // Rocq requires an inductive argument to unfold a recursive definition.
    // The runtime supplies the canonical nat witness for primitive floats.
    structural: new Set(),
    serial: 0,
    pending: [],
    ...signatures(tree, inferred),
  };
  const block = actions(ctx);
  const definitions = functionDefinitions(ctx, block);
  const main = block(
    tree.filter((a) => !isFunction(a)),
    1,
    'pure tt'
  );
  const source = [rocqRuntime];
  if (ctx.real) {
    source.push(rocqReals, '');
  }
  if (ctx.host) {
    source.push('Load common_library_io.', '');
  }
  source.push(
    ...ctx.helpers.values(),
    ...definitions,
    `Definition main${ctx.host ? ' (_ : unit)' : ''} : Action unit unit := (\n${main}).`,
    ctx.host
      ? 'Extraction "extracted.ml" main.'
      : 'Eval vm_compute in run main.',
    ''
  );
  return source.join('\n');
}
