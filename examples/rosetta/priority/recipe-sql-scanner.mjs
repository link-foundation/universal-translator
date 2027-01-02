function onEmpty(first, eof) {
  if (first.kind !== 'declare' || eof?.kind !== 'if') {
    return false;
  }
  const [op, { left, right }] = eof.condition;
  return (
    op === 'equal' &&
    left[0] === 'name' &&
    left[1] === first.name[1] &&
    right[0] === 'text' &&
    right[1] === '' &&
    eof.body.length === 1 &&
    eof.body[0].kind === 'return-value'
  );
}

function countdown(search) {
  return (
    search.kind === 'for-stepped' &&
    search.start[0] === 'number' &&
    /^[1-9]\d*$/u.test(search.start[1]) &&
    Number(search.start[1]) <= 256 &&
    search.end[0] === 'number' &&
    search.end[1] === '0' &&
    search.step[0] === 'number' &&
    search.step[1] === '-1' &&
    search.body.length === 1
  );
}

function scanParts(body, check) {
  const [first, eof, ...rest] = body;
  const fallback = rest.pop();
  const gate = rest.pop();
  check(onEmpty(first, eof));
  check(fallback?.kind === 'return-value' && fallback.value[0] === 'number');
  check(gate?.kind === 'if' && gate.body.length === 1);
  const [search] = gate.body;
  check(countdown(search));
  const [match] = search.body;
  check(
    match.kind === 'if' &&
      match.body.length === 1 &&
      match.body[0].kind === 'return-value'
  );
  return { first, eof, rest, fallback, gate, search, match };
}

function draw(call, check, max = 2147483647) {
  const [limit] = call.arguments[1];
  check(
    call.callee[1] === 'random-below' &&
      call.arguments[1].length === 1 &&
      limit[0] === 'number' &&
      /^[1-9]\d*$/u.test(limit[1]) &&
      Number(limit[1]) <= max
  );
  return `ut_random_below(${limit[1]})`;
}

function checkAdvance(loop, cursor, check) {
  const [op, test] = loop.condition;
  const advance = loop.body.at(-1);
  check(
    op === 'and' &&
      test.left[0] === 'not-equal' &&
      is(test.left[1].left, 'name', cursor) &&
      is(test.left[1].right, 'text', '') &&
      advance?.kind === 'assign' &&
      is(advance.name, 'name', cursor) &&
      advance.value[0] === 'read-character'
  );
}

// At EOF the helper may still print the final record before returning
// the stop flag. An empty delimited record remains a successful read.
function recordParts(body, index, check) {
  const initial = body.slice(0, index);
  const [first, loop, eof, ...complete] = body.slice(index);
  const result = complete.pop();
  check(initial.every((item) => item.kind === 'declare'));
  check(first.kind === 'declare' && loop?.kind === 'while');
  const cursor = first.name[1];
  checkAdvance(loop, cursor, check);
  const stop = eof?.body.at(-1);
  check(
    eof?.kind === 'if' &&
      eof.condition[0] === 'equal' &&
      is(eof.condition[1].left, 'name', cursor) &&
      is(eof.condition[1].right, 'text', '') &&
      stop?.kind === 'return-value' &&
      is(stop.value, 'number', '0') &&
      result?.kind === 'return-value' &&
      is(result.value, 'number', '1')
  );
  return { prefix: [...initial, first, loop], eof, stop, complete, result };
}

