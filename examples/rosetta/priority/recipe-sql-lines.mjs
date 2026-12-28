// Compile one pure line helper into a scalar SQLite query. Inside a
// filter, refer to the outer row so SQLite cannot cache the first result.
const ops = new Map([
  ['add', '+'],
  ['subtract', '-'],
  ['multiply', '*'],
  ['equal', '='],
  ['not-equal', '<>'],
  ['greater', '>'],
  ['less', '<'],
  ['less-or-equal', '<='],
  ['greater-or-equal', '>='],
  ['and', 'AND'],
  ['or', 'OR'],
  ['remainder', '%'],
]);
function check(ok) {
  if (!ok) {
    throw new RangeError('Unsupported line scanner');
  }
}
const is = (term, kind, value) => term?.[0] === kind && term[1] === value;
function writes(body, key) {
  return body.some((item) => item.name?.[1] === key || writes(item.body, key));
}

function checkDecrement(first, id) {
  check(
    first?.kind === 'assign' &&
      !first.body.length &&
      is(first.name, 'name', id) &&
      first.value[0] === 'subtract'
  );
  const step = first.value[1];
  check(is(step.left, 'name', id) && is(step.right, 'number', '1'));
}

class Stream {
  columns = [];
  rows = [];
  blocks = 0;
  emit(row) {
    check(this.rows.length < 128);
    this.rows.push(row);
    return row;
  }
  column(type) {
    check(this.columns.length < 16);
    const key = `${type}_slot${this.columns.length}`;
    this.columns.push(key);
    return key;
  }
  bind(scope, [kind, id], type) {
    check(kind === 'name' && !scope.has(id));
    const key = this.column(type);
    scope.set(id, key);
    return key;
  }
  term([kind, a], scope, depth = 0) {
    check(depth < 28);
    const sub = (item) => this.term(item, scope, depth + 1);
    if (kind === 'name') {
      const key = scope.get(a);
      if (typeof key === 'number') {
        return ['i', String(key)];
      }
      check(typeof key === 'string');
      return [key[0], key];
    }
    if (kind === 'number') {
      check(/^(?:0|-?[1-9]\d*)$/u.test(a) && Number.isSafeInteger(Number(a)));
      return ['i', a];
    }
    if (kind === 'text') {
      if (/^[\0\t\r\n]$/u.test(a)) {
        return ['t', `char(${a.codePointAt(0)})`];
      }
      check(!/[\r\n\0]/u.test(a));
      return ['t', `'${a.replaceAll("'", "''")}'`];
    }
    if (kind === 'element') {
      return ['i', this.element(a.array, a.index, scope)];
    }
    if (kind === 'call') {
      const args = a.arguments[1].map(sub);
      if (is(a.callee, 'name', 'scalar-slice')) {
        check(args.map(([t]) => t).join('') === 'tii');
        return ['t', `ut_scalar_slice(${args.map(([, v]) => v).join(', ')})`];
      }
      const length = is(a.callee, 'name', 'scalar-length');
      check(length || is(a.callee, 'name', 'scalar-at'));
      check(args.map(([t]) => t).join('') === (length ? 't' : 'ti'));
      return length
        ? ['i', `ut_scalar_length(${args[0][1]})`]
        : ['t', `ut_scalar_at(${args[0][1]}, ${args[1][1]})`];
    }
    if (kind === 'negate') {
      const [type, value] = sub(a.operand);
      check(type === 'i');
      return ['i', `(0 - ${value})`];
    }
    return this.binary(kind, a, sub);
  }
  binary(kind, a, sub) {
    check(ops.has(kind));
    const [type, left] = sub(a.left);
    const [other, right] = sub(a.right);
    check(type === other);
    const op = ops.get(kind);
    if (op === 'AND' || op === 'OR') {
      check(type === 'b');
      return ['b', `(${left} ${op} ${right})`];
    }
    if (op === '%') {
      check(/^[1-9]\d*$/u.test(right));
    }
    const arithmetic = ['+', '-', '*', '%'].includes(op);
    if (type === 't') {
      check(['=', '<>'].includes(op));
      return ['b', `(ut_compare(${left}, ${right}) ${op} 0)`];
    }
    check(type === 'i');
    return [arithmetic ? 'i' : 'b', `(${left} ${op} ${right})`];
  }
  branch(test, body) {
    const row = this.emit({ test });
    body();
    row.next = this.rows.length;
  }
  // Snapshot a positive countdown. When the only step is conditional
  // decrement, a failed test leaves its operands unchanged for all
  // remaining passes. No expression in the helper can consume input.
  countdown({ condition, body }, scope, visit, previous) {
    const guarded = condition[0] === 'and';
    const test = guarded ? condition[1].left : condition;
    const { left, right } = test[1];
    check(
      test[0] === 'greater' && is(right, 'number', '0') && left[0] === 'name'
    );
    const [first, ...rest] = body;
    const id = left[1];
    // Bound passes by the current input size or a small literal, never
    // by an accumulated value or a product of user-supplied integers.
    check(previous?.kind === 'declare' && is(previous.name, 'name', id));
    const [source, arg] = previous.value;
    check(
      (source === 'number' && Number(arg) <= 1024) ||
        (source === 'call' && is(arg.callee, 'name', 'scalar-length'))
    );
    checkDecrement(first, id);
    check(guarded ? !rest.length : !writes(rest, id));
    const [type, initial] = this.term(left, scope);
    check(type === 'i');
    const bound = this.column('i');
    const index = this.column('i');
    this.emit({ key: bound, value: initial });
    this.emit({ key: index, value: '0' });
    const start = this.rows.length;
    this.branch(`(${index} < ${bound})`, () => {
      if (guarded) {
        const [sort, guard] = this.term(condition[1].right, scope);
        check(sort === 'b');
        this.branch(guard, () => visit(body));
      } else {
        visit(body);
      }
      this.emit({ key: index, value: `(${index} + 1)`, next: start });
    });
  }
  element(array, index, scope) {
    const slots = scope.get(array[1]);
    const [type, position] = this.term(index, scope);
    check(
      array[0] === 'name' &&
        Array.isArray(slots) &&
        type === 'i' &&
        /^\d+$/u.test(position) &&
        slots[position]
    );
    return slots[position];
  }
  array(item, scope) {
    const [kind, name] = item.name;
    const values = item.value[1].elements[1];
    check(kind === 'name' && !scope.has(name) && values.length <= 8);
    const slots = values.map((value) => {
      const [type, initial] = this.term(value, scope);
      check(type === 'i');
      const key = this.column(type);
      this.emit({ key, value: initial });
      return key;
    });
    scope.set(name, slots);
  }
  counted(item, parent, depth) {
    const { variable, body, start, last } = item;
    const scope = new Map(parent);
    check(
      variable[0] === 'name' &&
        !scope.has(variable[1]) &&
        !writes(body, variable[1])
    );
    const [type, initial] = this.term(start, scope);
    check(type === 'i');
    if (item.kind === 'for-stepped') {
      // Turn a backwards traversal into a forward counter over a snapshot.
      check(is(item.step, 'number', '-1') && item.end[0] === 'number');
      const [, end] = this.term(item.end, scope);
      const bound = this.column('i');
      this.emit({ key: bound, value: initial });
      const index = this.column('i');
      this.emit({ key: index, value: '0' });
      const loop = this.rows.length;
      this.branch(`(${index} < (${bound} - ${end}))`, () => {
        this.emit({
          key: this.bind(scope, variable, 'i'),
          value: `(${bound} - ${index})`,
        });
        this.block(body, scope, depth + 1);
        this.emit({ key: index, value: `(${index} + 1)`, next: loop });
      });
      return;
    }
    check(
      !item.step && last[0] === 'subtract' && is(last[1].right, 'number', '1')
    );
    const [other, limit] = this.term(last[1].left, scope);
    check(other === 'i');
    if (/^\d+$/u.test(initial) && /^\d+$/u.test(limit) && Number(limit) <= 12) {
      // Resolve short fixed table indices and positive divisors statically.
      for (let i = Number(initial); i < Number(limit); i++) {
        this.block(body, new Map(scope).set(variable[1], i), depth + 1);
      }
      return;
    }
    const bound = this.column('i');
    this.emit({ key: bound, value: limit });
    const key = this.bind(scope, variable, 'i');
    this.emit({ key, value: initial });
    const loop = this.rows.length;
    this.branch(`(${key} < ${bound})`, () => {
      this.block(body, scope, depth + 1);
      this.emit({ key, value: `(${key} + 1)`, next: loop });
    });
  }
  block(items, scope, depth = 0) {
    check(depth < 15 && items.length && ++this.blocks <= 256);
    const visit = (body) => this.block(body, new Map(scope), depth + 1);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'return-value') {
        const [type, value] = this.term(item.value, scope);
        check(!item.body.length && this.filter && type === 'i');
        this.emit({ value, returns: true });
      } else if (item.kind === 'for' || item.kind === 'for-stepped') {
        this.counted(item, scope, depth);
      } else if (item.kind === 'while') {
        this.countdown(item, scope, visit, items[i - 1]);
      } else if (item.kind === 'if') {
        const [type, test] = this.term(item.condition, scope);
        check(type === 'b');
        const alternate = items[i + 1];
        if (alternate?.kind === 'else') {
          // Remember the choice even if a branch changes the operands.
          const flag = this.column('i');
          this.emit({ key: flag, value: '0' });
          this.branch(test, () => {
            this.emit({ key: flag, value: '1' });
            visit(item.body);
          });
          this.branch(`(${flag} = 0)`, () => visit(alternate.body));
          i++;
        } else {
          this.branch(test, () => visit(item.body));
        }
      } else {
        this.update(item, scope);
      }
    }
  }
  update(item, scope) {
    check(!item.body.length);
    if (item.kind === 'declare' && item.value[0] === 'array') {
      this.array(item, scope);
    } else if (item.kind === 'set-element') {
      const key = this.element(item.name, item.index, scope);
      const [type, value] = this.term(item.value, scope);
      check(type === 'i');
      this.emit({ key, value });
    } else {
      check(['declare', 'assign'].includes(item.kind));
      const [type, value] = this.term(item.value, scope);
      const key =
        item.kind === 'declare'
          ? this.bind(scope, item.name, type)
          : scope.get(item.name[1]);
      check(
        type !== 'b' &&
          key?.[0] === type &&
          key !== value &&
          key !== this.parameter
      );
      this.emit({ key, value });
    }
  }
  render(table, helper = false) {
    const head = ['ut_pc', 'ut_row', ...this.columns];
    const seed = [
      0,
      'NULL',
      ...this.columns.map((_, i) =>
        helper && i === 0 ? (this.filter ?? 'ut_read_line()') : 'NULL'
      ),
    ];
    const rows = this.rows.map(
      ({ key, value, test, next, returns, fragment }, i) => {
        const pc = test
          ? `CASE WHEN ${test} THEN ${i + 1} ELSE ${next} END`
          : returns
            ? this.rows.length
            : (next ?? i + 1);
        const output =
          key || test || !value
            ? 'NULL'
            : helper
              ? value
              : `${fragment ? 'ut_write' : 'ut_emit'}(${value})`;
        const state = [
          pc,
          output,
          ...this.columns.map((col) => (col === key ? value : col)),
        ];
        return `  UNION ALL SELECT ${state.join(', ')} FROM ${table} WHERE ut_pc = ${i}`;
      }
    );
    return [
      `WITH RECURSIVE ${table}(${head.join(', ')}) AS (`,
      `  VALUES (${seed.join(', ')})`,
      ...rows,
      `) SELECT ut_row FROM ${table} WHERE ut_row IS NOT NULL`,
    ].join('\n');
  }
}

