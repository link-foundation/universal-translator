// Compile one pure line helper into a scalar SQLite query. Inside a
// filter, refer to the outer row so SQLite cannot cache the first result.
import { recipeTree } from './recipe-range.mjs';
import { fileRows, fileCursor } from './recipe-sql-file-scans.mjs';
import { checkCalls } from './recipe-sql-literals.mjs';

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

const pathTypes = new Map([
  ['is-file', 'b'],
  ['is-directory', 'b'],
  ['is-symlink', 'b'],
  ['real-path', 't'],
  ['file-size', 'i'],
  ['list-directory', 'v'],
  ['read-file-lines', 'v'],
  ['read-file', 't'],
]);
const pathEffects = new Map([
  ['make-directory', ['path']],
  ['remove-directory', ['path']],
  ['remove-file', ['path']],
  ['rename-path', ['path', 'destination']],
  ['write-file', ['path', 'contents']],
]);

function checkStable(items, keys, depth) {
  check(depth <= 15);
  for (const item of items) {
    check(!keys.includes(item.name?.[1]));
    if (item.body.length) {
      checkStable(item.body, keys, depth + 1);
    }
  }
}

// Verify a closed interval independently of the SQL reader. Every arm
// must narrow the interval, or finish the search by setting low to count.
function checkSearchArm(body, bounds, depth = 0) {
  check(depth <= 15 && body.length);
  const { low, high, mid, count } = bounds;
  const last = body.at(-1);
  const split = last.kind === 'else' && body.at(-2)?.kind === 'if';
  checkStable(body.slice(0, split ? -2 : -1), [low, high, mid], depth);
  if (split) {
    checkSearchArm(body.at(-2).body, bounds, depth + 1);
    checkSearchArm(last.body, bounds, depth + 1);
    return;
  }
  check(last.kind === 'assign');
  const lower = is(last.name, 'name', low);
  if (lower && is(last.value, 'name', count)) {
    return;
  }
  const [op, change] = last.value;
  check(
    (lower || is(last.name, 'name', high)) &&
      op === (lower ? 'add' : 'subtract') &&
      is(change.left, 'name', mid) &&
      is(change.right, 'number', '1')
  );
}

function searchBounds(items, i) {
  const first = items[i - 2];
  const last = items[i - 1];
  const { condition, body } = items[i];
  check(first?.kind === 'declare' && last.kind === 'declare');
  const low = first.name[1];
  const high = last.name[1];
  check(
    is(first.value, 'number', '0') &&
      last.value[0] === 'subtract' &&
      last.value[1].left[0] === 'name' &&
      is(last.value[1].right, 'number', '1') &&
      is(condition[1].left, 'name', low) &&
      is(condition[1].right, 'name', high)
  );
  const count = last.value[1].left[1];
  const [middle, ...rest] = body;
  check(middle?.kind === 'declare');
  const [division, half] = middle.value;
  check(
    ['integer-divide', 'floor-divide'].includes(division) &&
      is(half.right, 'number', '2') &&
      half.left[0] === 'add' &&
      is(half.left[1].left, 'name', low) &&
      is(half.left[1].right, 'name', high)
  );
  checkSearchArm(rest, { low, high, mid: middle.name[1], count });
  return count;
}

