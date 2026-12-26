import { walk } from '../../meta/tree.js';

// A Kova taskgroup waits when its block closes. Only batch adjacent launches
// of pure integer functions so that the earlier wait cannot reorder I/O.
function launches(program) {
  const wrappers = new Set(
    program.functions
      .filter((f) => {
        const [s, more] = f.body.statements;
        return (
          !more &&
          !f.parameters.length &&
          s?.kind === 'Return' &&
          s.value?.kind === 'ThreadStart'
        );
      })
      .map((f) => f.name)
  );
  const start = (v) =>
    v?.kind === 'ThreadStart' || (v?.kind === 'Call' && wrappers.has(v.callee));
  const group = (s) => s.kind === 'Declaration' && !s.mutable && start(s.value);
  let count = wrappers.size + program.main.statements.filter(group).length;
  walk(program, (v) => {
    if (start(v)) {
      count--;
    }
    if (v.kind === 'ThreadStart') {
      const f = program.functions.find(
        (item) => item.name === v.arguments[0].name
      );
      if (!f || f.stdio || f.fs || f.argv || f.net) {
        throw new Error('Kova needs a pure named worker');
      }
    }
  });
  if (count) {
    throw new Error('Kova requires worker declarations in main');
  }
  return group;
}

export function workerBody(e, program) {
  const group = launches(program);
  const items = program.main.statements;
  for (let i = 0; i < items.length;) {
    if (!group(items[i])) {
      e.statement(items[i++]);
      continue;
    }
    const first = i;
    while (i < items.length && group(items[i])) {
      e.line(`let ${items[i++].name}: UtThreadHandle`);
    }
    e.line('taskgroup (io) {');
    e.depth++;
    for (const s of items.slice(first, i)) {
      e.line(`${s.name} = spawn ${e.expression(s.value)}`);
    }
    e.depth--;
    e.line('}');
  }
}

function taskGroup(ts, begin, matches) {
  let i = begin;
  const names = [];
  while (
    matches(ts, i, 'let') &&
    ts[i + 1]?.type === 'name' &&
    matches(ts, i + 2, ':', 'UtThreadHandle') &&
    ts[i + 4]?.type === 'newline'
  ) {
    names.push(ts[i + 1]);
    i += 5;
  }
  if (
    !names.length ||
    !matches(ts, i, 'taskgroup', '(', 'io', ')', '{') ||
    ts[i + 5]?.type !== 'newline'
  ) {
    return;
  }
  return spawned(ts, begin, matches, names, i + 6);
}
function spawned(ts, begin, matches, names, i) {
  const body = [];
  for (const name of names) {
    if (
      !matches(ts, i, name.value, '=', 'spawn') ||
      ts[i + 3]?.type !== 'name' ||
      !matches(ts, i + 4, '(')
    ) {
      return;
    }
    const end = i + (ts[i + 5]?.type === 'name' ? 6 : 5);
    if (!matches(ts, end, ')') || ts[end + 1]?.type !== 'newline') {
      return;
    }
    body.push(ts[begin], name, ts[i + 1], ...ts.slice(i + 3, end + 2));
    i = end + 2;
  }
  if (matches(ts, i, '}')) {
    return { body, end: i };
  }
}
export function taskTokens(ts, matches) {
  const out = [];
  for (let i = 0; i < ts.length; i++) {
    const group = taskGroup(ts, i, matches);
    if (group) {
      out.push(...group.body);
      i = group.end;
    } else {
      out.push(ts[i]);
    }
  }
  return out;
}