function scan(stream, fn, inline) {
  const scope = new Map();
  check(fn.parameters?.[1].length === 1);
  const param = stream.bind(scope, fn.parameters[1][0], 't');
  stream.parameter = param;
  if (inline) {
    stream.emit({ key: param, value: 'ut_read_line()' });
  }
  const result = fn.body.at(-1);
  check(result?.kind === 'return-value' && !result.body.length);
  stream.block(fn.body.slice(0, -1), scope);
  const [type, value] = stream.term(result.value, scope);
  check(type !== 'b');
  stream.emit({ value });
  return type;
}

function scanner(fn) {
  const stream = new Stream();
  const type = scan(stream, fn, false);
  return [type, `(${stream.render(`fn_${type}_scan`, true)})`];
}

function lineCall(term, functions) {
  check(term?.[0] === 'call');
  const { callee, arguments: args } = term[1];
  check(
    callee[0] === 'name' &&
      functions.has(callee[1]) &&
      args[1].length === 1 &&
      args[1][0][0] === 'read-line'
  );
  return functions.get(callee[1]);
}

function checkCount(loop, name, functions) {
  if (loop.kind === 'while') {
    const step = loop.body[1];
    const [op, test] = loop.condition;
    check(
      op === 'greater' &&
        is(test.left, 'name', name) &&
        is(test.right, 'number', '0')
    );
    check(loop.body.length === 2);
    checkDecrement(step, name);
    return;
  }
  check(
    loop.kind === 'for' &&
      loop.variable?.[0] === 'name' &&
      !functions.has(loop.variable[1]) &&
      !loop.step &&
      is(loop.start, 'number', '0') &&
      loop.last?.[0] === 'subtract' &&
      loop.body.length === 1
  );
  const { left, right } = loop.last[1];
  check(is(left, 'name', name) && is(right, 'number', '1'));
}