// A scalar subquery can cache a result between iterations. Give every
// eager character reader its own columns in the outer recursive query.
export function characterCalls(Stream, main, functions, check) {
  const [fn] = functions.values();
  if (functions.size !== 1 || fn.kind !== 'function-without-parameters') {
    return;
  }
  const index = fn.body.findIndex(
    (item) => item.value?.[0] === 'read-character'
  );
  if (index < 0) {
    return;
  }
  const record =
    fn.body[index + 1]?.kind === 'while' && recordParts(fn.body, index, check);
  const searchParts = !record && scanParts(fn.body, check);

  class Reader extends Stream {
    closed = true;
    interactive = true;
    term(term, scope, depth = 0) {
      const [kind, a] = term;
      if (kind === 'format-text') {
        const [type, value] = super.term(a.value, scope, depth + 1);
        check(type === 'i');
        return ['t', `ut_join(${value})`];
      }
      if (kind === 'read-character' && depth === 0) {
        return ['t', 'ut_read_character()'];
      }
      if (kind === 'call' && a.callee[1] === 'random-below') {
        check(depth <= 1);
        return ['i', draw(a, check)];
      }
      return super.term(term, scope, depth);
    }
    test(item, scope) {
      const [type, value] = this.term(item.condition, scope);
      check(type === 'b');
      return value;
    }
    store(key, item, scope) {
      const [type, value] = this.term(item.value, scope);
      check(type === 'i' && !item.body.length);
      this.emit({ key, value });
    }
    scan(key) {
      const scope = new Map();
      if (record) {
        const { prefix, eof, stop, complete, result } = record;
        // The result must be visible after both paths rejoin.
        this.store(key, stop, scope);
        this.block(prefix, scope);
        const branch = this.emit({ test: this.test(eof, scope) });
        if (eof.body.length > 1) {
          this.block(eof.body.slice(0, -1), new Map(scope));
        }
        const exit = this.emit({});
        branch.next = this.rows.length;
        if (complete.length) {
          this.block(complete, scope);
        }
        this.store(key, result, scope);
        exit.next = this.rows.length;
        return;
      }
      const { first, eof, rest, fallback, gate, search, match } = searchParts;
      // The miss value is a numeric literal. Initialize it before branching
      // so that the result remains in scope after the EOF and search arms.
      this.store(key, fallback, scope);
      super.update(first, scope);
      const branch = this.emit({ test: this.test(eof, scope) });
      this.store(key, eof.body[0], scope);
      const exit = this.emit({});
      branch.next = this.rows.length;
      this.block(rest, scope);
      this.branch(this.test(gate, scope), () => {
        const live = this.column('i');
        this.emit({ key: live, value: '1' });
        const cursor = this.bind(scope, search.variable, 'i');
        this.emit({ key: cursor, value: search.start[1] });
        const loop = this.rows.length;
        // A match stops the search even if a later candidate would match.
        // Keep the countdown unconditional so readers can prove the bound.
        this.branch(`((${cursor} > 0) AND (${live} = 1))`, () => {
          this.branch(this.test(match, scope), () => {
            this.store(key, match.body[0], scope);
            this.emit({ key: live, value: '0' });
          });
          this.emit({ key: cursor, value: `(${cursor} - 1)` });
          this.emit({ next: loop });
        });
      });
      exit.next = this.rows.length;
    }
    update(item, scope) {
      if (item.value?.[0] !== 'call-without-arguments') {
        return super.update(item, scope);
      }
      check(
        !this.inReader &&
          item.value[1].callee[1] === fn.name[1] &&
          !item.body.length &&
          ['declare', 'assign'].includes(item.kind)
      );
      const key =
        item.kind === 'declare'
          ? this.bind(scope, item.name, 'i')
          : scope.get(item.name[1]);
      check(key?.startsWith('i_'));
      this.inReader = true;
      this.scan(key);
      this.inReader = false;
    }
  }
  const stream = new Reader();
  stream.block(main, new Map());
  return `${stream.render('ut_stream')};\n`;
}

const is = (term, op, value) => term?.[0] === op && term[1] === value;

function checkRounds(loop, check) {
  const {
    condition: [kind, test],
    body,
  } = loop;
  if (kind === 'not-equal') {
    const next = body.at(-1);
    check(
      test.left[0] === 'name' &&
        is(test.right, 'text', '') &&
        next.kind === 'assign' &&
        is(next.name, 'name', test.left[1]) &&
        next.value[0] === 'read-line'
    );
    return;
  }
  // A round begins with a prompt and a command. EOF must stop the
  // outer loop even if the player has not made a valid move.
  const [, input, choice, otherwise] = body;
  check(
    kind === 'equal' &&
      test.left[0] === 'name' &&
      is(test.right, 'number', '1') &&
      body.length === 4 &&
      input.kind === 'declare' &&
      input.value[0] === 'read-line' &&
      choice.kind === 'if' &&
      choice.condition[0] === 'or' &&
      otherwise.kind === 'else'
  );
  checkStop(choice, input.name[1], test.left[1], check);
}

