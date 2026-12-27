import { isPathOperation } from '../runtime-operations.js';
import { rewrite, walk } from '../../meta/tree.js';

// Include indirect effects, including those reached through mutual recursion.
const effects = {
  ThreadStart: ['threads'],
  TcpListen: ['net', 'decode'],
  TcpConnect: ['net', 'decode'],
  TcpAccept: ['net'],
  TcpReceive: ['net', 'decode'],
  TcpSend: ['net'],
  RandomBelow: ['random'],
  Print: ['stdio'],
  PrintError: ['stdio'],
  ReadByte: ['stdio'],
  WriteByte: ['stdio'],
  ReadLine: ['stdio', 'decode'],
  ReadCharacter: ['stdio', 'decode'],
  ReadFile: ['fs', 'decode'],
  ReadFileLines: ['fs', 'decode'],
  ProcessArguments: ['argv'],
};
export function scalarIO(program, id) {
  if (!['kova', 'blood'].includes(id) || !program.functions.length) {
    return program;
  }
  const host =
    id === 'blood'
      ? { ...effects, TcpClose: ['net'], TcpLocalPort: ['net'] }
      : { ...effects, ThreadStart: [] };
  const required = new Map(program.functions.map((f) => [f.name, new Set()]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of program.functions) {
      const needs = required.get(f.name);
      const before = needs.size;
      walk(f.body, (item) => {
        const used =
          item.kind === 'Call'
            ? required.get(item.callee)
            : (host[item.kind] ?? (isPathOperation(item.kind) ? ['fs'] : []));
        for (const k of used ?? []) {
          needs.add(k);
        }
      });
      changed ||= before !== needs.size;
    }
  }
  // Only attach when no injected capability precedes the collection.
  const methods = new Set(
    program.functions
      .filter(
        (f) =>
          id === 'kova' &&
          f.parameters[0]?.type === 'map' &&
          !required.get(f.name).has('argv')
      )
      .map((f) => f.name)
  );
  return rewrite(program, (item) => {
    const name =
      item.kind === 'Call'
        ? item.callee
        : item.kind === 'Function' && item.name;
    if (methods.has(name)) {
      item = { ...item, attached: true };
    }
    const needs = required.get(name);
    return needs?.size
      ? { ...item, ...Object.fromEntries([...needs].map((k) => [k, true])) }
      : item;
  });
}
function io(item) {
  return item.random || item.stdio || item.fs || item.net || item.threads;
}
function bloodEffects(f) {
  return [
    f.random && 'std.sys.Random',
    f.stdio && 'std.sys.Stdio',
    f.fs && 'std.sys.Fs',
    f.net && 'std.sys.Net',
    f.threads && 'std.sys.Threads',
    f.argv && 'std.sys.Env',
  ].filter(Boolean);
}
export function signature(id, f, args, result) {
  if (id === 'blood' && (io(f) || f.argv)) {
    const needs = bloodEffects(f);
    const fails = [
      io(f) && 'std.sys.IoError',
      (f.argv || f.decode) && 'std.Malformed',
    ].filter(Boolean);
    result += ` needs { ${needs.join(', ')} } fails { ${fails.join(', ')} }`;
  }
  if (id === 'kova') {
    if (f.argv) {
      args.unshift('ut_args: []String');
    }
    if (io(f)) {
      args.push('io: std::Io');
      result += ' !std::IoError';
    }
    if (f.attached) {
      const operator = f.parameters[0].writable ? '->' : '.';
      return `fn (${args.shift()})${operator}${f.name}(${args.join(', ')})${result} {`;
    }
  }
  return `fn ${f.name}(${args.join(', ')})${result} {`;
}
export function capabilityCall(e, item) {
  if (!io(item) && !item.argv && !item.receiverOperator) {
    return undefined;
  }
  const args = item.arguments.map((arg) => e.expression(arg));
  if (e.id === 'blood') {
    return `${item.callee}(${args.join(', ')})?`;
  }
  if (item.argv) {
    args.unshift('ut_args');
  }
  if (io(item)) {
    args.push('io');
  }
  const target = item.receiverOperator
    ? args.shift() + item.receiverOperator
    : '';
  const call = `${io(item) ? 'try ' : ''}${target}${item.callee}(${args.join(', ')})`;
  // A leading try unwraps the entire method chain unless grouped.
  return io(item) && item.asReceiver ? `(${call})` : call;
}