function countedOutput(header, loop, functions) {
  check(header.kind === 'declare' && !header.body.length);
  const fn = lineCall(header.value, functions);
  const [type, value] = scanner(fn);
  check(type === 'i');
  const stream = new Stream();
  const limit = stream.bind(new Map(), header.name, type);
  stream.emit({ key: limit, value });
  const name = header.name[1];
  check(!functions.has(name));
  checkCount(loop, name, functions);
  const [output] = loop.body;
  // The final loop cannot expose the counter. Emit exactly one direct
  // read on each pass, even when successive records have identical text.
  const index = stream.column('i');
  stream.emit({ key: index, value: '0' });
  const start = stream.rows.length;
  stream.branch(`(${index} < ${limit})`, () => {
    check(!output.body.length);
    if (output.kind === 'print-line') {
      scan(stream, lineCall(output.value, functions), true);
    } else {
      check(output.kind === 'evaluate');
      const writer = lineCall(output.expression, functions);
      const [print] = writer.body;
      check(
        writer.parameters?.[1].length === 1 &&
          writer.body.length === 1 &&
          print.kind === 'print-line' &&
          !print.body.length &&
          is(print.value, 'name', writer.parameters[1][0][1])
      );
      stream.emit({ value: 'ut_read_line()' });
    }
    stream.emit({ key: index, value: `(${index} + 1)`, next: start });
  });
  return `${stream.render('ut_stream')};\n`;
}

