// A Scala source in the common syntax of both registered editions.
// Render the independent Python recipe, including loops that exit early.
export function scalaType(type) {
  if (type.endsWith('[]')) {
    return `Array[${scalaType(type.slice(0, -2))}]`;
  }
  return type === 'int' ? 'Long' : type[0].toUpperCase() + type.slice(1);
}

export function scalaIndex(index, value) {
  const s = value(index);
  return index[0] === 'number' ? s.replace(/L$/u, '') : `${s}.toInt`;
}

function exits(rows) {
  const loops = [];
  const bindings = new Map();
  for (const [index, [depth, key]] of rows.entries()) {
    while (loops.length && loops.at(-1).depth >= depth) {
      loops.pop();
    }
    if (key === 'while' || key === 'for') {
      loops.push({ depth, index });
    }
    if (key === 'break-loop') {
      const loop = loops.at(-1).index;
      const binding = `exitLoop${loop}`;
      bindings.set(loop, binding);
      bindings.set(index, binding);
    }
  }
  return bindings;
}

export function scalaProgram(rows, { value, spelling, helpers }) {
  const mutable = new Set(
    rows.filter(([, k]) => k === 'assign').map(([, , a]) => value(a.name))
  );
  const bindings = exits(rows);
  const lines = ['object Main {'];
  const pending = [];
  const write = (line) =>
    lines.push('  '.repeat(1 + pending.reduce((n, d) => n + d, 0)) + line);
  const close = (depth) => {
    while (pending.length > depth) {
      const blocks = pending.pop();
      for (let n = blocks - 1; n >= 0; n--) {
        write(`${'  '.repeat(n)}}`);
      }
    }
  };
  const args = rows.some((r) =>
    JSON.stringify(r).includes('"process-arguments"')
  );
  function method(a) {
    const copies = [];
    const params = (a.parameters?.[1] ?? []).map((p) => {
      const id = value(p);
      if (mutable.has(id)) {
        copies.push(`var ${id}: ${spelling(p)} = initial${id}`);
        return `initial${id}: ${spelling(p)}`;
      }
      return `${id}: ${spelling(p)}`;
    });
    write(
      `def ${value(a.name)}(${params.join(', ')}): ${spelling(a.name)} = {`
    );
    pending.push(1);
    copies.forEach(write);
  }
  function control(key, a, index) {
    const binding = bindings.get(index);
    if (binding) {
      write('_root_.scala.Predef.locally {');
      write(`  val ${binding} = new _root_.scala.util.control.Breaks`);
      write(`  ${binding}.breakable {`);
    }
    const indent = binding ? '    ' : '';
    if (key === 'for') {
      const first =
        value(a.start).replace(/L$/u, '') +
        (a.start[0] === 'number' ? 'L' : '');
      const last = value(a.end ?? a.last[1].left);
      write(`${indent}for (${value(a.variable)} <- ${first} until ${last}) {`);
    } else if (key === 'else') {
      write('else {');
    } else {
      write(`${indent}${key} (${value(a.condition)}) {`);
    }
    pending.push(binding ? 3 : 1);
  }
  function statement(key, a, index) {
    switch (key) {
      case 'declare': {
        const id = value(a.name);
        return `${mutable.has(id) ? 'var' : 'val'} ${id}: ${spelling(a.name)} = ${value(a.value)}`;
      }
      case 'assign':
        return `${value(a.name)} = ${value(a.value)}`;
      case 'set-element':
        return `${value(a.name)}(${scalaIndex(a.index, value)}) = ${value(a.value)}`;
      case 'evaluate':
        return value(a.expression);
      case 'return-value':
        return `return ${value(a.value)}`;
      case 'print-line':
        return `println(${value(a.value)})`;
      case 'print':
        return `print(${value(a.value)})`;
      case 'break-loop':
        return `${bindings.get(index)}.break()`;
      default:
        throw new Error(`Unsupported Scala statement ${key}`);
    }
  }
  let main = 0;
  for (const [index, [depth, key, a]] of rows.entries()) {
    close(depth + main);
    if (key === 'function' || key === 'function-without-parameters') {
      method(a);
      continue;
    }
    if (!depth && !main) {
      main = 1;
      write(
        `def main(${args ? 'utNativeArgs' : 'args'}: Array[String]): Unit = {`
      );
      pending.push(1);
      if (args) {
        write('CommonLibrary.setProcessArguments(utNativeArgs)');
      }
    }
    if (['for', 'while', 'if', 'else'].includes(key)) {
      control(key, a, index);
    } else {
      write(statement(key, a, index));
    }
  }
  close(0);
  lines.splice(1, 0, ...helpers.values());
  return [...lines, '}', ''].join('\n');
}
