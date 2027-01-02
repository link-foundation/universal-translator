// Closed, pure integer helpers used in eager expressions. Keep each
// invocation inside the caller's branch or loop, with fresh result storage.
import { guardedReturn, hasReturn, integerExits } from './sqlite-helper.js';
import { planSqliteRecurrences } from './sql-recurrence.js';
import { planIntegerFlow } from './sqlite-flow.js';
import { arrayArity } from './sqlite-vector.js';
import { block, name, node, number, rewrite, walk } from './tree.js';

function check(ok) {
  if (!ok) {
    throw new RangeError('Unsupported eager SQLite call');
  }
}
const declare = (key, value) =>
  node('Declaration', { name: key, type: 'integer', mutable: true, value });
const set = (key, value) =>
  node('Assignment', { name: key, operator: '=', value });
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
const literal = (v) =>
  v?.kind === 'Number' && v.type === 'integer' && Number.isSafeInteger(v.value);

function entry(item) {
  if (item?.kind !== 'If' || item.otherwise) {
    return;
  }
  const test = item.condition;
  const arm = item.then.statements;
  const [put] = arm;
  if (
    test.kind === 'Binary' &&
    test.operator === 'equal' &&
    test.left.kind === 'Name' &&
    literal(test.right) &&
    arm.length === 1 &&
    put.kind === 'Assignment' &&
    put.operator === '=' &&
    put.name !== test.left.name &&
    literal(put.value)
  ) {
    return {
      key: test.left.name,
      target: put.name,
      index: test.right,
      value: put.value,
    };
  }
}

// Index dense zero-based keys directly. Scan other keys in source order
// so the last matching write wins. Missing keys keep the original default.
function compact(items, header) {
  const result = [];
  for (let pos = 0; pos < items.length;) {
    const first = entry(items[pos]);
    const rows = [];
    if (first) {
      while (rows.length < arrayArity) {
        const row = entry(items[pos + rows.length]);
        if (row?.key !== first.key || row.target !== first.target) {
          break;
        }
        rows.push(row);
      }
    }
    if (rows.length < 5) {
      result.push(items[pos++]);
      continue;
    }
    pos += rows.length;
    const cursor = `utcallscan${header.length}`;
    function column(field, index = cursor) {
      const key = `utcalltable${header.length}`;
      const elements = rows.map((row) => row[field]);
      header.push(
        node('Declaration', {
          name: key,
          type: 'array',
          mutable: false,
          value: node('ArrayLiteral', { elements }),
        })
      );
      return node('Index', { array: name(key), index: name(index) });
    }
    if (rows.every((row, i) => row.index.value === i)) {
      const condition = binary(
        'and',
        binary('greaterOrEqual', name(first.key), number(0)),
        binary('less', name(first.key), number(rows.length))
      );
      const then = block([set(first.target, column('value', first.key))]);
      result.push(node('If', { condition, then }));
      continue;
    }
    const condition = binary('equal', name(first.key), column('index'));
    const then = block([set(first.target, column('value'))]);
    result.push(
      node('CountingLoop', {
        variable: cursor,
        start: number(0),
        end: number(rows.length),
        body: block([node('If', { condition, then })]),
      })
    );
  }
  return result;
}

function prepare(fn, index, header) {
  const prefix = `utcall${index}x`;
  const constants = new Set();
  let size = 0;
  walk(fn.body, (part) => {
    check(++size <= 1024);
    if (part.kind === 'Declaration' && !part.mutable) {
      constants.add(part.name);
    }
  });
  // Prefix every reference, including writes. A free name can therefore
  // never resolve to a caller binding. The flow compiler checks scope.
  const body = rewrite(fn.body, (part) => {
    check(!['Print', 'LoopControl', 'IndexAssignment'].includes(part.kind));
    if (part.kind === 'Assignment') {
      check(!constants.has(part.name));
    }
    if (part.kind === 'Declaration') {
      check(part.type === 'integer');
    }
    const field = part.kind === 'CountingLoop' ? 'variable' : 'name';
    if (part[field]) {
      return { ...part, [field]: prefix + part[field] };
    }
    return part.kind === 'Block'
      ? block(compact(part.statements, header))
      : part;
  });
  const last = body.statements.pop();
  check(last?.kind === 'Return' && last.value);
  return {
    parameters: fn.parameters.map((p) => prefix + p.name),
    body,
    result: last.value,
  };
}

