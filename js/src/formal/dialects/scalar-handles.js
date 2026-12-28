import { rewrite, walk } from '../../meta/tree.js';

// Only close and join take a handle from the caller. Kova additionally
// requires a mutable borrow for reads, writes and accepting a connection.
function passing(id, methods, item) {
  if (item.kind === 'Call') {
    return methods.get(item.callee);
  }
  if (
    item.kind === 'TcpClose' ||
    (item.kind === 'ThreadJoin' && id === 'blood')
  ) {
    return [id === 'blood' ? 'move' : 'own'];
  }
  if (
    id === 'kova' &&
    ['TcpSend', 'TcpAccept', 'TcpReceive'].includes(item.kind)
  ) {
    return ['mut'];
  }
}

function modes(id, methods, body) {
  const variables = new Map();
  walk(body, (item) => {
    passing(id, methods, item)?.forEach((mode, i) => {
      const arg = item.arguments[i];
      if (
        mode &&
        arg?.kind === 'Name' &&
        (mode !== 'mut' || !variables.has(arg.name))
      ) {
        variables.set(arg.name, mode);
      }
    });
  });
  return variables;
}

export function scalarHandles(program, id) {
  if (!['blood', 'kova'].includes(id)) {
    return program;
  }
  const methods = new Map();
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of program.functions) {
      const variables = modes(id, methods, f.body);
      const args = f.parameters.map((p) => variables.get(p.name));
      if (args.some((mode, i) => mode !== methods.get(f.name)?.[i])) {
        changed = true;
        methods.set(f.name, args);
      }
    }
  }
  const prepare = (body) => {
    const variables = modes(id, methods, body);
    return rewrite(body, (item) => {
      if (
        item.kind === 'Declaration' &&
        variables.has(item.name) &&
        id === 'kova'
      ) {
        return { ...item, mutable: true };
      }
      const args = passing(id, methods, item);
      if (!args) {
        return item;
      }
      return {
        ...item,
        arguments: item.arguments.map((arg, i) =>
          args[i] && arg.kind === 'Name'
            ? { ...arg, name: `${args[i]} ${arg.name}` }
            : arg
        ),
      };
    });
  };
  return {
    ...program,
    main: prepare(program.main),
    functions: program.functions.map((f) => ({
      ...f,
      body: prepare(f.body),
      parameters: f.parameters.map((p, i) => ({
        ...p,
        handleMode: methods.get(f.name)?.[i],
      })),
    })),
  };
}

const handleTypes = [
  ['UtThreadHandle'],
  ['std', '.', 'sys', '.', 'Thread', '<', 'i64', '>'],
  ['std', '.', 'os', '.', 'Fd'],
  ['net', '::', 'Connection'],
  ['net', '::', 'Listener'],
];
export function handleTokens(tokens, id, matches, word) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const previous = tokens[i - 1]?.value;
    if (
      ['(', ':', ','].includes(previous) &&
      tokens[i + 1]?.type === 'name' &&
      ((id === 'blood' && matches(tokens, i, 'move')) ||
        (id === 'kova' && matches(tokens, i, 'own')))
    ) {
      continue;
    }
    const type =
      [':', ')', '->', 'mut', 'own'].includes(previous) &&
      handleTypes.find((parts) => matches(tokens, i, ...parts));
    if (type) {
      // Like UtCollection, the operation contracts recover the exact type.
      out.push(word(t, 'i64'));
      i += type.length - 1;
    } else {
      out.push(t);
    }
  }
  return out;
}