function streamBody(header, loop, read) {
  check(
    header.kind === 'declare' &&
      !header.body.length &&
      header.value[0] === read &&
      loop.kind === 'while'
  );
  const id = header.name[1];
  const [op, test] = loop.condition;
  check(
    op === 'not-equal' &&
      is(test.left, 'name', id) &&
      is(test.right, 'text', '')
  );
  const advance = loop.body.at(-1);
  check(
    loop.body.length >= 2 &&
      advance.kind === 'assign' &&
      is(advance.name, 'name', id) &&
      advance.value[0] === read &&
      !advance.body.length
  );
  return loop.body.slice(0, -1);
}

function filteredOutput(header, loop, functions) {
  check(functions.size === 1);
  const body = streamBody(header, loop, 'read-line');
  check(body.length === 1);
  const [branch] = body;
  const id = header.name[1];
  check(
    branch.kind === 'if' &&
      branch.condition[0] === 'equal' &&
      branch.body.length === 1
  );
  const [output] = branch.body;
  check(
    output.kind === 'print-line' &&
      !output.body.length &&
      is(output.value, 'name', id)
  );
  const { left, right } = branch.condition[1];
  check(left[0] === 'call' && is(right, 'number', '1'));
  const { callee, arguments: args } = left[1];
  check(
    callee[0] === 'name' &&
      id !== callee[1] &&
      args[1].length === 1 &&
      is(args[1][0], 'name', id) &&
      functions.has(callee[1])
  );
  const stream = new Stream();
  const line = stream.bind(new Map(), header.name, 't');
  const helper = new Stream();
  helper.filter = `ut_stream.${line}`;
  check(scan(helper, functions.get(callee[1]), false) === 'i');
  stream.emit({ key: line, value: 'ut_read_line()' });
  stream.branch(`(ut_compare(${line}, '') <> 0)`, () => {
    stream.branch(`((${helper.render('fn_i_scan', true)}) = 1)`, () =>
      stream.emit({ value: line })
    );
    stream.emit({ key: line, value: 'ut_read_line()' });
    stream.emit({ next: 1 });
  });
  return `${stream.render('ut_stream')};\n`;
}