function checkStop(choice, command, flag, check) {
  const [op, eof] = choice.condition[1].right;
  const [stop] = choice.body;
  check(
    op === 'equal' &&
      is(eof.left, 'name', command) &&
      is(eof.right, 'text', '') &&
      choice.body.length === 1 &&
      stop.kind === 'assign' &&
      is(stop.name, 'name', flag) &&
      is(stop.value, 'number', '0')
  );
}

function increments(item, id) {
  return (
    item?.kind === 'assign' &&
    is(item.name, 'name', id) &&
    item.value[0] === 'add' &&
    is(item.value[1].left, 'name', id) &&
    is(item.value[1].right, 'number', '1')
  );
}

function usesDraw(items) {
  return items.some(({ value, body }) => {
    const [op, term] = value ?? [];
    const call = op === 'add' ? term.left : op === 'element' && term.index;
    return (
      (call?.[0] === 'call' && is(call[1].callee, 'name', 'random-below')) ||
      usesDraw(body)
    );
  });
}

// Keep each die roll in a separate transition. A direct draw can also
// select a text literal if all faces are within the array.
export function turnOutput(Stream, main, check) {
  const loop = main.at(-1);
  if (
    main[0]?.value?.[0] !== 'array' ||
    loop?.kind !== 'while' ||
    !loop.body.some((item) => item.value?.[0] === 'read-line') ||
    !usesDraw(loop.body)
  ) {
    return;
  }
  checkRounds(loop, check);
  class Turns extends Stream {
    closed = true;
    interactive = true;
    lengths = new Map();
    array(item, scope) {
      const entries = item.value[1].elements[1];
      check(entries.length > 0 && entries.length <= 64);
      const type = entries[0][0];
      check(type === 'text' || type === 'number');
      const values = entries.map((entry) => {
        check(entry[0] === type);
        return this.term(entry, scope)[1];
      });
      const key = this.bind(scope, item.name, type === 'text' ? 'v' : 'a');
      this.lengths.set(key, entries.length);
      this.emit({ key, value: `json(json_array(${values.join(', ')}))` });
    }
    term(term, scope, depth = 0) {
      const [op, value] = term;
      if (op === 'read-line' && depth === 0) {
        return ['t', 'ut_read_line()'];
      }
      if (op === 'add' && value.left[0] === 'call') {
        check(depth === 0 && is(value.right, 'number', '1'));
        return ['i', `(${draw(value.left[1], check)} + 1)`];
      }
      if (op === 'element' && value.index[0] === 'call') {
        const [type, key] = super.term(value.array, scope, depth + 1);
        check(depth === 0 && type === 'v' && this.lengths.has(key));
        const index = draw(value.index[1], check, this.lengths.get(key));
        return ['t', `json_extract(${key}, printf('$[%d]', ${index}))`];
      }
      return super.term(term, scope, depth);
    }
    whileLoop(items, i, scope, visit, depth) {
      if (depth) {
        const { condition, body } = items[i];
        check(condition[0] === 'and' && condition[1].left[0] === 'less');
        const { left, right } = condition[1].left[1];
        const initial = items[i - 1];
        const update = body.at(-1);
        const writes = (items) =>
          items.some(
            (item) => is(item.name, 'name', left[1]) || writes(item.body)
          );
        check(
          left[0] === 'name' &&
            right[0] === 'number' &&
            Number(right[1]) > 0 &&
            Number(right[1]) <= 64 &&
            !writes(body.slice(0, -1)) &&
            initial?.kind === 'declare' &&
            is(initial.name, 'name', left[1]) &&
            is(initial.value, 'number', '0') &&
            increments(update, left[1])
        );
      }
      super.whileLoop(items, i, scope, visit, depth);
    }
  }
  const stream = new Turns();
  stream.block(main, new Map());
  return `${stream.render('ut_stream')};\n`;
}