class Stream {
  lineCounts = new Map();
  textLengths = new Set();
  lineVectors = new Set();
  vectorCounters = new Map();
  columns = [];
  rows = [];
  blocks = 0;
  emit(row) {
    check(this.rows.length < 128);
    this.rows.push(row);
    return row;
  }
  column(type) {
    check(this.columns.length < (this.scanning ? 24 : 16));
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
  checkPath(kind, path) {
    check(kind !== 'read-file' || path === this.parameter);
    check(
      kind !== 'read-file-lines' || !this.parameter || path === this.parameter
    );
  }
  pathTerm(kind, a, sub) {
    if (!this.paths) {
      return undefined;
    }
    if (kind === 'process-arguments') {
      check(is(a.includeProgram, 'bool', false));
      return ['v', "coalesce(:ut_arguments, '[]')"];
    }
    if (kind === 'not' && pathTypes.get(a.operand[0]) === 'b') {
      const [, predicate] = sub(a.operand);
      return ['b', `(NOT ${predicate})`];
    }
    if (kind === 'try-truncate-file') {
      const [pathType, path] = sub(a.path);
      const [sizeType, size] = sub(a.size);
      check(pathType === 't' && sizeType === 'i');
      return ['b', `ut_try_truncate_file(${path}, ${size})`];
    }
    if (kind === 'length' || kind === 'element') {
      const [type, array] = sub(a.array);
      check(type === 'v');
      if (kind === 'length') {
        return ['i', `json_array_length(${array})`];
      }
      const [, index] = sub(a.index);
      if (a.index[0] === 'number') {
        check(Number(index) >= 0 && Number(index) < 64);
      } else {
        check(
          a.index[0] === 'name' && this.vectorCounters.get(index) === array
        );
      }
      return ['t', `json_extract(${array}, printf('$[%d]', ${index}))`];
    }
    if (pathTypes.has(kind)) {
      const [type, path] = sub(a.path);
      check(type === 't');
      this.checkPath(kind, path);
      return [pathTypes.get(kind), `ut_${kind.replaceAll('-', '_')}(${path})`];
    }
    return undefined;
  }
  literal(a) {
    if (/^[\0\t\r\n]$/u.test(a)) {
      return ['t', `char(${a.codePointAt(0)})`];
    }
    if ((this.paths || this.closed) && /[\0\r\n]/u.test(a)) {
      const codes = [...a].map((c) => c.codePointAt(0));
      check(codes.length <= 64);
      return ['t', `char(${codes.join(', ')})`];
    }
    check(!/[\r\n\0]/u.test(a));
    return ['t', `'${a.replaceAll("'", "''")}'`];
  }
  checkCursor(op, test, id, scope) {
    check(
      op === 'less' &&
        ((test.right[0] === 'name' &&
          (this.fileLengths?.has(scope.get(test.right[1])) ||
            (this.fileLines &&
              this.textLengths.has(scope.get(test.right[1])))) &&
          test.right[1] !== id) ||
          (this.fileLines &&
            is(test.left, 'name', id) &&
            test.right[0] === 'number' &&
            Number(test.right[1]) <= 4096))
    );
  }
  whileLoop(items, i, scope, visit, depth) {
    const item = items[i];
    const test = item.condition;
    if (this.closed) {
      const [type, guard] = this.term(test, scope);
      check(type === 'b');
      const next = this.rows.length;
      this.branch(guard, () => {
        visit(item.body);
        this.emit({ next });
      });
      return;
    }
    const bound = test[0] === 'and' ? test[1].left : test;
    if (this.fileLines && test[0] === 'less-or-equal') {
      const count = searchBounds(items, i);
      const vector = this.lineCounts.get(scope.get(count));
      check(vector);
      const start = this.rows.length;
      const [, guard] = this.term(test, scope);
      this.branch(guard, () => {
        const [middle, ...rest] = item.body;
        const local = new Map(scope);
        this.update(middle, local);
        const key = local.get(middle.name[1]);
        this.vectorCounters.set(key, vector);
        this.block(rest, local, depth + 1);
        this.vectorCounters.delete(key);
        this.emit({ next: start });
      });
    } else if ((this.fileLengths || this.fileLines) && bound[0] === 'less') {
      if (this.fileLines && item.body.length > 1) {
        this.stride(item, items[i - 1], scope, visit);
      } else {
        this.cursor(item, scope, visit);
      }
    } else {
      let previous = i - 1;
      if (this.fileLines && bound[0] === 'greater') {
        const id = bound[1].left[1];
        while (
          previous >= 0 &&
          items[previous].kind === 'declare' &&
          !is(items[previous].name, 'name', id)
        ) {
          previous--;
        }
      }
      this.countdown(item, scope, visit, items[previous]);
    }
  }
  term([kind, a], scope, depth = 0) {
    check(depth < 28);
    const sub = (item) => this.term(item, scope, depth + 1);
    const term = this.pathTerm(kind, a, sub);
    if (term) {
      return term;
    }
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
      return this.literal(a);
    }
    if (kind === 'join') {
      const parts = [];
      const flatten = (term, level) => {
        check(level < 28);
        if (term[0] === 'join') {
          flatten(term[1].left, level + 1);
          flatten(term[1].right, level + 1);
        } else {
          const [type, value] = this.term(term, scope, level);
          check(['t', 'i'].includes(type) && parts.length < 16);
          parts.push(value);
        }
      };
      flatten([kind, a], depth);
      return ['t', `ut_join(${parts.join(', ')})`];
    }
    if (
      (this.interactive || this.fileLines) &&
      ['integer-divide', 'floor-divide'].includes(kind)
    ) {
      return this.division(kind, a, sub);
    }
    if (kind === 'element') {
      return ['i', this.element(a.array, a.index, scope)];
    }
    if (kind === 'call') {
      return this.operation(a, sub);
    }
    if (kind === 'negate') {
      const [type, value] = sub(a.operand);
      check(type === 'i');
      return ['i', `(0 - ${value})`];
    }
    return this.binary(kind, a, sub);
  }
  division(kind, a, sub) {
    const [type, left] = sub(a.left);
    const [rightType, right] = sub(a.right);
    check(type === 'i' && rightType === 'i' && /^[1-9]\d*$/u.test(right));
    return ['i', `ut_${kind.replace('-', '_')}(${left}, ${right})`];
  }
  operation(a, sub) {
    const args = a.arguments[1].map(sub);
    if (is(a.callee, 'name', 'scalar-compare')) {
      check(args.map(([t]) => t).join('') === 'tt');
      return ['i', `ut_compare(${args[0][1]}, ${args[1][1]})`];
    }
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
      if ((this.fileLengths || this.paths || this.closed) && kind === 'add') {
        return ['t', `ut_join(${left}, ${right})`];
      }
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
  stride({ condition, body }, init, scope, visit) {
    check(init?.kind === 'declare' && is(init.value, 'number', '0'));
    const id = init.name[1];
    const [op, test] = condition;
    check(
      op === 'less' && is(test.left, 'name', id) && test.right[0] === 'name'
    );
    const limit = scope.get(test.right[1]);
    check(this.textLengths.has(limit));
    // A replacement can consume a longer match than the fallback character.
    // Every arm must advance the same cursor and leave its bound unchanged.
    const advancing = (arm) => {
      const step = arm.at(-1);
      check(step?.kind === 'assign' && is(step.name, 'name', id));
      const [add, args] = step.value;
      check(
        add === 'add' &&
          is(args.left, 'name', id) &&
          args.right[0] === 'number' &&
          Number(args.right[1]) >= 1 &&
          Number(args.right[1]) <= 4096
      );
      checkStable(arm.slice(0, -1), [id, test.right[1]], 0);
    };
    if (body.length === 2 && body[0].kind === 'if' && body[1].kind === 'else') {
      advancing(body[0].body);
      advancing(body[1].body);
    } else {
      advancing(body);
    }
    const start = this.rows.length;
    this.branch(this.term(condition, scope)[1], () => {
      visit(body);
      this.emit({ next: start });
    });
  }
  cursor({ condition, body }, scope, visit) {
    // The only write advances one component of the position by one.
    // The upper bound is a small constant or the input's scalar length.
    const [step] = body;
    check(
      body.length === 1 &&
        step.kind === 'assign' &&
        step.name[0] === 'name' &&
        step.value[0] === 'add'
    );
    const id = step.name[1];
    const { left, right } = step.value[1];
    check(is(left, 'name', id) && is(right, 'number', '1'));
    const [op, test] = condition[0] === 'and' ? condition[1].left : condition;
    this.checkCursor(op, test, id, scope);
    const [kind, position] = test.left;
    check(
      is(test.left, 'name', id) ||
        (kind === 'add' &&
          position.left[0] === 'name' &&
          position.left[1] !== id &&
          is(position.right, 'name', id))
    );
    const [type, guard] = this.term(condition, scope);
    check(type === 'b');
    const start = this.rows.length;
    this.branch(guard, () => {
      visit(body);
      this.emit({ next: start });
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
  loopBound(expression, scope, initial, limit, body) {
    // A stable vector can supply its own bound on every iteration.
    const [op, source] = expression;
    let vector;
    let bound = limit;
    if (this.closed || (this.scanning && op !== 'length')) {
      // The recipe snapshots the limit. Re-evaluation is equivalent
      // only if no operand can be changed by the body.
      const stable = (value) => {
        if (Array.isArray(value) && value[0] === 'name') {
          check(!writes(body, value[1]));
        } else if (value && typeof value === 'object') {
          Object.values(value).forEach(stable);
        }
      };
      stable(expression);
    } else if (this.fileLines && op === 'name' && this.lineCounts.has(limit)) {
      check(initial === '0');
      vector = this.lineCounts.get(limit);
    } else if (this.paths && op === 'length' && source.array[0] === 'name') {
      const id = source.array[1];
      check(initial === '0' && !writes(body, id));
      vector = scope.get(id);
    } else {
      bound = this.column('i');
      this.emit({ key: bound, value: limit });
    }
    return { bound, vector };
  }
  recordCounter(initial, key) {
    if (this.scanning && initial === '0') {
      this.counters ??= new Set();
      this.counters.add(key);
    }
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
    if (
      !this.scanning &&
      !this.closed &&
      /^\d+$/u.test(initial) &&
      /^\d+$/u.test(limit) &&
      Number(limit) <= 12
    ) {
      // Resolve short fixed table indices and positive divisors statically.
      for (let i = Number(initial); i < Number(limit); i++) {
        this.block(body, new Map(scope).set(variable[1], i), depth + 1);
      }
      return;
    }
    const { bound, vector } = this.loopBound(
      last[1].left,
      scope,
      initial,
      limit,
      body
    );
    const key = this.bind(scope, variable, 'i');
    this.emit({ key, value: initial });
    const loop = this.rows.length;
    this.recordCounter(initial, key);
    this.branch(`(${key} < ${bound})`, () => {
      if (vector) {
        this.vectorCounters.set(key, vector);
      }
      this.block(body, scope, depth + 1);
      this.vectorCounters.delete(key);
      this.emit({ key, value: `(${key} + 1)`, next: loop });
    });
  }
  guardedRead(item, alternate, scope, visit, test) {
    const [op, { left, right }] = item.condition;
    if (
      this.scanning &&
      op === 'less' &&
      left[0] === 'name' &&
      right[0] === 'length' &&
      this.counters?.has(scope.get(left[1]))
    ) {
      const index = scope.get(left[1]);
      const array = scope.get(right[1].array[1]);
      check(
        this.lineVectors.has(array) &&
          !this.vectorCounters.has(index) &&
          alternate?.kind !== 'else'
      );
      this.vectorCounters.set(index, array);
      this.branch(test, () => visit(item.body));
      this.vectorCounters.delete(index);
      return true;
    }
    return false;
  }
  conditional(item, alternate, scope, visit) {
    const [type, test] = this.term(item.condition, scope);
    check(type === 'b');
    if (this.guardedRead(item, alternate, scope, visit, test)) {
      return 0;
    }
    if (
      (this.interactive || this.paths || this.closed) &&
      alternate?.kind === 'else'
    ) {
      // Preserve both edges so the stream reader can follow an empty
      // reply without inferring the values of synthetic local flags.
      const guard = this.emit({ test });
      visit(item.body);
      const jump = this.emit({});
      guard.next = this.rows.length;
      visit(alternate.body);
      jump.next = this.rows.length;
      return 1;
    } else if (alternate?.kind === 'else') {
      // Remember the choice even if a branch changes the operands.
      const flag = this.column('i');
      this.emit({ key: flag, value: '0' });
      this.branch(test, () => {
        this.emit({ key: flag, value: '1' });
        visit(item.body);
      });
      this.branch(`(${flag} = 0)`, () => visit(alternate.body));
      return 1;
    } else {
      this.branch(test, () => visit(item.body));
    }
    return 0;
  }
  output(item, scope) {
    const [type, value] = this.term(item.value, scope);
    check(!item.body.length && ['t', 'i'].includes(type));
    if (item.kind === 'return-value') {
      check(this.filter);
      this.returnType ??= type;
      check(type === this.returnType);
      this.emit({ value, returns: true });
    } else {
      check(this.interactive || this.paths);
      this.emit({ value });
    }
  }
  block(items, scope, depth = 0) {
    check(depth < 15 && items.length && ++this.blocks <= 256);
    const visit = (body) => this.block(body, new Map(scope), depth + 1);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (['print-line', 'return-value'].includes(item.kind)) {
        this.output(item, scope);
      } else if (this.paths && item.kind === 'evaluate') {
        this.effect(item, scope);
      } else if (item.kind === 'for' || item.kind === 'for-stepped') {
        this.counted(item, scope, depth);
      } else if (item.kind === 'while') {
        if (!this.scanning || !fileCursor(this, item, scope, visit)) {
          this.whileLoop(items, i, scope, visit, depth);
        }
      } else if (item.kind === 'if') {
        i += this.conditional(item, items[i + 1], scope, visit);
      } else {
        this.update(item, scope);
      }
    }
  }
  effect(item, scope) {
    check(!item.body.length && pathEffects.has(item.expression?.[0]));
    const [kind, operands] = item.expression;
    const args = pathEffects.get(kind).map((field) => {
      check(operands?.[field]);
      const [type, value] = this.term(operands[field], scope);
      check(type === 't');
      return value;
    });
    const value = `ut_${kind.replace('-', '_')}(${args.join(', ')})`;
    this.emit({ value, fragment: true });
  }
  trackLines(item, scope, key) {
    check(!this.lineCounts.has(key) && !this.lineVectors.has(key));
    if (
      item.kind === 'declare' &&
      item.value[0] === 'call' &&
      is(item.value[1].callee, 'name', 'scalar-length')
    ) {
      this.textLengths.add(key);
    } else {
      this.textLengths.delete(key);
    }
    if (item.kind === 'declare' && item.value[0] === 'read-file-lines') {
      this.lineVectors.add(key);
    }
    if (item.kind === 'declare' && item.value[0] === 'length') {
      const array = scope.get(item.value[1].array[1]);
      if (this.lineVectors.has(array)) {
        this.lineCounts.set(key, array);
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
      if (this.fileLines) {
        this.trackLines(item, scope, key);
      }
      if (this.fileLengths) {
        check(!this.fileLengths.has(key));
        if (
          item.kind === 'declare' &&
          value === `ut_scalar_length(${this.parameter})`
        ) {
          this.fileLengths.add(key);
        }
      }
      this.emit({ key, value });
    }
  }
  render(table, helper = false, args = []) {
    check(this.columns.length * this.rows.length <= 16 * 128);
    const head = ['ut_pc', 'ut_row', ...this.columns];
    const seed = [
      0,
      'NULL',
      ...this.columns.map(
        (_, i) =>
          args[i] ??
          (helper && i === 0 ? (this.filter ?? 'ut_read_line()') : 'NULL')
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
            : helper && !fragment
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
  check(type !== 'b' && (!stream.returnType || stream.returnType === type));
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

function correlatedScan(fn, line, file = false) {
  const helper = new Stream();
  helper.filter = `ut_stream.${line}`;
  if (file) {
    helper.fileLengths = new Set();
  } else {
    helper.returnType = 'i';
  }
  const type = scan(helper, fn, false);
  return `(${helper.render(`fn_${type}_scan`, true)})`;
}

// Keep the result of a pure line helper in a local slot while updating
// running totals or accumulating tied records in the enclosing stream.
function accumulatedOutput(main, functions) {
  const [header, loop, output] = main.slice(-3);
  const [rank, ...updates] = streamBody(header, loop, 'read-line');
  check(
    rank?.kind === 'declare' && !rank.body.length && rank.value[0] === 'call'
  );
  const { callee, arguments: args } = rank.value[1];
  const id = header.name[1];
  check(
    callee[0] === 'name' &&
      functions.has(callee[1]) &&
      args[1].length === 1 &&
      is(args[1][0], 'name', id) &&
      !writes(main, callee[1]) &&
      !writes(updates, id)
  );
  const stream = new Stream();
  const scope = new Map();
  stream.block(main.slice(0, -3), scope);
  const line = stream.bind(scope, header.name, 't');
  stream.emit({ key: line, value: 'ut_read_line()' });
  const start = stream.rows.length;
  stream.branch(`(ut_compare(${line}, '') <> 0)`, () => {
    const local = new Map(scope);
    const key = stream.bind(local, rank.name, 'i');
    stream.emit({ key, value: correlatedScan(functions.get(callee[1]), line) });
    stream.block(updates, local);
    stream.emit({ key: line, value: 'ut_read_line()' });
    stream.emit({ next: start });
  });
  check(output.kind === 'print' && !output.body.length);
  const [type, value] = stream.term(output.value, scope);
  check(type === 't');
  stream.emit({ value, fragment: true });
  return `${stream.render('ut_stream')};\n`;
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
  const score = correlatedScan(functions.get(callee[1]), line);
  stream.emit({ key: line, value: 'ut_read_line()' });
  stream.branch(`(ut_compare(${line}, '') <> 0)`, () => {
    stream.branch(`(${score} = 1)`, () => stream.emit({ value: line }));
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

// Follow the final decision on an empty reply. Earlier arms may only
// match nonempty literals, so EOF must reach the flag assignment.
function checkExit(items, reply, flag) {
  const matches = ([op, { left, right }]) =>
    op === 'equal' && is(left, 'name', reply) && right[0] === 'text';
  let tail = items;
  let test = tail.at(-1);
  while (test?.kind === 'else') {
    test = tail.at(-2);
    check(test?.kind === 'if');
    if (!matches(test.condition) || test.condition[1].right[1] === '') {
      break;
    }
    tail = tail.at(-1).body;
    test = tail.at(-1);
  }
  check(test?.kind === 'if' && test.body.length === 1);
  const condition = test.condition;
  const eof = condition[0] === 'or' ? condition[1].right : condition;
  check(matches(eof) && eof[1].right[1] === '');
  const [stop] = test.body;
  check(
    stop.kind === 'assign' &&
      is(stop.name, 'name', flag.left[1]) &&
      stop.value[0] === 'number' &&
      stop.value[1] !== flag.right[1]
  );
}

function interactiveOutput(main) {
  const loop = main.at(-1);
  if (loop?.kind !== 'while') {
    return;
  }
  const index = loop.body.findIndex((item) => item.value?.[0] === 'read-line');
  if (index < 0) {
    return;
  }
  const read = loop.body[index];
  check(read.kind === 'declare' && !read.body.length);
  const condition = loop.condition;
  const [op, flag] = condition[0] === 'and' ? condition[1].right : condition;
  check(
    op === 'equal' && flag.left[0] === 'name' && flag.right[0] === 'number'
  );
  const rest = loop.body.slice(index + 1);
  check(!writes(rest, read.name[1]));
  checkExit(rest, read.name[1], flag);

  const stream = new Stream();
  stream.interactive = true;
  const scope = new Map();
  stream.block(main.slice(0, -1), scope);
  const [type, test] = stream.term(condition, scope);
  check(type === 'b');
  const start = stream.rows.length;
  stream.branch(test, () => {
    if (index) {
      stream.block(loop.body.slice(0, index), scope);
    }
    const key = stream.bind(scope, read.name, 't');
    stream.emit({ key, value: 'ut_read_line()' });
    stream.block(rest, scope);
    stream.emit({ next: start });
  });
  return `${stream.render('ut_stream')};\n`;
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

function fileOutput([read, output], functions) {
  const { path } = read.value[1];
  check(
    functions.size === 1 &&
      read.kind === 'declare' &&
      !read.body.length &&
      path?.[0] === 'text' &&
      !/[\0\r\n]/u.test(path[1]) &&
      output.kind === 'print-line' &&
      !output.body.length &&
      output.value[0] === 'call'
  );
  const { callee, arguments: args } = output.value[1];
  check(
    callee[0] === 'name' &&
      functions.has(callee[1]) &&
      callee[1] !== read.name[1] &&
      args[1].length === 1 &&
      is(args[1][0], 'name', read.name[1])
  );
  const stream = new Stream();
  const scope = new Map();
  const key = stream.bind(scope, read.name, 't');
  const [, literal] = stream.term(path, scope);
  stream.emit({ key, value: `CAST(readfile(${literal}) AS TEXT)` });
  stream.emit({ value: correlatedScan(functions.get(callee[1]), key, true) });
  return `${stream.render('ut_stream')};\n`;
}

function straightLine(main, functions) {
  const stream = new Stream();
  const scope = new Map();
  let helper;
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
      item.kind === 'declare' ? stream.bind(scope, item.name, type) : undefined;
    stream.emit({ key, value });
  }
  if (helper && main.some(({ kind }) => kind === 'print-line')) {
    return `${stream.render('ut_stream')};\n`;
  }
}

function pathOutput(main) {
  if (
    !main.some((item) => {
      const kind = item.value?.[0] ?? item.condition?.[0];
      return (
        kind === 'process-arguments' ||
        pathTypes.has(kind) ||
        pathEffects.has(item.expression?.[0])
      );
    })
  ) {
    return;
  }
  const stream = new Stream();
  stream.paths = true;
  stream.fileLines = main.some((item) => item.value?.[0] === 'read-file-lines');
  stream.block(main, new Map());
  return `${stream.render('ut_stream')};\n`;
}

function readsLine(item) {
  return (
    item.value?.[0] === 'read-line' ||
    item.value?.[1]?.arguments?.[1]?.[0]?.[0] === 'read-line'
  );
}

// Keep the independent helper's early returns. Literal paths and integer
// or text arguments seed a separate scalar query at each call, in output order.
function pathCalls(main, functions) {
  const [fn] = functions.values();
  const lines = fn?.body.some((row) => row.value?.[0] === 'read-file-lines');
  if (
    functions.size !== 1 ||
    !fn.parameters?.[1].length ||
    (!lines &&
      !fn.body.some(
        (row) =>
          row.condition?.[0] === 'try-truncate-file' ||
          row.value?.[0] === 'read-file'
      ))
  ) {
    return;
  }
  const helper = new Stream();
  const scope = new Map();
  helper.paths = true;
  helper.parameter = helper.bind(scope, fn.parameters[1][0], 't');
  helper.scanning = lines;
  const kinds = fn.parameters[1].map((param, i) => {
    const kind =
      i === 0
        ? 'text'
        : lines
          ? main[0]?.value?.[1]?.arguments?.[1]?.[i]?.[0]
          : 'number';
    check(['text', 'number'].includes(kind) && !writes(fn.body, param[1]));
    if (i > 0) {
      helper.bind(scope, param, kind === 'text' ? 't' : 'i');
    }
    return kind;
  });
  helper.fileLines =
    lines || fn.body.some((row) => row.value?.[0] === 'read-file');
  helper.filter = true;
  helper.block(fn.body, scope);
  check(fn.body.at(-1)?.kind === 'return-value');
  const stream = new Stream();
  for (const item of main) {
    check(item.kind === 'print-line' && item.value[0] === 'call');
    const call = item.value[1];
    const args = call.arguments[1];
    check(
      functions.get(call.callee[1]) === fn &&
        args.length === fn.parameters[1].length &&
        args[0][0] === 'text' &&
        args.every(
          (arg, i) =>
            arg[0] === kinds[i] &&
            (arg[0] !== 'text' || !/[\0\r\n\t]/u.test(arg[1]))
        )
    );
    const seeds = args.map((term) => stream.term(term, new Map())[1]);
    stream.emit({
      value: `(${helper.render(`fn_${helper.returnType}_check`, true, seeds)})`,
    });
  }
  return `${stream.render('ut_stream')};\n`;
}

function directoryProcedure(fn) {
  return (
    fn.parameters?.[1]?.length &&
    fn.body.some(
      (item) =>
        item.value?.[0] === 'list-directory' ||
        item.expression?.[0] === 'make-directory'
    )
  );
}

// The directory recipes call one procedure with literal paths or elements
// of the program argument vector. Keep the helper's locals private to a call.
function directoryCalls(main, functions) {
  const [fn] = functions.values();
  if (functions.size !== 1 || !directoryProcedure(fn)) {
    return;
  }
  const stream = new Stream();
  stream.paths = true;
  const outer = new Map();
  if (main[0]?.kind === 'declare' && main[0].value[0] === 'process-arguments') {
    stream.update(main[0], outer);
    main = main.slice(1);
  }
  check(main.length > 0 && main.length <= 16);
  for (const item of main) {
    check(item.kind === 'evaluate' && item.expression?.[0] === 'call');
    const call = item.expression[1];
    const args = call.arguments[1];
    const params = fn.parameters[1];
    check(
      functions.get(call.callee[1]) === fn && args.length === params.length
    );
    const local = new Map();
    for (const [i, arg] of args.entries()) {
      check(arg[0] === 'text' || arg[0] === 'element');
      const [type, value] = stream.term(arg, outer);
      check(type === 't');
      stream.emit({ key: stream.bind(local, params[i], type), value });
    }
    stream.block(fn.body, local);
  }
  return `${stream.render('ut_stream')};\n`;
}

function lineOutput(main, functions) {
  if (!main.some(readsLine)) {
    return;
  }
  if (main.length === 2 && ['for', 'while'].includes(main[1].kind)) {
    return loopOutput(main[0], main[1], functions);
  }
  check(functions.size === 1);
  if (main.length > 3 && main.at(-2).kind === 'while') {
    return accumulatedOutput(main, functions);
  }
  return straightLine(main, functions);
}

export function lineScript(main, functions) {
  try {
    if (!functions?.size) {
      return (
        characterOutput(main) ?? interactiveOutput(main) ?? pathOutput(main)
      );
    }
    if (main.length === 2 && main[0].value?.[0] === 'read-file') {
      return fileOutput(main, functions);
    }
    return (
      pathCalls(main, functions) ??
      directoryCalls(main, functions) ??
      lineOutput(main, functions)
    );
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    if (process.env.UT_SQL_TRACE) {
      console.error('SQL line scanner declined recipe', error.stack);
    }
  }
}

// Retry after the compact planner so existing independent programs keep
// their original representation. Support file scans or one pure helper.
export function literalScript(main, functions) {
  if (
    !functions.size &&
    main.some((row) => row.value?.[0] === 'read-file-lines')
  ) {
    return scanFileRows(main);
  }
  const [fn] = functions.values();
  if (
    functions.size !== 1 ||
    !fn.parameters?.[1].length ||
    fn.body.at(-1)?.kind !== 'return-value' ||
    !main.length
  ) {
    return;
  }
  try {
    const params = fn.parameters[1];
    const calls = main.map((item) => {
      check(
        item.kind === 'print-line' &&
          !item.body.length &&
          item.value[0] === 'call'
      );
      const call = item.value[1];
      const args = call.arguments[1];
      check(
        functions.get(call.callee[1]) === fn &&
          args.length === params.length &&
          args[0][0] === 'text'
      );
      return args;
    });
    const scope = new Map();
    const helper = new Stream();
    helper.closed = true;
    helper.filter = true;
    params.forEach((param, i) => {
      const kind = calls[0][i][0];
      check(
        ['text', 'number'].includes(kind) &&
          calls.every((args) => args[i][0] === kind)
      );
      check(!writes(fn.body, param[1]));
      helper.bind(scope, param, kind === 'text' ? 't' : 'i');
    });
    helper.block(fn.body, scope);
    check(
      helper.rows.some((row) =>
        /ut_(scalar_|compare)/u.test(row.value ?? row.test)
      )
    );
    const stream = new Stream();
    for (const args of calls) {
      const seeds = args.map((term) => {
        check(term[0] !== 'text' || !/[\0\r\n\t]/u.test(term[1]));
        return stream.term(term, new Map())[1];
      });
      stream.emit({
        value: `(${helper.render(`fn_${helper.returnType}_apply`, true, seeds)})`,
      });
    }
    checkCalls(fn, calls);
    return `${stream.render('ut_stream')};\n`;
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    if (process.env.UT_SQL_TRACE) {
      console.error('SQL literal scanner declined recipe', error.stack);
    }
  }
}

// Only retry a failed recipe. Keep existing native scripts byte-identical.
function scanFileRows(main) {
  try {
    const stream = new Stream();
    stream.scanning = true;
    stream.paths = true;
    stream.fileLines = true;
    stream.block(fileRows(main), new Map());
    return `${stream.render('ut_stream')};\n`;
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    if (process.env.UT_SQL_TRACE) {
      console.error('SQL file scan declined recipe', error.stack);
    }
  }
}

export function literalTail(rows) {
  if (
    rows[0]?.[2]?.value?.[0] === 'read-file-lines' &&
    rows[1]?.[1] === 'array-append'
  ) {
    return scanFileRows(recipeTree(rows));
  }
}