// Only remove an injected call argument when the matching function declares
// that capability, so an ordinary variable called io remains visible.
function capabilityParameters(tokens, i, close, matches) {
  const leading = matches(tokens, i, 'io', ':', 'std', '::', 'Io');
  let end = leading ? i + 5 : i;
  if (leading && matches(tokens, end, ',')) {
    end++;
  }
  const argv = matches(tokens, end, 'ut_args', ':', '[', ']', 'String');
  if (argv) {
    end += 5;
    if (matches(tokens, end, ',')) {
      end++;
    }
  }
  const trailing =
    !leading &&
    close >= i + 6 &&
    matches(tokens, close - 6, ',', 'io', ':', 'std', '::', 'Io');
  return { end, io: leading || trailing, trailing, argv };
}
function stripParameters(tokens, i, end, matches, functions, skip) {
  const params = capabilityParameters(tokens, i + 3, end, matches);
  if (!params.io && !params.argv) {
    return;
  }
  const suffix =
    end +
    (matches(tokens, end + 1, 'List', '<')
      ? 5
      : matches(tokens, end + 1, '!')
        ? 1
        : 2);
  if (params.io && !matches(tokens, suffix, '!', 'std', '::', 'IoError')) {
    return;
  }
  functions.set(tokens[i + 1].value, params);
  for (let j = i + 3; j < params.end; j++) {
    skip.add(j);
  }
  if (params.trailing) {
    for (let j = end - 6; j < end; j++) {
      skip.add(j);
    }
  }
  if (params.io) {
    for (let j = suffix; j < suffix + 4; j++) {
      skip.add(j);
    }
  }
}
function declarations(tokens, id, matches, closing, skip) {
  const functions = new Map();
  for (let fn = 0; fn < tokens.length; fn++) {
    if (!matches(tokens, fn, 'fn')) {
      continue;
    }
    const i =
      id === 'kova' && matches(tokens, fn + 1, '(')
        ? closing(tokens, fn + 1) + 1
        : fn;
    if (!matches(tokens, i + 2, '(') || matches(tokens, i + 1, 'main')) {
      continue;
    }
    const end = closing(tokens, i + 2);
    const name = tokens[i + 1].value;
    if (id === 'blood') {
      const needs =
        end +
        (matches(tokens, end + 1, '->', 'Vec', '<')
          ? 6
          : matches(tokens, end + 1, '->')
            ? 3
            : 1);
      if (matches(tokens, needs, 'needs', '{')) {
        functions.set(name, {});
      }
      continue;
    }
    stripParameters(tokens, i, end, matches, functions, skip);
  }
  return functions;
}
function stripCall(tokens, i, params, { matches, closing }, skip, attempt) {
  let start = i + 2;
  if (params.io && attempt === undefined) {
    return;
  }
  if (params.io && !params.trailing) {
    if (!matches(tokens, start, 'io')) {
      return;
    }
    start += matches(tokens, start + 1, ',') ? 2 : 1;
  }
  if (params.argv) {
    if (!matches(tokens, start, 'ut_args')) {
      return;
    }
    start += matches(tokens, start + 1, ',') ? 2 : 1;
  }
  if (params.io) {
    if (params.trailing) {
      const end = closing(tokens, i + 1);
      if (!matches(tokens, end - 2, ',', 'io')) {
        return;
      }
      skip.add(end - 2);
      skip.add(end - 1);
    }
    skip.add(attempt);
  }
  for (let j = i + 2; j < start; j++) {
    skip.add(j);
  }
}
export function attemptedMethod(tokens, method, matches, closing) {
  if (matches(tokens, method, '(')) {
    method = closing(tokens, method);
  }
  while (method < tokens.length) {
    const next = matches(tokens, method + 1, '(')
      ? closing(tokens, method + 1) + 1
      : method + 1;
    if (!matches(tokens, next, '.') && !matches(tokens, next, '->')) {
      break;
    }
    method = next + 1;
  }
  return method;
}
export function capabilityTokens(tokens, id, matches, closing) {
  const skip = new Set();
  const functions = declarations(tokens, id, matches, closing, skip);
  const attempts = new Map();
  for (let i = 0; i < tokens.length; i++) {
    // A temporary receiver may itself be a chain of calls.
    if (id === 'kova' && matches(tokens, i, 'try')) {
      attempts.set(attemptedMethod(tokens, i + 1, matches, closing), i);
    }
    const params = functions.get(tokens[i].value);
    if (
      !params ||
      matches(tokens, i - 1, 'fn') ||
      !matches(tokens, i + 1, '(')
    ) {
      continue;
    }
    if (id === 'blood') {
      const after = closing(tokens, i + 1) + 1;
      if (matches(tokens, after, '?')) {
        skip.add(after);
      }
    } else {
      stripCall(tokens, i, params, { matches, closing }, skip, attempts.get(i));
    }
  }
  return tokens.filter((_, i) => !skip.has(i));
}
