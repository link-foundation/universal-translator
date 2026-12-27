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
  WriteFile: ['fs'],
  ReadFileBytes: ['fs'],
  WriteFileBytes: ['fs'],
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
          item.kind === 'Call' ? required.get(item.callee) : host[item.kind];
        for (const k of used ?? []) {
          needs.add(k);
        }
      });
      changed ||= before !== needs.size;
    }
  }
  return rewrite(program, (item) => {
    const needs =
      item.kind === 'Call'
        ? required.get(item.callee)
        : item.kind === 'Function' && required.get(item.name);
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
      args.unshift('io: std::Io');
      result += ' !std::IoError';
    }
  }
  return `fn ${f.name}(${args.join(', ')})${result} {`;
}
export function capabilityCall(e, item) {
  if (!io(item) && !item.argv) {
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
    args.unshift('io');
  }
  return `${io(item) ? 'try ' : ''}${item.callee}(${args.join(', ')})`;
}

// Only remove an injected call argument when the matching function declares
// that capability, so an ordinary variable called io remains visible.
function capabilityParameters(tokens, i, matches) {
  const io = matches(tokens, i, 'io', ':', 'std', '::', 'Io');
  let end = io ? i + 5 : i;
  if (io && matches(tokens, end, ',')) {
    end++;
  }
  const argv = matches(tokens, end, 'ut_args', ':', '[', ']', 'String');
  if (argv) {
    end += 5;
    if (matches(tokens, end, ',')) {
      end++;
    }
  }
  return { end, io, argv };
}
function declarations(tokens, id, matches, closing, skip) {
  const routine = (i) =>
    matches(tokens, i, 'fn') &&
    matches(tokens, i + 2, '(') &&
    !matches(tokens, i + 1, 'main');
  const functions = new Map();
  for (let i = 0; i < tokens.length; i++) {
    if (!routine(i)) {
      continue;
    }
    const end = closing(tokens, i + 2);
    const name = tokens[i + 1].value;
    if (id === 'blood') {
      const needs = end + (matches(tokens, end + 1, '->') ? 3 : 1);
      if (matches(tokens, needs, 'needs', '{')) {
        functions.set(name, {});
      }
      continue;
    }
    const params = capabilityParameters(tokens, i + 3, matches);
    if (!params.io && !params.argv) {
      continue;
    }
    const suffix = end + (matches(tokens, end + 1, '!') ? 1 : 2);
    if (params.io && !matches(tokens, suffix, '!', 'std', '::', 'IoError')) {
      continue;
    }
    functions.set(name, params);
    for (let j = i + 3; j < params.end; j++) {
      skip.add(j);
    }
    if (params.io) {
      for (let j = suffix; j < suffix + 4; j++) {
        skip.add(j);
      }
    }
  }
  return functions;
}
function stripCall(tokens, i, params, matches, skip) {
  let start = i + 2;
  if (params.io) {
    if (!matches(tokens, i - 1, 'try') || !matches(tokens, start, 'io')) {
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
    skip.add(i - 1);
  }
  for (let j = i + 2; j < start; j++) {
    skip.add(j);
  }
}
export function capabilityTokens(tokens, id, matches, closing) {
  const skip = new Set();
  const functions = declarations(tokens, id, matches, closing, skip);
  for (let i = 0; i < tokens.length; i++) {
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
      stripCall(tokens, i, params, matches, skip);
    }
  }
  return tokens.filter((_, i) => !skip.has(i));
}
