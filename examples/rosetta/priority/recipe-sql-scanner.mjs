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

// A scalar subquery can cache a result between iterations. Give every
// eager character reader its own columns in the outer recursive query.
export function characterCalls(Stream, main, functions, check) {
  const [fn] = functions.values();
  if (
    functions.size !== 1 ||
    fn.kind !== 'function-without-parameters' ||
    fn.body[0]?.value?.[0] !== 'read-character'
  ) {
    return;
  }
  const { first, eof, rest, fallback, gate, search, match } = scanParts(
    fn.body,
    check
  );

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
        const [limit] = a.arguments[1];
        check(
          depth <= 1 &&
            a.arguments[1].length === 1 &&
            limit[0] === 'number' &&
            /^[1-9]\d*$/u.test(limit[1]) &&
            Number(limit[1]) <= 2147483647
        );
        return ['i', `ut_random_below(${limit[1]})`];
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
