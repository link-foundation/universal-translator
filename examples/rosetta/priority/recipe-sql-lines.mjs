// Compile one pure line helper into a scalar SQLite query. A call must be
// outside a loop, since SQLite can cache an uncorrelated subquery.
const ops = new Map([
  ['add', '+'],
  ['subtract', '-'],
  ['multiply', '*'],
  ['equal', '='],
  ['not-equal', '<>'],
  ['greater', '>'],
  ['less', '<'],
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
      check(key);
      return [key[0], key];
    }
    if (kind === 'number') {
      check(/^(?:0|-?[1-9]\d*)$/u.test(a) && Number.isSafeInteger(Number(a)));
      return ['i', a];
    }
    if (kind === 'text') {
      check(!/[\r\n\0]/u.test(a));
      return ['t', `'${a.replaceAll("'", "''")}'`];
    }
    if (kind === 'call') {
      const args = a.arguments[1].map(sub);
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
    check(ops.has(kind));
    const [type, left] = sub(a.left);
    const [other, right] = sub(a.right);
    check(type === other);
    const op = ops.get(kind);
    const arithmetic = ['+', '-', '*'].includes(op);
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
  block(items, scope, depth = 0) {
    check(depth < 15 && items.length);
    const visit = (body) => this.block(body, new Map(scope), depth + 1);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'while') {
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
        check(!item.body.length && ['declare', 'assign'].includes(item.kind));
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
  }
  render(table, helper = false) {
    const head = ['ut_pc', 'ut_row', ...this.columns];
    const seed = [
      0,
      'NULL',
      ...this.columns.map((_, i) =>
        helper && i === 0 ? 'ut_read_line()' : 'NULL'
      ),
    ];
    const rows = this.rows.map(({ key, value, test, next }, i) => {
      const pc = test
        ? `CASE WHEN ${test} THEN ${i + 1} ELSE ${next} END`
        : (next ?? i + 1);
      const output =
        key || test ? 'NULL' : helper ? value : `ut_emit(${value})`;
      const state = [
        pc,
        output,
        ...this.columns.map((col) => (col === key ? value : col)),
      ];
      return `  UNION ALL SELECT ${state.join(', ')} FROM ${table} WHERE ut_pc = ${i}`;
    });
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

export function lineScript(main, functions) {
  if (
    !functions?.size ||
    !main.some(
      (item) =>
        item.value?.[0] === 'read-line' ||
        item.value?.[1]?.arguments?.[1]?.[0]?.[0] === 'read-line'
    )
  ) {
    return;
  }

  const stream = new Stream();
  const scope = new Map();
  let helper;
  try {
    if (main.length === 2 && ['for', 'while'].includes(main[1].kind)) {
      return countedOutput(main[0], main[1], functions);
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
