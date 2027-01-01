// Inline closed numeric array helpers with fresh names per invocation.
// SQLite retains the array reads, loops, conditional returns and arithmetic.
// Real inputs lie on the quarter grid. The product of two such elements
// therefore fits the sixteenth grid used by the existing fixed-point writer.
import { executable } from './sql-recurrence.js';
import { block, name, node, number, text } from './tree.js';
function check(ok) {
  if (!ok) {
    throw new RangeError('Unsupported SQLite array operation');
  }
  return ok;
}
const bin = (operator, left, right) =>
  node('Binary', { operator, left, right });
const scaled = (left) =>
  bin('realDivide', left, { ...number(16), type: 'real' });
const set = (key, value) =>
  node('Assignment', { name: key, operator: '=', value });
const reusable = (value, term) =>
  ['Boolean', 'Text'].includes(value.kind) ||
  (term.kind === 'Name' && ['array', 'array<real>'].includes(value.type));
function literal(v, real) {
  check(
    v.kind === 'Number' &&
      typeof v.value === 'number' &&
      !Object.is(v.value, -0)
  );
  const n = v.value * (real ? 16 : 1);
  check(Number.isSafeInteger(n) && (!real || n % 4 === 0));
  return number(n);
}
function bound(v) {
  check(v.type === 'integer');
  return literal(v, false).value;
}
function whileEnd(test, step, counter) {
  const named = (v) => v.kind === 'Name' && v.name === counter;
  check(
    test.kind === 'Binary' &&
      ['less', 'lessOrEqual'].includes(test.operator) &&
      named(test.left)
  );
  check(
    step?.kind === 'Assignment' &&
      step.name === counter &&
      step.operator === '=' &&
      step.value.kind === 'Binary' &&
      step.value.operator === 'add' &&
      named(step.value.left) &&
      bound(step.value.right) === 1
  );
  return bound(test.right) + Number(test.operator === 'lessOrEqual');
}
function appendRange(next, loop, key) {
  const separate = next !== loop;
  const counter = separate ? next.name : loop.variable;
  const [push, step, ...rest] = loop.body.statements;
  check(
    push?.kind === 'ArrayAppend' &&
      push.array.kind === 'Name' &&
      push.array.name === key
  );
  check(!loop.step && !loop.otherwise && !rest.length && key !== counter);
  check(separate ? next.type === 'integer' : !step);
  const start = bound(separate ? next.value : loop.start);
  const end = separate
    ? whileEnd(loop.condition, step, counter)
    : bound(loop.end);
  check(start >= 0 && end <= 2147483647 && end > start && end - start <= 64);
  return { counter, start, end, separate, value: push.value };
}
// Before any reference escapes, an unconditional push per iteration has
// exact storage. Keep the computation in SQLite and leave the final value
// of a separately declared while counter visible after the loop.
function generation(items, i) {
  const { name: key, value } = items[i];
  if (
    value?.kind !== 'ArrayLiteral' ||
    value.type !== 'array' ||
    value.elements.length
  ) {
    return;
  }
  const next = items[i + 1];
  const separate =
    next?.kind === 'Declaration' && items[i + 2]?.kind === 'While';
  const loop = separate ? items[i + 2] : next;
  if (!separate && loop?.kind !== 'CountingLoop') {
    return;
  }
  if (loop.body.statements[0]?.kind === 'ArrayAppend') {
    return appendRange(next, loop, key);
  }
}
class Compiler {
  constructor(functions) {
    this.functions = new Map(functions.map((fn) => [fn.name, fn]));
    check(this.functions.size === functions.length);
    this.id = 0;
    this.budget = 512;
    this.elements = new Set();
    this.canPrint = true;
    this.printed = false;
  }
  fresh() {
    return `utlocal${this.id++}`;
  }
  bind(out, value, array = false) {
    const key = this.fresh();
    out.push(
      node('Declaration', {
        name: key,
        type: array ? 'array' : 'integer',
        mutable: !array,
        value,
      })
    );
    return name(key);
  }
  array(v, out, get) {
    const real = v.type === 'array<real>';
    check(real || v.type === 'array');
    if (v.kind === 'NewArray') {
      check(literal(v.length, false).value === 0);
      literal(v.fill, real);
      return this.bind(out, node('ArrayLiteral', { elements: [] }), true);
    }
    check(v.kind === 'ArrayLiteral' && v.elements.length <= 64);
    // The recursive writer requires a constant initializer. Fill computed
    // positions in source order with ordinary checked SQLite updates.
    const elements = v.elements.map((n) =>
      n.kind === 'Number' || real ? literal(n, real) : number(0)
    );
    const slot = this.bind(out, node('ArrayLiteral', { elements }), true);
    const declaration = out.at(-1);
    v.elements.forEach((n, i) => {
      if (n.kind !== 'Number') {
        check(n.type === 'integer');
        declaration.elementsAssigned = true;
        out.push(
          node('IndexAssignment', {
            name: slot.name,
            index: number(i),
            value: get(n),
          })
        );
      }
    });
    return slot;
  }
  binary(v, get) {
    const left = get(v.left),
      right = get(v.right);
    check(
      ['add', 'subtract', 'equal', 'greater', 'less', 'multiply'].includes(
        v.operator
      )
    );
    check((v.left.type === 'real') === (v.right.type === 'real'));
    const product = bin(v.operator, left, right);
    if (v.operator === 'multiply' && v.type === 'real') {
      const element = (x) => x.kind === 'Index' || this.elements.has(x.name);
      check(element(left) && element(right));
      return bin('divide', product, number(16));
    }
    return product;
  }
  expr(v, scope, out, depth) {
    check(depth <= 24 && --this.budget >= 0);
    const get = (x) => this.expr(x, scope, out, depth + 1);
    switch (v.kind) {
      case 'Name':
        return check(scope.get(v.name));
      case 'Number':
        return literal(v, v.type === 'real');
      case 'Text':
        return v;
      case 'Boolean':
        return text(String(v.value));
      case 'Length':
        return node('Length', { array: get(v.array) });
      case 'Index': {
        let index = get(v.index);
        if (v.index.kind === 'Binary') {
          index = this.bind(out, index);
        }
        return node('Index', { array: get(v.array), index });
      }
      case 'Binary':
        return this.binary(v, get);
      case 'ArrayLiteral':
      case 'NewArray':
        return this.array(v, out, get);
      case 'Call':
        return check(this.invoke(v, scope, out, depth));
      default:
        return check(false);
    }
  }
  invoke(v, scope, out, depth) {
    check(v.kind === 'Call');
    const fn = check(this.functions.get(v.callee));
    check(
      fn.kind === 'Function' && fn.parameters.length === v.arguments.length
    );
    const local = new Map();
    fn.parameters.forEach((p, i) => {
      const arg = v.arguments[i];
      check(!local.has(p.name) && arg.type === p.type);
      const value = this.expr(arg, scope, out, depth + 1);
      local.set(
        p.name,
        p.type.startsWith('array') ? value : this.bind(out, value)
      );
    });
    const previous = this.canPrint;
    this.canPrint = previous && fn.returnType === 'nothing';
    const result = this.body(fn.body, local, out, depth + 1);
    check(Boolean(result) === (fn.returnType !== 'nothing'));
    this.canPrint = previous;
    return result;
  }
  generate(plan, scope, out) {
    const { start, end, counter, separate } = plan;
    check(!scope.has(counter));
    const variable = this.fresh();
    // A read of the vector here would observe the preallocated tail.
    const term = (v, depth) => {
      check(depth <= 24 && --this.budget >= 0 && v.type === 'integer');
      if (v.kind === 'Number') {
        return literal(v, false);
      }
      if (v.kind === 'Name' && v.name === counter) {
        return name(variable);
      }
      check(
        v.kind === 'Binary' &&
          ['add', 'subtract', 'multiply'].includes(v.operator)
      );
      return bin(v.operator, term(v.left, depth + 1), term(v.right, depth + 1));
    };
    const elements = Array.from({ length: end - start }, () => number(0));
    const slot = this.bind(out, node('ArrayLiteral', { elements }), true);
    out.at(-1).elementsAssigned = true;
    const index = start
      ? bin('subtract', name(variable), number(start))
      : name(variable);
    const write = node('IndexAssignment', {
      name: slot.name,
      index,
      value: term(plan.value, 0),
    });
    out.push(
      node('CountingLoop', {
        variable,
        start: number(start),
        end: number(end),
        body: block([write]),
      })
    );
    if (separate) {
      scope.set(counter, this.bind(out, number(end)));
    }
    return slot;
  }
  branch(item, tail, scope, out, depth) {
    check(!item.otherwise);
    const condition = this.expr(item.condition, scope, out, depth + 1);
    const yes = [];
    const result = this.body(item.then, new Map(scope), yes, depth + 1);
    if (!result) {
      out.push(node('If', { condition, then: block(yes) }));
      return;
    }
    const key = this.bind(out, number(0)).name;
    yes.push(set(key, result));
    const no = [];
    no.push(
      set(key, check(this.body(block(tail), new Map(scope), no, depth + 1)))
    );
    out.push(node('If', { condition, then: block(yes), otherwise: block(no) }));
    return name(key);
  }
  loop(item, scope, out, depth, get) {
    const { kind } = item;
    check(!item.step && !scope.has(item.variable));
    const variable = this.fresh();
    const local = new Map(scope).set(item.variable, name(variable));
    const fields =
      kind === 'ForEach'
        ? { array: get(item.array) }
        : { start: get(item.start), end: get(item.end) };
    if (kind === 'ForEach') {
      this.elements.add(variable);
    }
    const items = [];
    check(!this.body(item.body, local, items, depth + 1));
    out.push(node(kind, { variable, ...fields, body: block(items) }));
  }
  declare(item, scope, out, get) {
    const { name: key, value } = item;
    const term = get(value);
    const slot = reusable(value, term) ? term : this.bind(out, term);
    if (value.kind === 'Index' && !item.mutable) {
      this.elements.add(slot.name);
    }
    scope.set(key, slot);
  }
  print(item, get, out) {
    check(item.newline && this.canPrint);
    this.printed = true;
    const { value } = item;
    const part = (v) => (v.type === 'real' ? scaled(get(v)) : get(v));
    const output =
      value.kind === 'Interpolation'
        ? node('Interpolation', { parts: value.parts.map(part), type: 'text' })
        : part(value);
    out.push(node('Print', { value: output, newline: true }));
  }
  body(body, scope, out, depth) {
    check(depth <= 24);
    const get = (x) => this.expr(x, scope, out, depth + 1);
    for (let i = 0; i < body.statements.length; i++) {
      const item = body.statements[i];
      check(--this.budget >= 0);
      const { kind, value, name: key } = item;
      if (kind === 'Declaration') {
        check(!scope.has(key));
        const plan = generation(body.statements, i);
        if (plan) {
          scope.set(key, this.generate(plan, scope, out));
          i += plan.separate ? 2 : 1;
          continue;
        }
        this.declare(item, scope, out, get);
      } else if (kind === 'Assignment') {
        const slot = check(scope.get(key));
        check(
          item.operator === '=' &&
            slot.kind === 'Name' &&
            !this.elements.has(slot.name)
        );
        out.push(set(slot.name, get(value)));
      } else if (['ForEach', 'CountingLoop'].includes(kind)) {
        this.loop(item, scope, out, depth, get);
      } else if (kind === 'If') {
        const result = this.branch(
          item,
          body.statements.slice(i + 1),
          scope,
          out,
          depth
        );
        if (result) {
          return result;
        }
      } else if (kind === 'Return') {
        check(i === body.statements.length - 1);
        return get(value);
      } else if (kind === 'Evaluate') {
        check(!this.invoke(item.expression, scope, out, depth + 1));
      } else if (kind === 'Print') {
        this.print(item, get, out);
      } else {
        check(['Blank', 'Comment'].includes(kind));
      }
    }
  }
}
// A standalone real accumulator belongs to the ordered reduction writer.
// Inlining it would discard call boundaries and bypass that writer's checks
// on the update expression, exact input grid and aggregate vector size.
function orderedReduction(functions) {
  if (functions.length !== 1) {
    return false;
  }
  const [fn] = functions;
  const body = executable(fn.body?.statements) ?? [];
  const [init, loop, result] = body;
  return (
    fn.returnType === 'real' &&
    fn.parameters.length === 1 &&
    fn.parameters[0].type === 'array<real>' &&
    body.length === 3 &&
    init.kind === 'Declaration' &&
    loop.kind === 'ForEach' &&
    result.kind === 'Return' &&
    result.value?.kind === 'Name' &&
    result.value.name === init.name
  );
}
function eligible(program) {
  if (
    !program.main?.statements ||
    program.main.parameters?.length ||
    program.mainParameters?.length ||
    program.definitions?.length ||
    program.imports?.length ||
    orderedReduction(program.functions)
  ) {
    return;
  }
  const helpers = program.functions.some(
    (fn) =>
      ['array', 'array<real>'].includes(fn.returnType) ||
      fn.parameters.some((p) => p.type?.startsWith('array'))
  );
  const mixed =
    !program.functions.length &&
    program.main.statements.some(
      (s) => s.kind === 'Declaration' && s.type === 'real'
    );
  return (
    helpers ||
    mixed ||
    program.main.statements.some(
      (s, i, items) => s.kind === 'Declaration' && generation(items, i)
    )
  );
}
export function specializeVectors(program, onRejection) {
  try {
    if (!eligible(program)) {
      return;
    }
    const compiler = new Compiler(program.functions);
    const statements = [];
    check(!compiler.body(program.main, new Map(), statements, 0));
    check(compiler.printed);
    return { ...program, functions: [], main: block(statements) };
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    onRejection?.(error);
  }
}