// Keep the whole suffix in the other arm. It may declare locals or
// call helpers that would fail on values excluded by the early return.
function returning(fn, key) {
  let suffix = [set(key, fn.result)];
  for (let i = fn.body.statements.length - 1; i >= 0; i--) {
    const item = fn.body.statements[i];
    const value = guardedReturn(item);
    if (value) {
      suffix = [
        {
          ...item,
          then: block([set(key, value)]),
          otherwise: block(suffix.reverse()),
        },
      ];
    } else {
      suffix.push(item);
    }
  }
  suffix.reverse();
  return suffix.some(hasReturn) ? integerExits(suffix, key) : suffix;
}

class Calls {
  header = [];
  helpers = new Map();
  active = new Set();
  used = new Set();
  count = 0;

  invoke(call, before) {
    const fn = this.helpers.get(call.callee);
    check(
      fn &&
        this.active.size < 4 &&
        !this.active.has(fn) &&
        ++this.count <= 16 &&
        fn.parameters.length === call.arguments.length
    );
    const key = `utcallresult${this.count}`;
    this.header.push(declare(key, number(0)));
    this.active.add(fn);
    this.used.add(fn);
    const frame = this.expand(
      block([
        ...fn.parameters.map((p, i) => declare(p, call.arguments[i])),
        ...returning(fn, key),
      ])
    );
    this.active.delete(fn);
    before.push(
      node('If', { condition: node('Boolean', { value: true }), then: frame })
    );
    return name(key);
  }

  expand(body) {
    return rewrite(body, (part) => {
      if (part.kind !== 'Block') {
        return part;
      }
      const items = [];
      for (const item of part.statements) {
        const loop = item.kind === 'While';
        if (
          !loop &&
          !['Declaration', 'Assignment', 'Print', 'If'].includes(item.kind)
        ) {
          items.push(item);
          continue;
        }
        const field = loop || item.kind === 'If' ? 'condition' : 'value';
        const before = items.length;
        const value = rewrite(item[field], (term) => {
          if (['and', 'or'].includes(term.operator)) {
            walk(term.right, (part) =>
              check(!part.name?.startsWith('utcallresult'))
            );
          }
          return term.kind === 'Call' ? this.invoke(term, items) : term;
        });
        if (loop && items.length > before) {
          // A continue must return to the argument evaluation as well
          // as the comparison. Leave loops without calls unchanged.
          check(!item.otherwise);
          const test = node('If', {
            condition: value,
            then: item.body,
            otherwise: block([node('LoopControl', { action: 'break' })]),
          });
          items.push({
            ...item,
            condition: node('Boolean', { value: true }),
            body: block([...items.splice(before), test]),
          });
        } else {
          items.push({ ...item, [field]: value });
        }
      }
      return block(items);
    });
  }
}

export function eagerCalls(program, fields, onRejection) {
  const { functions, main } = program;
  if (
    functions.length > 16 ||
    program.mainParameters?.length ||
    !functions.every(
      (fn) =>
        fn.kind === 'Function' &&
        fn.returnType === 'integer' &&
        Object.keys(fn).every((key) => fields.has(key)) &&
        fn.parameters.every(
          (p) => p.type === 'integer' && !p.annotations?.length
        )
    )
  ) {
    return;
  }
  try {
    walk(main, (part) => check(!/^utcall/u.test(part.name ?? part.variable)));
    // Keep straight-line arithmetic and recursive queries on their
    // existing argument, expansion and source-mapping contracts.
    check(
      functions.some((fn) =>
        fn.body.statements.some((s) =>
          ['If', 'While', 'CountingLoop'].includes(s.kind)
        )
      )
    );
    check(!planSqliteRecurrences(program));
    const calls = new Calls();
    for (const [i, fn] of functions.entries()) {
      check(!calls.helpers.has(fn.name));
      calls.helpers.set(fn.name, prepare(fn, i, calls.header));
    }
    const prepared = rewrite(main, (part) =>
      part.kind === 'Block'
        ? block(compact(part.statements, calls.header))
        : part
    );
    const expanded = calls.expand(prepared);
    check(calls.used.size === functions.length);
    const result = {
      ...program,
      functions: [],
      main: { ...main, statements: [...calls.header, ...expanded.statements] },
    };
    if (planIntegerFlow(result, { onRejection })) {
      return result;
    }
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    onRejection?.(error);
  }
}