function loopOutput(header, loop, functions) {
  return header.value?.[0] === 'read-line'
    ? filteredOutput(header, loop, functions)
    : countedOutput(header, loop, functions);
}

function characterOutput(main) {
  const index = main.findIndex((item) => item.value?.[0] === 'read-character');
  if (index < 0) {
    return;
  }
  const header = main[index];
  const loop = main[index + 1];
  check(loop?.kind === 'while');
  const body = streamBody(header, loop, 'read-character');
  const stream = new Stream();
  const scope = new Map();
  for (const item of main.slice(0, index)) {
    check(item.kind === 'declare');
    stream.update(item, scope);
  }
  const key = stream.bind(scope, header.name, 't');
  const value = 'ut_read_character()';
  stream.emit({ key, value });
  const start = stream.rows.length;
  const print = (item) => {
    check(['print', 'print-line'].includes(item.kind) && !item.body.length);
    const [type, expr] = stream.term(item.value, scope);
    check(type !== 'b');
    stream.emit({ value: expr, fragment: item.kind === 'print' });
  };
  stream.branch(`(ut_compare(${key}, '') <> 0)`, () => {
    if (body.length === 1 && ['print', 'print-line'].includes(body[0].kind)) {
      print(body[0]);
    } else {
      stream.block(body, new Map(scope));
    }
    stream.emit({ key, value });
    stream.emit({ next: start });
  });
  for (const item of main.slice(index + 2)) {
    print(item);
  }
  return `${stream.render('ut_stream')};\n`;
}

export function lineScript(main, functions) {
  const stream = new Stream();
  const scope = new Map();
  let helper;
  try {
    if (!functions?.size) {
      return characterOutput(main);
    }
    if (
      !main.some(
        (item) =>
          item.value?.[0] === 'read-line' ||
          item.value?.[1]?.arguments?.[1]?.[0]?.[0] === 'read-line'
      )
    ) {
      return;
    }
    if (main.length === 2 && ['for', 'while'].includes(main[1].kind)) {
      return loopOutput(main[0], main[1], functions);
    }
    check(functions.size === 1);
    for (const item of main) {
      check(!item.body.length);
      check(['declare', 'print-line'].includes(item.kind));
      const [kind] = item.value;
      let result;
      if (kind === 'read-line') {
        result = ['t', 'ut_read_line()'];
      } else if (kind === 'call') {
        const fn = lineCall(item.value, functions);
        check(!scope.has(fn.name[1]));
        helper ??= scanner(fn);
        result = helper;
      } else {
        result = stream.term(item.value, scope);
      }
      const [type, value] = result;
      check(type !== 'b');
      const key =
        item.kind === 'declare'
          ? stream.bind(scope, item.name, type)
          : undefined;
      stream.emit({ key, value });
    }
    if (helper && main.some(({ kind }) => kind === 'print-line')) {
      return `${stream.render('ut_stream')};\n`;
    }
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
  }
}
